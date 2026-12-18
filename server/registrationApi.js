import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createMailTransport } from './mailTransport.js';

const MODULE_CHALLENGE_SECRET = crypto.randomBytes(32).toString('hex');
const MODULE_OTP_SECRET = crypto.randomBytes(32).toString('hex');

const MAX_BODY_BYTES = 16384;
const MAX_CHALLENGES = 10000;
const MAX_VERIFICATIONS = 10000;
const DEFAULT_MAX_RATE_LIMIT_BUCKETS = 20000;
const VALID_INTERESTS = new Set(['exhibition', 'aporia', 'both']);
const TEST_CLIENT_ID_RE = /^[a-zA-Z0-9._-]{1,64}$/;
const CONTROL_CHAR_RE = /[\x00-\x1F\x7F]/;

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  for (const [key, value] of Object.entries(extraHeaders)) {
    res.setHeader(key, value);
  }
  res.end(body);
}

function getClientIp(req) {
  const remote = String(req.socket?.remoteAddress || '127.0.0.1');
  if (remote.startsWith('::ffff:')) {
    return remote.slice(7);
  }
  return remote;
}

function validateAndNormalizeEmail(raw) {
  if (typeof raw !== 'string') {
    return { valid: false, reason: 'Email must be a string' };
  }
  if (CONTROL_CHAR_RE.test(raw)) {
    return { valid: false, reason: 'Email contains invalid control characters' };
  }
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 254) {
    return { valid: false, reason: 'Email length must be between 1 and 254 characters' };
  }
  if (/\s/.test(trimmed)) {
    return { valid: false, reason: 'Email must not contain internal whitespace' };
  }

  const parts = trimmed.split('@');
  if (parts.length !== 2) {
    return { valid: false, reason: 'Email must contain a single @ symbol' };
  }
  const [local, domain] = parts;

  if (!local || local.length > 64) {
    return { valid: false, reason: 'Invalid email local part' };
  }
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) {
    return { valid: false, reason: 'Invalid dots in email local part' };
  }
  if (!/^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(local)) {
    return { valid: false, reason: 'Invalid characters in email local part' };
  }

  if (!domain || domain.length < 3 || domain.length > 253) {
    return { valid: false, reason: 'Invalid email domain' };
  }
  if (domain.startsWith('.') || domain.endsWith('.') || domain.includes('..') || !domain.includes('.')) {
    return { valid: false, reason: 'Invalid domain format' };
  }

  const labels = domain.split('.');
  if (labels.length < 2) {
    return { valid: false, reason: 'Email domain must include a TLD' };
  }
  for (const label of labels) {
    if (!label || label.length > 63) {
      return { valid: false, reason: 'Invalid domain label length' };
    }
    if (!/^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$/.test(label)) {
      return { valid: false, reason: 'Invalid characters in domain label' };
    }
  }

  const tld = labels[labels.length - 1];
  if (!/^(?:[a-zA-Z]{2,}|xn--[a-zA-Z0-9-]{2,})$/.test(tld)) {
    return { valid: false, reason: 'Invalid top-level domain' };
  }

  return { valid: true, email: trimmed.toLowerCase() };
}

function validateAndNormalizeName(raw) {
  if (raw === undefined || raw === null) {
    return { valid: true, name: '' };
  }
  if (typeof raw !== 'string') {
    return { valid: false, reason: 'Name must be a string' };
  }
  if (CONTROL_CHAR_RE.test(raw)) {
    return { valid: false, reason: 'Name contains invalid control characters' };
  }
  const normalized = raw.trim().replace(/\s+/g, ' ');
  if (normalized.length > 120) {
    return { valid: false, reason: 'Name must not exceed 120 characters' };
  }
  return { valid: true, name: normalized };
}

function maskEmail(email) {
  const [local = '', domain = ''] = String(email).split('@');
  if (!local || !domain) return '***';
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

function timingSafeHexEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (a.length !== b.length || a.length === 0 || a.length % 2 !== 0) return false;
  if (!/^[0-9a-fA-F]+$/.test(a) || !/^[0-9a-fA-F]+$/.test(b)) return false;
  const bufA = Buffer.from(a.toLowerCase(), 'hex');
  const bufB = Buffer.from(b.toLowerCase(), 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function readJsonBody(req, { optional = false } = {}) {
  const contentTypeHeader = req.headers['content-type'];
  if (!optional || contentTypeHeader !== undefined) {
    const mediaType = String(contentTypeHeader || '')
      .split(';')[0]
      .trim()
      .toLowerCase();
    if (mediaType !== 'application/json') {
      return { ok: false, status: 415, error: 'Content-Type must be application/json' };
    }
  }

  const contentLengthHeader = req.headers['content-length'];
  if (contentLengthHeader !== undefined) {
    const declaredLength = Number(contentLengthHeader);
    if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
      req.resume();
      return { ok: false, status: 413, error: 'Payload too large' };
    }
  }

  const chunks = [];
  let totalBytes = 0;
  let tooLarge = false;

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.length;
    if (totalBytes > MAX_BODY_BYTES) {
      tooLarge = true;
      break;
    }
    chunks.push(buf);
  }

  if (tooLarge) {
    return { ok: false, status: 413, error: 'Payload too large' };
  }

  const rawText = Buffer.concat(chunks).toString('utf8').trim();
  if (!rawText) {
    if (optional) return { ok: true, data: {} };
    return { ok: false, status: 400, error: 'Request body must not be empty' };
  }

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, status: 400, error: 'Malformed JSON body' };
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { ok: false, status: 400, error: 'JSON body must be an object' };
  }

  return { ok: true, data: parsed };
}

async function atomicWriteJsonArray(storePath, record) {
  const dir = path.dirname(storePath);
  await fs.mkdir(dir, { recursive: true });

  let existing = [];
  try {
    const raw = await fs.readFile(storePath, 'utf8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      existing = parsed;
    }
  } catch (err) {
    if (err?.code !== 'ENOENT') {
      existing = [];
    }
  }

  existing.push(record);
  const tmpPath = `${storePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(existing, null, 2), 'utf8');

  let lastError;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      await fs.rename(tmpPath, storePath);
      return;
    } catch (err) {
      lastError = err;
      if (err?.code === 'EPERM' || err?.code === 'EBUSY') {
        await new Promise((resolve) => setTimeout(resolve, 25));
        continue;
      }
      break;
    }
  }

  try {
    await fs.unlink(tmpPath);
  } catch {
    // ignore cleanup error
  }
  throw lastError;
}

export function createRegistrationApi(options = {}) {
  const challengeSecret = String(
    options.challengeSecret ?? process.env.TEDX_CHALLENGE_SECRET ?? MODULE_CHALLENGE_SECRET
  );
  const otpSecret = String(
    options.otpSecret ?? process.env.TEDX_OTP_SECRET ?? MODULE_OTP_SECRET
  );
  const testMailboxEnabled =
    options.testMailboxEnabled ?? (process.env.TEDX_ENABLE_TEST_MAILBOX === '1');

  const storePath =
    options.storePath ??
    (options.storeDir ? path.join(options.storeDir, 'registrations.json') : null) ??
    process.env.TEDX_REGISTRATIONS_PATH ??
    path.resolve(process.cwd(), 'data/registrations.json');

  const powDifficulty = Number(
    options.powDifficulty ?? process.env.TEDX_POW_DIFFICULTY ?? 3
  );
  const challengeTtlMs = Number(options.challengeTtlMs ?? 5 * 60 * 1000);
  const otpTtlMs = Number(options.otpTtlMs ?? 10 * 60 * 1000);
  const maxOtpAttempts = Number(options.maxOtpAttempts ?? 5);
  const minClientElapsedMs = Number(
    options.minClientElapsedMs ?? (testMailboxEnabled ? 0 : 250)
  );
  const minServerElapsedMs = Number(
    options.minServerElapsedMs ?? (testMailboxEnabled ? 0 : 250)
  );
  const maxRateLimitBuckets = Math.max(
    1,
    Number(options.maxRateLimitBuckets ?? DEFAULT_MAX_RATE_LIMIT_BUCKETS)
  );
  const now = options.now ?? (() => Date.now());
  const mailTransport =
    options.mailTransport ?? createMailTransport({ captureOutbox: testMailboxEnabled });

  const rateLimitConfig = {
    challenge: {
      max: options.rateLimits?.challenge?.max ?? 30,
      windowMs: options.rateLimits?.challenge?.windowMs ?? 10 * 60 * 1000,
    },
    requestIp: {
      max: options.rateLimits?.requestIp?.max ?? 5,
      windowMs: options.rateLimits?.requestIp?.windowMs ?? 10 * 60 * 1000,
    },
    requestEmail: {
      max: options.rateLimits?.requestEmail?.max ?? 3,
      windowMs: options.rateLimits?.requestEmail?.windowMs ?? 10 * 60 * 1000,
    },
    verifyIp: {
      max: options.rateLimits?.verifyIp?.max ?? 15,
      windowMs: options.rateLimits?.verifyIp?.windowMs ?? 10 * 60 * 1000,
    },
  };

  const challenges = new Map();
  const verifications = new Map();
  const rateLimitBuckets = new Map();
  let rateLimitCheckCount = 0;
  let writeChain = Promise.resolve();

  const resolveClientBucketKey = (req) => {
    if (testMailboxEnabled) {
      const testId = req.headers['x-test-client-id'];
      if (typeof testId === 'string' && TEST_CLIENT_ID_RE.test(testId)) {
        return `test:${testId}`;
      }
    }
    return `ip:${getClientIp(req)}`;
  };

  const pruneRateLimitBuckets = (currentNow, maxAllowed = maxRateLimitBuckets) => {
    for (const [key, bucket] of rateLimitBuckets.entries()) {
      const cutoff = currentNow - bucket.windowMs;
      const liveTimestamps = bucket.timestamps.filter((ts) => ts > cutoff);
      if (liveTimestamps.length === 0) {
        rateLimitBuckets.delete(key);
      } else if (liveTimestamps.length !== bucket.timestamps.length) {
        bucket.timestamps = liveTimestamps;
      }
    }
    while (rateLimitBuckets.size > maxAllowed) {
      const oldestKey = rateLimitBuckets.keys().next().value;
      if (!oldestKey) break;
      rateLimitBuckets.delete(oldestKey);
    }
  };

  const checkRateLimit = (bucketKey, { max, windowMs }) => {
    const currentNow = now();
    const isNewBucket = !rateLimitBuckets.has(bucketKey);
    rateLimitCheckCount += 1;

    if (
      (isNewBucket && rateLimitBuckets.size >= maxRateLimitBuckets) ||
      rateLimitCheckCount % 64 === 0
    ) {
      pruneRateLimitBuckets(
        currentNow,
        isNewBucket ? Math.max(0, maxRateLimitBuckets - 1) : maxRateLimitBuckets
      );
    }

    const existing = rateLimitBuckets.get(bucketKey);
    const hits = existing ? existing.timestamps : [];
    const active = hits.filter((ts) => currentNow - ts < windowMs);

    if (active.length >= max) {
      rateLimitBuckets.set(bucketKey, { timestamps: active, windowMs });
      const oldest = active[0];
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - currentNow) / 1000));
      return { allowed: false, retryAfterSeconds };
    }

    active.push(currentNow);
    rateLimitBuckets.set(bucketKey, { timestamps: active, windowMs });
    return { allowed: true, remaining: max - active.length };
  };

  const pruneChallenges = (currentNow) => {
    for (const [id, record] of challenges.entries()) {
      if (currentNow > record.expiresAtMs) {
        challenges.delete(id);
      }
    }
    while (challenges.size >= MAX_CHALLENGES) {
      const oldestKey = challenges.keys().next().value;
      if (!oldestKey) break;
      challenges.delete(oldestKey);
    }
  };

  const pruneVerifications = (currentNow) => {
    for (const [id, record] of verifications.entries()) {
      if (currentNow > record.expiresAtMs + 60 * 60 * 1000) {
        verifications.delete(id);
      }
    }
    while (verifications.size >= MAX_VERIFICATIONS) {
      const oldestKey = verifications.keys().next().value;
      if (!oldestKey) break;
      verifications.delete(oldestKey);
    }
  };

  const computeChallengeSignature = ({ challengeId, nonce, difficulty, issuedAt, expiresAt }) => {
    const canonical = `${challengeId}|${nonce}|${difficulty}|${issuedAt}|${expiresAt}`;
    return crypto.createHmac('sha256', challengeSecret).update(canonical).digest('hex');
  };

  const computeOtpHash = ({ otp, salt, verificationId, email }) =>
    crypto.scryptSync(
      otp,
      Buffer.from(`${otpSecret}:${salt}:${verificationId}:${email}`, 'utf8'),
      32,
      { N: 1024, r: 8, p: 1 }
    );

  const enqueueWrite = (record) => {
    const next = writeChain.then(() => atomicWriteJsonArray(storePath, record));
    writeChain = next.catch(() => {});
    return next;
  };

  const handleChallenge = (req, res) => {
    if (req.method !== 'GET') {
      sendJson(res, 405, { error: 'Method not allowed' }, { Allow: 'GET' });
      return;
    }

    const clientBucket = `challenge:${resolveClientBucketKey(req)}`;
    const rl = checkRateLimit(clientBucket, rateLimitConfig.challenge);
    if (!rl.allowed) {
      sendJson(
        res,
        429,
        { error: 'Too many challenge requests', code: 'RATE_LIMITED', retryAfterSeconds: rl.retryAfterSeconds },
        { 'Retry-After': String(rl.retryAfterSeconds) }
      );
      return;
    }

    const currentNow = now();
    pruneChallenges(currentNow);

    const challengeId = crypto.randomUUID();
    const nonce = crypto.randomBytes(16).toString('hex');
    const issuedAtMs = currentNow;
    const expiresAtMs = issuedAtMs + challengeTtlMs;
    const issuedAt = new Date(issuedAtMs).toISOString();
    const expiresAt = new Date(expiresAtMs).toISOString();
    const signature = computeChallengeSignature({
      challengeId,
      nonce,
      difficulty: powDifficulty,
      issuedAt,
      expiresAt,
    });

    challenges.set(challengeId, {
      challengeId,
      nonce,
      difficulty: powDifficulty,
      issuedAt,
      issuedAtMs,
      expiresAt,
      expiresAtMs,
      signature,
      used: false,
    });

    sendJson(res, 200, {
      challengeId,
      nonce,
      difficulty: powDifficulty,
      issuedAt,
      expiresAt,
      signature,
    });
  };

  const handleRequestVerification = async (req, res) => {
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Method not allowed' }, { Allow: 'POST' });
      return;
    }

    const bodyResult = await readJsonBody(req);
    if (!bodyResult.ok) {
      sendJson(res, bodyResult.status, { error: bodyResult.error });
      return;
    }
    const body = bodyResult.data;

    const ipRl = checkRateLimit(
      `req_ip:${resolveClientBucketKey(req)}`,
      rateLimitConfig.requestIp
    );
    if (!ipRl.allowed) {
      sendJson(
        res,
        429,
        { error: 'Too many requests from this client', code: 'RATE_LIMITED', retryAfterSeconds: ipRl.retryAfterSeconds },
        { 'Retry-After': String(ipRl.retryAfterSeconds) }
      );
      return;
    }

    const emailCheck = validateAndNormalizeEmail(body.email);
    if (!emailCheck.valid) {
      sendJson(res, 400, { error: emailCheck.reason, code: 'INVALID_EMAIL' });
      return;
    }
    const normalizedEmail = emailCheck.email;

    if (typeof body.interest !== 'string' || !VALID_INTERESTS.has(body.interest)) {
      sendJson(res, 400, { error: 'Invalid interest selection', code: 'INVALID_INTEREST' });
      return;
    }

    const nameCheck = validateAndNormalizeName(body.name);
    if (!nameCheck.valid) {
      sendJson(res, 400, { error: nameCheck.reason, code: 'INVALID_NAME' });
      return;
    }
    const sanitizedName = nameCheck.name;

    // Anti-bot checks (403)
    if (body.website !== undefined && body.website !== null && body.website !== '') {
      if (typeof body.challengeId === 'string' && challenges.has(body.challengeId)) {
        challenges.get(body.challengeId).used = true;
      }
      sendJson(res, 403, { error: 'Anti-bot verification failed', code: 'BOT_DETECTED' });
      return;
    }

    const clientElapsedMs = body.clientElapsedMs;
    if (
      typeof clientElapsedMs !== 'number' ||
      !Number.isFinite(clientElapsedMs) ||
      clientElapsedMs < minClientElapsedMs ||
      clientElapsedMs > 86_400_000
    ) {
      if (typeof body.challengeId === 'string') {
        const timingChallenge = challenges.get(body.challengeId);
        if (timingChallenge && !timingChallenge.used && now() <= timingChallenge.expiresAtMs) {
          timingChallenge.used = true;
        }
      }
      sendJson(res, 403, { error: 'Invalid client timing', code: 'INVALID_TIMING' });
      return;
    }

    const { challengeId, nonce, solution, signature } = body;
    if (
      typeof challengeId !== 'string' ||
      !challengeId ||
      typeof nonce !== 'string' ||
      !nonce ||
      typeof signature !== 'string' ||
      !signature ||
      (typeof solution !== 'string' && (typeof solution !== 'number' || !Number.isFinite(solution)))
    ) {
      sendJson(res, 403, { error: 'Missing anti-bot challenge fields', code: 'INVALID_CHALLENGE' });
      return;
    }

    const solutionStr = String(solution);
    if (!solutionStr || solutionStr.length > 64) {
      sendJson(res, 403, { error: 'Invalid PoW solution format', code: 'INVALID_POW' });
      return;
    }

    const record = challenges.get(challengeId);
    if (!record) {
      sendJson(res, 403, { error: 'Unknown challenge', code: 'INVALID_CHALLENGE' });
      return;
    }

    const expectedSig = computeChallengeSignature({
      challengeId: record.challengeId,
      nonce,
      difficulty: record.difficulty,
      issuedAt: record.issuedAt,
      expiresAt: record.expiresAt,
    });

    if (!timingSafeHexEqual(signature, expectedSig) || nonce !== record.nonce) {
      sendJson(res, 403, { error: 'Invalid challenge signature', code: 'INVALID_SIGNATURE' });
      return;
    }

    const currentNow = now();
    if (record.used) {
      sendJson(res, 403, { error: 'Challenge already consumed', code: 'CHALLENGE_REPLAYED' });
      return;
    }
    if (currentNow > record.expiresAtMs) {
      challenges.delete(challengeId);
      sendJson(res, 403, { error: 'Challenge expired', code: 'CHALLENGE_EXPIRED' });
      return;
    }

    // Strict single-use consumption immediately on valid lookup
    record.used = true;

    if (currentNow - record.issuedAtMs < minServerElapsedMs) {
      sendJson(res, 403, { error: 'Submission too fast', code: 'SERVER_TIMING_REJECTED' });
      return;
    }

    const powDigest = crypto
      .createHash('sha256')
      .update(`${record.challengeId}:${record.nonce}:${solutionStr}`)
      .digest('hex');

    if (!powDigest.startsWith('0'.repeat(record.difficulty))) {
      sendJson(res, 403, { error: 'Invalid proof-of-work solution', code: 'INVALID_POW' });
      return;
    }

    // Per-normalizedEmail rate limit
    const emailRl = checkRateLimit(
      `req_email:${normalizedEmail}`,
      rateLimitConfig.requestEmail
    );
    if (!emailRl.allowed) {
      sendJson(
        res,
        429,
        { error: 'Too many verification requests for this email', code: 'RATE_LIMITED', retryAfterSeconds: emailRl.retryAfterSeconds },
        { 'Retry-After': String(emailRl.retryAfterSeconds) }
      );
      return;
    }

    pruneVerifications(currentNow);

    const otp = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
    const verificationId = crypto.randomUUID();
    const salt = crypto.randomBytes(16).toString('hex');
    const otpHash = computeOtpHash({
      otp,
      salt,
      verificationId,
      email: normalizedEmail,
    });
    const expiresAtMs = currentNow + otpTtlMs;
    const expiresAt = new Date(expiresAtMs).toISOString();
    const expiresInMinutes = Math.max(1, Math.round(otpTtlMs / 60000));

    verifications.set(verificationId, {
      verificationId,
      email: normalizedEmail,
      name: sanitizedName,
      interest: body.interest,
      salt,
      otpHash,
      attempts: 0,
      maxAttempts: maxOtpAttempts,
      locked: false,
      consumed: false,
      createdAtMs: currentNow,
      expiresAtMs,
    });

    try {
      await mailTransport.sendVerificationOtp({
        to: normalizedEmail,
        name: sanitizedName,
        code: otp,
        verificationId,
        interest: body.interest,
        expiresInMinutes,
        sentAt: new Date(currentNow).toISOString(),
      });
    } catch {
      verifications.delete(verificationId);
      sendJson(res, 502, { error: 'Unable to dispatch verification email', code: 'MAIL_DISPATCH_FAILED' });
      return;
    }

    sendJson(res, 202, {
      status: 'verification_required',
      verificationId,
      maskedEmail: maskEmail(normalizedEmail),
      expiresInMinutes,
      expiresAt,
    });
  };

  const handleVerify = async (req, res) => {
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Method not allowed' }, { Allow: 'POST' });
      return;
    }

    const bodyResult = await readJsonBody(req);
    if (!bodyResult.ok) {
      sendJson(res, bodyResult.status, { error: bodyResult.error });
      return;
    }
    const body = bodyResult.data;

    const verifyRl = checkRateLimit(
      `verify_ip:${resolveClientBucketKey(req)}`,
      rateLimitConfig.verifyIp
    );
    if (!verifyRl.allowed) {
      sendJson(
        res,
        429,
        { error: 'Too many verification attempts', code: 'RATE_LIMITED', retryAfterSeconds: verifyRl.retryAfterSeconds },
        { 'Retry-After': String(verifyRl.retryAfterSeconds) }
      );
      return;
    }

    const verificationId = body.verificationId;
    if (
      typeof verificationId !== 'string' ||
      !verificationId.trim() ||
      verificationId.length > 128 ||
      CONTROL_CHAR_RE.test(verificationId)
    ) {
      sendJson(res, 400, { error: 'Invalid verificationId', code: 'INVALID_VERIFICATION_ID' });
      return;
    }

    const emailCheck = validateAndNormalizeEmail(body.email);
    if (!emailCheck.valid) {
      sendJson(res, 400, { error: emailCheck.reason, code: 'INVALID_EMAIL' });
      return;
    }
    const normalizedEmail = emailCheck.email;

    if (typeof body.code !== 'string' || !/^\d{6}$/.test(body.code.trim())) {
      sendJson(res, 400, { error: 'Verification code must be 6 digits', code: 'INVALID_OTP_FORMAT' });
      return;
    }
    const trimmedCode = body.code.trim();

    const record = verifications.get(verificationId.trim());
    if (!record) {
      sendJson(res, 401, { error: 'Invalid verification session', code: 'INVALID_VERIFICATION' });
      return;
    }

    if (record.consumed) {
      sendJson(res, 410, { error: 'Verification already completed', code: 'VERIFICATION_ALREADY_USED' });
      return;
    }

    if (record.locked || record.attempts >= record.maxAttempts) {
      sendJson(res, 403, { error: 'Verification locked due to too many failed attempts', code: 'VERIFICATION_LOCKED', remainingAttempts: 0 });
      return;
    }

    const currentNow = now();
    if (currentNow > record.expiresAtMs) {
      sendJson(res, 410, { error: 'Verification code expired', code: 'VERIFICATION_EXPIRED' });
      return;
    }

    if (record.email !== normalizedEmail) {
      sendJson(res, 403, { error: 'Email does not match verification session', code: 'EMAIL_MISMATCH' });
      return;
    }

    const candidateHash = computeOtpHash({
      otp: trimmedCode,
      salt: record.salt,
      verificationId: record.verificationId,
      email: normalizedEmail,
    });

    if (!record.otpHash || !crypto.timingSafeEqual(candidateHash, record.otpHash)) {
      record.attempts += 1;
      if (record.attempts >= record.maxAttempts) {
        record.locked = true;
        sendJson(res, 403, {
          error: 'Verification locked due to too many failed attempts',
          code: 'VERIFICATION_LOCKED',
          remainingAttempts: 0,
        });
        return;
      }
      const remainingAttempts = record.maxAttempts - record.attempts;
      sendJson(res, 401, {
        error: 'Incorrect verification code',
        code: 'INVALID_OTP',
        remainingAttempts,
      });
      return;
    }

    record.consumed = true;
    record.otpHash = null;

    const registrationId = `REG-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const verifiedAt = new Date(currentNow).toISOString();

    await enqueueWrite({
      registrationId,
      email: normalizedEmail,
      name: record.name,
      interest: record.interest,
      verifiedAt,
    });

    sendJson(res, 200, {
      status: 'confirmed',
      registrationId,
      email: normalizedEmail,
      interest: record.interest,
      verifiedAt,
    });
  };

  const handleTestOutbox = (req, res, parsedUrl) => {
    if (!testMailboxEnabled) {
      sendJson(res, 404, { error: 'Not found' });
      return;
    }
    if (req.method !== 'GET') {
      sendJson(res, 405, { error: 'Method not allowed' }, { Allow: 'GET' });
      return;
    }
    const emailParam = parsedUrl.searchParams.get('email');
    const messages = mailTransport.getOutbox(emailParam || undefined);
    sendJson(res, 200, { messages });
  };

  const reset = (filter = {}) => {
    const clientId = typeof filter.clientId === 'string' ? filter.clientId : null;
    const email = typeof filter.email === 'string' ? filter.email.trim().toLowerCase() : null;

    if (!clientId && !email) {
      challenges.clear();
      verifications.clear();
      rateLimitBuckets.clear();
      mailTransport.clearOutbox();
      return;
    }

    if (clientId) {
      const suffix = `:test:${clientId}`;
      for (const key of rateLimitBuckets.keys()) {
        if (key.endsWith(suffix)) {
          rateLimitBuckets.delete(key);
        }
      }
    }

    if (email) {
      rateLimitBuckets.delete(`req_email:${email}`);
      mailTransport.clearOutbox(email);
      for (const [id, rec] of verifications.entries()) {
        if (rec.email === email) {
          verifications.delete(id);
        }
      }
    }
  };

  const handleTestReset = async (req, res) => {
    if (!testMailboxEnabled) {
      sendJson(res, 404, { error: 'Not found' });
      return;
    }
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Method not allowed' }, { Allow: 'POST' });
      return;
    }
    const bodyResult = await readJsonBody(req, { optional: true });
    if (!bodyResult.ok) {
      sendJson(res, bodyResult.status, { error: bodyResult.error });
      return;
    }
    reset(bodyResult.data);
    sendJson(res, 200, { status: 'reset' });
  };

  return {
    async handleRequest(req, res) {
      const rawUrl = req.originalUrl || req.url || '/';
      let parsedUrl;
      try {
        parsedUrl = new URL(rawUrl, 'http://localhost');
      } catch {
        return false;
      }

      const { pathname } = parsedUrl;
      if (pathname !== '/api/notify' && !pathname.startsWith('/api/notify/')) {
        return false;
      }

      try {
        if (pathname === '/api/notify/challenge') {
          handleChallenge(req, res);
          return true;
        }
        if (pathname === '/api/notify/request-verification') {
          await handleRequestVerification(req, res);
          return true;
        }
        if (pathname === '/api/notify/verify') {
          await handleVerify(req, res);
          return true;
        }
        if (pathname === '/api/notify/test-outbox') {
          handleTestOutbox(req, res, parsedUrl);
          return true;
        }
        if (pathname === '/api/notify/test-reset') {
          await handleTestReset(req, res);
          return true;
        }

        sendJson(res, 404, { error: 'Not found' });
        return true;
      } catch {
        if (!res.headersSent) {
          sendJson(res, 500, { error: 'Internal server error' });
        }
        return true;
      }
    },

    reset,

    getStats() {
      pruneRateLimitBuckets(now());
      return {
        challenges: challenges.size,
        verifications: verifications.size,
        rateLimitBuckets: rateLimitBuckets.size,
        outboxCount: mailTransport.getOutbox().length,
      };
    },
  };
}

export const createRegistrationHandler = createRegistrationApi;

export function createRegistrationMiddleware(options = {}) {
  const api = createRegistrationApi(options);
  const middleware = async (req, res, next) => {
    try {
      const handled = await api.handleRequest(req, res);
      if (!handled && typeof next === 'function') {
        next();
      }
    } catch (err) {
      if (typeof next === 'function') {
        next(err);
      } else if (!res.headersSent) {
        sendJson(res, 500, { error: 'Internal server error' });
      }
    }
  };
  middleware.api = api;
  return middleware;
}
