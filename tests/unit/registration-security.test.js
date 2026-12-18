import { describe, it, expect, afterEach } from 'vitest';
import http from 'node:http';
import net from 'node:net';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { createRegistrationApi, createRegistrationMiddleware } from '../../server/registrationApi.js';
import { createMailTransport } from '../../server/mailTransport.js';
import { createProdServer } from '../../server/prodServer.js';
import RegistrationSection from '@/components/landing/RegistrationSection.jsx';

const execFileAsync = promisify(execFile);

const tempDirs = [];
const openServers = [];

function makeTempDir(prefix = 'tedx-m5-') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function solvePowNode(challengeId, nonce, difficulty) {
  const prefix = '0'.repeat(difficulty);
  for (let i = 0; i < 2_000_000; i += 1) {
    const solution = String(i);
    const digest = crypto
      .createHash('sha256')
      .update(`${challengeId}:${nonce}:${solution}`)
      .digest('hex');
    if (digest.startsWith(prefix)) {
      return solution;
    }
  }
  throw new Error('Failed to solve PoW in test');
}

async function startApiServer(apiOptions = {}) {
  const dir = makeTempDir('tedx-api-');
  const storePath = path.join(dir, 'registrations.json');
  const testMailboxEnabled = apiOptions.testMailboxEnabled ?? true;
  const mailTransport =
    apiOptions.mailTransport ??
    createMailTransport({ captureOutbox: testMailboxEnabled, smtpHost: '' });

  const api = createRegistrationApi({
    challengeSecret: 'test-challenge-secret-32-bytes-long-01',
    otpSecret: 'test-otp-secret-32-bytes-long-0123456',
    storePath,
    mailTransport,
    testMailboxEnabled,
    powDifficulty: 2,
    minClientElapsedMs: apiOptions.minClientElapsedMs ?? 0,
    minServerElapsedMs: apiOptions.minServerElapsedMs ?? 0,
    ...apiOptions,
  });

  const server = http.createServer(async (req, res) => {
    const handled = await api.handleRequest(req, res);
    if (!handled) {
      res.statusCode = 404;
      res.end('Not found');
    }
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  openServers.push(server);

  return {
    api,
    mailTransport,
    storePath,
    baseUrl: `http://127.0.0.1:${port}`,
    server,
  };
}

async function fetchChallengeAndSolve(baseUrl, headers = {}) {
  const res = await fetch(`${baseUrl}/api/notify/challenge`, { headers });
  const challenge = await res.json();
  const solution = solvePowNode(challenge.challengeId, challenge.nonce, challenge.difficulty);
  return { challenge, solution, status: res.status };
}

afterEach(async () => {
  while (openServers.length > 0) {
    const srv = openServers.pop();
    srv.closeAllConnections?.();
    await new Promise((resolve) => srv.close(() => resolve()));
  }
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('R5 Security Backend & Multi-Step Aporia Registration', () => {
  describe('1. Email Validation & Canonicalization', () => {
    it('rejects empty, malformed, missing-TLD, oversized, CRLF-injected, and control-char emails with 400', async () => {
      const { baseUrl } = await startApiServer({
        rateLimits: {
          challenge: { max: 100, windowMs: 60000 },
          requestIp: { max: 100, windowMs: 60000 },
          requestEmail: { max: 100, windowMs: 60000 },
          verifyIp: { max: 100, windowMs: 60000 },
        },
      });

      const invalidEmails = [
        '',
        '   ',
        'not-an-email',
        'a@b',
        'user@localhost',
        `${'a'.repeat(245)}@neu.edu.vn`,
        'user@neu.edu.vn\r\nBcc:evil@x.com',
        'user@neu.edu.vn\nX-Inject:1',
        'test..user@neu.edu.vn',
        'test@domain..com',
        '.leading@neu.edu.vn',
        'trailing.@neu.edu.vn',
        'user\x00@neu.edu.vn',
        'user\x1f@neu.edu.vn',
        'two words@neu.edu.vn',
      ];

      for (const email of invalidEmails) {
        const res = await fetch(`${baseUrl}/api/notify/request-verification`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: 'Tester',
            email,
            interest: 'aporia',
            challengeId: 'x',
            nonce: 'y',
            solution: '0',
            signature: 'z',
            clientElapsedMs: 1000,
          }),
        });
        expect(res.status, `Expected 400 for email: ${JSON.stringify(email)}`).toBe(400);
      }
    });

    it('canonicalizes email with surrounding whitespace and uppercase to lowercase', async () => {
      const { baseUrl, mailTransport, storePath } = await startApiServer();
      const { challenge, solution } = await fetchChallengeAndSolve(baseUrl);

      const reqRes = await fetch(`${baseUrl}/api/notify/request-verification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: '  Nguyễn   Văn   An  ',
          email: '  Visitor.Name+Tag@NEU.EDU.VN  ',
          interest: 'aporia',
          challengeId: challenge.challengeId,
          nonce: challenge.nonce,
          solution,
          signature: challenge.signature,
          website: '',
          clientElapsedMs: 600,
        }),
      });
      expect(reqRes.status).toBe(202);
      const reqData = await reqRes.json();

      const outbox = mailTransport.getOutbox('visitor.name+tag@neu.edu.vn');
      expect(outbox).toHaveLength(1);
      expect(outbox[0].email).toBe('visitor.name+tag@neu.edu.vn');

      const verifyRes = await fetch(`${baseUrl}/api/notify/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          verificationId: reqData.verificationId,
          email: 'VISITOR.NAME+TAG@neu.edu.vn',
          code: outbox[0].code,
        }),
      });
      expect(verifyRes.status).toBe(200);
      const verifyData = await verifyRes.json();
      expect(verifyData.email).toBe('visitor.name+tag@neu.edu.vn');

      const saved = JSON.parse(fs.readFileSync(storePath, 'utf8'));
      expect(saved).toHaveLength(1);
      expect(saved[0].email).toBe('visitor.name+tag@neu.edu.vn');
      expect(saved[0].name).toBe('Nguyễn Văn An');
    });
  });

  describe('2. Payload Validation, Size Limit & XSS Safety', () => {
    it('enforces Content-Type 415, malformed JSON 400, >16KB 413, invalid interest/name 400, and security headers', async () => {
      const { baseUrl } = await startApiServer({
        rateLimits: {
          challenge: { max: 50, windowMs: 60000 },
          requestIp: { max: 50, windowMs: 60000 },
          requestEmail: { max: 50, windowMs: 60000 },
          verifyIp: { max: 50, windowMs: 60000 },
        },
      });

      // Wrong Content-Type
      const ctRes = await fetch(`${baseUrl}/api/notify/request-verification`, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: '{}',
      });
      expect(ctRes.status).toBe(415);
      expect(ctRes.headers.get('x-content-type-options')).toBe('nosniff');

      // Malformed JSON
      const badJsonRes = await fetch(`${baseUrl}/api/notify/request-verification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{invalid-json',
      });
      expect(badJsonRes.status).toBe(400);

      // Oversized payload > 16KB
      const hugeRes = await fetch(`${baseUrl}/api/notify/request-verification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'user@neu.edu.vn',
          interest: 'aporia',
          name: 'x'.repeat(17 * 1024),
        }),
      });
      expect(hugeRes.status).toBe(413);

      // Invalid interest
      for (const badInterest of ['vip', '', 123, 'constructor']) {
        const res = await fetch(`${baseUrl}/api/notify/request-verification`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: 'user@neu.edu.vn',
            interest: badInterest,
            name: 'Valid Name',
          }),
        });
        expect(res.status).toBe(400);
      }

      // Name > 120 chars & control chars
      const longNameRes = await fetch(`${baseUrl}/api/notify/request-verification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'user@neu.edu.vn',
          interest: 'aporia',
          name: 'A'.repeat(121),
        }),
      });
      expect(longNameRes.status).toBe(400);

      // XSS payload stored safely without crashing
      const { challenge, solution } = await fetchChallengeAndSolve(baseUrl);
      const xssRes = await fetch(`${baseUrl}/api/notify/request-verification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'xss@neu.edu.vn',
          interest: 'both',
          name: 'Thảo <script>window.__xss=1</script>',
          challengeId: challenge.challengeId,
          nonce: challenge.nonce,
          solution,
          signature: challenge.signature,
          clientElapsedMs: 500,
        }),
      });
      expect(xssRes.status).toBe(202);
      expect(xssRes.headers.get('x-content-type-options')).toBe('nosniff');
      expect(xssRes.headers.get('cache-control')).toBe('no-store');
    });
  });

  describe('3. Anti-Bot Challenge Security (HMAC, PoW, Replay, Expiry, Honeypot, Timing)', () => {
    it('rejects missing fields, tampered HMAC/nonce/id, wrong PoW, and replays with 403', async () => {
      const { baseUrl } = await startApiServer({
        rateLimits: {
          challenge: { max: 50, windowMs: 60000 },
          requestIp: { max: 50, windowMs: 60000 },
          requestEmail: { max: 50, windowMs: 60000 },
          verifyIp: { max: 50, windowMs: 60000 },
        },
      });

      // Missing challenge fields
      const missingRes = await fetch(`${baseUrl}/api/notify/request-verification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'bot@neu.edu.vn',
          interest: 'aporia',
          clientElapsedMs: 1000,
        }),
      });
      expect(missingRes.status).toBe(403);

      // Tampered HMAC signature
      const c1 = await fetchChallengeAndSolve(baseUrl);
      const badSigRes = await fetch(`${baseUrl}/api/notify/request-verification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'bot@neu.edu.vn',
          interest: 'aporia',
          challengeId: c1.challenge.challengeId,
          nonce: c1.challenge.nonce,
          solution: c1.solution,
          signature: 'f'.repeat(64),
          clientElapsedMs: 1000,
        }),
      });
      expect(badSigRes.status).toBe(403);

      // Tampered nonce
      const badNonceRes = await fetch(`${baseUrl}/api/notify/request-verification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'bot@neu.edu.vn',
          interest: 'aporia',
          challengeId: c1.challenge.challengeId,
          nonce: '0'.repeat(32),
          solution: c1.solution,
          signature: c1.challenge.signature,
          clientElapsedMs: 1000,
        }),
      });
      expect(badNonceRes.status).toBe(403);

      // Wrong PoW solution consumes challenge immediately so replay also fails
      const badPowRes = await fetch(`${baseUrl}/api/notify/request-verification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'bot@neu.edu.vn',
          interest: 'aporia',
          challengeId: c1.challenge.challengeId,
          nonce: c1.challenge.nonce,
          solution: 'definitely-wrong-pow',
          signature: c1.challenge.signature,
          clientElapsedMs: 1000,
        }),
      });
      expect(badPowRes.status).toBe(403);

      // Even with real solution, challenge c1 is already consumed (single-use)
      const replayAfterFailRes = await fetch(`${baseUrl}/api/notify/request-verification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'bot@neu.edu.vn',
          interest: 'aporia',
          challengeId: c1.challenge.challengeId,
          nonce: c1.challenge.nonce,
          solution: c1.solution,
          signature: c1.challenge.signature,
          clientElapsedMs: 1000,
        }),
      });
      expect(replayAfterFailRes.status).toBe(403);

      // Valid use + replay
      const c2 = await fetchChallengeAndSolve(baseUrl);
      const okRes = await fetch(`${baseUrl}/api/notify/request-verification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'valid@neu.edu.vn',
          interest: 'aporia',
          challengeId: c2.challenge.challengeId,
          nonce: c2.challenge.nonce,
          solution: c2.solution,
          signature: c2.challenge.signature,
          clientElapsedMs: 1000,
        }),
      });
      expect(okRes.status).toBe(202);

      const replayRes = await fetch(`${baseUrl}/api/notify/request-verification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'valid2@neu.edu.vn',
          interest: 'aporia',
          challengeId: c2.challenge.challengeId,
          nonce: c2.challenge.nonce,
          solution: c2.solution,
          signature: c2.challenge.signature,
          clientElapsedMs: 1000,
        }),
      });
      expect(replayRes.status).toBe(403);
    });

    it('rejects expired challenges, filled honeypot, and too-fast client/server timing with 403', async () => {
      let clock = 1_700_000_000_000;
      const { baseUrl, mailTransport } = await startApiServer({
        now: () => clock,
        challengeTtlMs: 1000,
        minClientElapsedMs: 500,
        minServerElapsedMs: 400,
      });

      // 1) Honeypot filled -> 403 & zero outbox messages
      const c1 = await fetchChallengeAndSolve(baseUrl);
      clock += 600;
      const honeypotRes = await fetch(`${baseUrl}/api/notify/request-verification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'honeypot@neu.edu.vn',
          interest: 'aporia',
          website: 'https://spam-bot.example',
          challengeId: c1.challenge.challengeId,
          nonce: c1.challenge.nonce,
          solution: c1.solution,
          signature: c1.challenge.signature,
          clientElapsedMs: 1000,
        }),
      });
      expect(honeypotRes.status).toBe(403);
      expect(mailTransport.getOutbox()).toHaveLength(0);

      // 2) Client elapsed too fast -> 403 and burns active unused challenge
      const c2 = await fetchChallengeAndSolve(baseUrl);
      clock += 600;
      const fastClientRes = await fetch(`${baseUrl}/api/notify/request-verification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'fastclient@neu.edu.vn',
          interest: 'aporia',
          challengeId: c2.challenge.challengeId,
          nonce: c2.challenge.nonce,
          solution: c2.solution,
          signature: c2.challenge.signature,
          clientElapsedMs: 100,
        }),
      });
      expect(fastClientRes.status).toBe(403);

      const replayAfterTimingRes = await fetch(`${baseUrl}/api/notify/request-verification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'fastclient@neu.edu.vn',
          interest: 'aporia',
          challengeId: c2.challenge.challengeId,
          nonce: c2.challenge.nonce,
          solution: c2.solution,
          signature: c2.challenge.signature,
          clientElapsedMs: 1000,
        }),
      });
      expect(replayAfterTimingRes.status).toBe(403);

      // 3) Server elapsed too fast -> 403
      const c3 = await fetchChallengeAndSolve(baseUrl);
      clock += 100; // < 400ms minServerElapsedMs
      const fastServerRes = await fetch(`${baseUrl}/api/notify/request-verification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'fastserver@neu.edu.vn',
          interest: 'aporia',
          challengeId: c3.challenge.challengeId,
          nonce: c3.challenge.nonce,
          solution: c3.solution,
          signature: c3.challenge.signature,
          clientElapsedMs: 1000,
        }),
      });
      expect(fastServerRes.status).toBe(403);

      // 4) Expired challenge -> 403
      const c4 = await fetchChallengeAndSolve(baseUrl);
      clock += 2000; // > 1000ms challengeTtlMs
      const expiredRes = await fetch(`${baseUrl}/api/notify/request-verification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'expired@neu.edu.vn',
          interest: 'aporia',
          challengeId: c4.challenge.challengeId,
          nonce: c4.challenge.nonce,
          solution: c4.solution,
          signature: c4.challenge.signature,
          clientElapsedMs: 1000,
        }),
      });
      expect(expiredRes.status).toBe(403);
    });
  });

  describe('4. Multi-Layer Rate Limiting & x-test-client-id Gating', () => {
    it('enforces per-IP and per-email 429 with Retry-After, and ignores x-test-client-id in prod mode', async () => {
      // A. Per-IP & per-email with testMailboxEnabled: true
      const { baseUrl } = await startApiServer({
        testMailboxEnabled: true,
        rateLimits: {
          challenge: { max: 50, windowMs: 60000 },
          requestIp: { max: 3, windowMs: 60000 },
          requestEmail: { max: 2, windowMs: 60000 },
          verifyIp: { max: 50, windowMs: 60000 },
        },
      });

      for (let i = 0; i < 3; i += 1) {
        const { challenge, solution } = await fetchChallengeAndSolve(baseUrl, {
          'x-test-client-id': 'bucket-ip-test',
        });
        const res = await fetch(`${baseUrl}/api/notify/request-verification`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-test-client-id': 'bucket-ip-test',
          },
          body: JSON.stringify({
            email: `user${i}@neu.edu.vn`,
            interest: 'aporia',
            challengeId: challenge.challengeId,
            nonce: challenge.nonce,
            solution,
            signature: challenge.signature,
            clientElapsedMs: 500,
          }),
        });
        expect(res.status).toBe(202);
      }

      // 4th request on same bucket -> 429 + Retry-After
      const c4 = await fetchChallengeAndSolve(baseUrl, { 'x-test-client-id': 'bucket-ip-test' });
      const ipLimited = await fetch(`${baseUrl}/api/notify/request-verification`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-test-client-id': 'bucket-ip-test',
        },
        body: JSON.stringify({
          email: 'user99@neu.edu.vn',
          interest: 'aporia',
          challengeId: c4.challenge.challengeId,
          nonce: c4.challenge.nonce,
          solution: c4.solution,
          signature: c4.challenge.signature,
          clientElapsedMs: 500,
        }),
      });
      expect(ipLimited.status).toBe(429);
      expect(Number(ipLimited.headers.get('retry-after'))).toBeGreaterThanOrEqual(1);

      // Per-email limit across DIFFERENT x-test-client-id buckets
      for (let i = 0; i < 2; i += 1) {
        const cid = `email-bucket-${i}`;
        const { challenge, solution } = await fetchChallengeAndSolve(baseUrl, { 'x-test-client-id': cid });
        const res = await fetch(`${baseUrl}/api/notify/request-verification`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-test-client-id': cid },
          body: JSON.stringify({
            email: 'target@neu.edu.vn',
            interest: 'aporia',
            challengeId: challenge.challengeId,
            nonce: challenge.nonce,
            solution,
            signature: challenge.signature,
            clientElapsedMs: 500,
          }),
        });
        expect(res.status).toBe(202);
      }
      const cEmail = await fetchChallengeAndSolve(baseUrl, { 'x-test-client-id': 'email-bucket-3' });
      const emailLimited = await fetch(`${baseUrl}/api/notify/request-verification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-test-client-id': 'email-bucket-3' },
        body: JSON.stringify({
          email: 'TARGET@NEU.EDU.VN',
          interest: 'aporia',
          challengeId: cEmail.challenge.challengeId,
          nonce: cEmail.challenge.nonce,
          solution: cEmail.solution,
          signature: cEmail.challenge.signature,
          clientElapsedMs: 500,
        }),
      });
      expect(emailLimited.status).toBe(429);
      expect(Number(emailLimited.headers.get('retry-after'))).toBeGreaterThanOrEqual(1);

      // B. When testMailboxEnabled === false, spoofing x-test-client-id CANNOT bypass IP limit
      const prodApi = await startApiServer({
        testMailboxEnabled: false,
        rateLimits: {
          challenge: { max: 50, windowMs: 60000 },
          requestIp: { max: 2, windowMs: 60000 },
          requestEmail: { max: 10, windowMs: 60000 },
          verifyIp: { max: 50, windowMs: 60000 },
        },
      });
      for (let i = 0; i < 2; i += 1) {
        const { challenge, solution } = await fetchChallengeAndSolve(prodApi.baseUrl);
        const res = await fetch(`${prodApi.baseUrl}/api/notify/request-verification`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-test-client-id': `spoof-${i}`,
          },
          body: JSON.stringify({
            email: `prod${i}@neu.edu.vn`,
            interest: 'aporia',
            challengeId: challenge.challengeId,
            nonce: challenge.nonce,
            solution,
            signature: challenge.signature,
            clientElapsedMs: 500,
          }),
        });
        expect(res.status).toBe(202);
      }
      const cProd = await fetchChallengeAndSolve(prodApi.baseUrl);
      const blockedProd = await fetch(`${prodApi.baseUrl}/api/notify/request-verification`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-test-client-id': 'spoof-bypass-attempt',
        },
        body: JSON.stringify({
          email: 'prod3@neu.edu.vn',
          interest: 'aporia',
          challengeId: cProd.challenge.challengeId,
          nonce: cProd.challenge.nonce,
          solution: cProd.solution,
          signature: cProd.challenge.signature,
          clientElapsedMs: 500,
        }),
      });
      expect(blockedProd.status).toBe(429);
    });

    it('prunes expired rateLimitBuckets after windowMs elapses and enforces maxRateLimitBuckets under distinct-IP flood', async () => {
      let clock = 1_700_000_000_000;
      const windowMs = 5000;
      const maxRateLimitBuckets = 5;

      const { api, baseUrl } = await startApiServer({
        now: () => clock,
        testMailboxEnabled: true,
        maxRateLimitBuckets,
        rateLimits: {
          challenge: { max: 2, windowMs },
          requestIp: { max: 5, windowMs },
          requestEmail: { max: 5, windowMs },
          verifyIp: { max: 5, windowMs },
        },
      });

      // 1) Populate 4 distinct client buckets
      for (let i = 0; i < 4; i += 1) {
        const res = await fetch(`${baseUrl}/api/notify/challenge`, {
          headers: { 'x-test-client-id': `client-${i}` },
        });
        expect(res.status).toBe(200);
      }
      expect(api.getStats().rateLimitBuckets).toBe(4);

      // 2) Advance clock past windowMs -> expired buckets are pruned to 0
      clock += windowMs + 1;
      expect(api.getStats().rateLimitBuckets).toBe(0);

      // 3) Simulate distinct-IP flood exceeding maxRateLimitBuckets (5) within the active window
      for (let i = 0; i < 15; i += 1) {
        const res = await fetch(`${baseUrl}/api/notify/challenge`, {
          headers: { 'x-test-client-id': `flood-${i}` },
        });
        expect(res.status).toBe(200);
        expect(api.getStats().rateLimitBuckets).toBeLessThanOrEqual(maxRateLimitBuckets);
      }
      expect(api.getStats().rateLimitBuckets).toBe(maxRateLimitBuckets);

      // Most recent bucket still enforces rate limits (max = 2)
      const secondHit = await fetch(`${baseUrl}/api/notify/challenge`, {
        headers: { 'x-test-client-id': 'flood-14' },
      });
      expect(secondHit.status).toBe(200);
      const thirdHit = await fetch(`${baseUrl}/api/notify/challenge`, {
        headers: { 'x-test-client-id': 'flood-14' },
      });
      expect(thirdHit.status).toBe(429);

      // Advance clock past windowMs again -> all flood buckets pruned
      clock += windowMs + 1;
      expect(api.getStats().rateLimitBuckets).toBe(0);
    });
  });

  describe('5. OTP Verification Security (No Leak, Wrong OTP, Lockout, Mismatch, Expiry, Replay)', () => {
    it('never leaks OTP in 202, enforces 5-attempt lockout, email binding, expiry 410, and single-use replay', async () => {
      let clock = 1_700_000_000_000;
      const { baseUrl, mailTransport } = await startApiServer({
        now: () => clock,
        otpTtlMs: 10 * 60 * 1000,
        maxOtpAttempts: 5,
        rateLimits: {
          challenge: { max: 50, windowMs: 60000 },
          requestIp: { max: 50, windowMs: 60000 },
          requestEmail: { max: 50, windowMs: 60000 },
          verifyIp: { max: 50, windowMs: 60000 },
        },
      });

      const { challenge, solution } = await fetchChallengeAndSolve(baseUrl);
      const reqRes = await fetch(`${baseUrl}/api/notify/request-verification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'student@neu.edu.vn',
          interest: 'aporia',
          challengeId: challenge.challengeId,
          nonce: challenge.nonce,
          solution,
          signature: challenge.signature,
          clientElapsedMs: 500,
        }),
      });
      expect(reqRes.status).toBe(202);
      const reqJson = await reqRes.json();
      const realOtp = mailTransport.getOutbox('student@neu.edu.vn')[0].code;

      // Never leak OTP in 202 response
      expect(JSON.stringify(reqJson)).not.toContain(realOtp);
      expect(reqJson).toMatchObject({
        status: 'verification_required',
        expiresInMinutes: 10,
      });

      // Unknown verificationId -> 401
      const badIdRes = await fetch(`${baseUrl}/api/notify/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          verificationId: 'non-existent-id',
          email: 'student@neu.edu.vn',
          code: realOtp,
        }),
      });
      expect(badIdRes.status).toBe(401);

      // Email mismatch -> 403
      const mismatchRes = await fetch(`${baseUrl}/api/notify/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          verificationId: reqJson.verificationId,
          email: 'attacker@neu.edu.vn',
          code: realOtp,
        }),
      });
      expect(mismatchRes.status).toBe(403);

      // Wrong OTP 4 times -> 401 with remainingAttempts 4, 3, 2, 1; 5th time -> 403 locked
      const wrongCode = realOtp === '000000' ? '111111' : '000000';
      for (let attempt = 1; attempt <= 4; attempt += 1) {
        const res = await fetch(`${baseUrl}/api/notify/verify`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            verificationId: reqJson.verificationId,
            email: 'student@neu.edu.vn',
            code: wrongCode,
          }),
        });
        expect(res.status).toBe(401);
        const body = await res.json();
        expect(body.remainingAttempts).toBe(5 - attempt);
      }

      const lockRes = await fetch(`${baseUrl}/api/notify/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          verificationId: reqJson.verificationId,
          email: 'student@neu.edu.vn',
          code: wrongCode,
        }),
      });
      expect(lockRes.status).toBe(403);
      expect((await lockRes.json()).remainingAttempts).toBe(0);

      // Even real OTP is now rejected because session is locked
      const postLockRes = await fetch(`${baseUrl}/api/notify/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          verificationId: reqJson.verificationId,
          email: 'student@neu.edu.vn',
          code: realOtp,
        }),
      });
      expect(postLockRes.status).toBe(403);

      // Expired OTP -> 410
      const cExp = await fetchChallengeAndSolve(baseUrl);
      const reqExp = await fetch(`${baseUrl}/api/notify/request-verification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'expire@neu.edu.vn',
          interest: 'both',
          challengeId: cExp.challenge.challengeId,
          nonce: cExp.challenge.nonce,
          solution: cExp.solution,
          signature: cExp.challenge.signature,
          clientElapsedMs: 500,
        }),
      });
      const expJson = await reqExp.json();
      const expOtp = mailTransport.getOutbox('expire@neu.edu.vn')[0].code;
      clock += 10 * 60 * 1000 + 1;
      const expiredVerify = await fetch(`${baseUrl}/api/notify/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          verificationId: expJson.verificationId,
          email: 'expire@neu.edu.vn',
          code: expOtp,
        }),
      });
      expect(expiredVerify.status).toBe(410);

      // Replay after successful verification -> 410
      const cOk = await fetchChallengeAndSolve(baseUrl);
      const reqOk = await fetch(`${baseUrl}/api/notify/request-verification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'replay@neu.edu.vn',
          interest: 'exhibition',
          challengeId: cOk.challenge.challengeId,
          nonce: cOk.challenge.nonce,
          solution: cOk.solution,
          signature: cOk.challenge.signature,
          clientElapsedMs: 500,
        }),
      });
      const okJson = await reqOk.json();
      const okOtp = mailTransport.getOutbox('replay@neu.edu.vn')[0].code;
      const v1 = await fetch(`${baseUrl}/api/notify/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          verificationId: okJson.verificationId,
          email: 'replay@neu.edu.vn',
          code: okOtp,
        }),
      });
      expect(v1.status).toBe(200);

      const v2 = await fetch(`${baseUrl}/api/notify/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          verificationId: okJson.verificationId,
          email: 'replay@neu.edu.vn',
          code: okOtp,
        }),
      });
      expect(v2.status).toBe(410);
    });
  });

  describe('6. Testability Flag Gating & Unknown Routes', () => {
    it('returns 404 on test-outbox, test-reset, and unknown /api/notify/* routes when testMailboxEnabled is false', async () => {
      const { baseUrl } = await startApiServer({ testMailboxEnabled: false });

      const outboxRes = await fetch(`${baseUrl}/api/notify/test-outbox?email=a@neu.edu.vn`);
      expect(outboxRes.status).toBe(404);

      const resetRes = await fetch(`${baseUrl}/api/notify/test-reset`, { method: 'POST' });
      expect(resetRes.status).toBe(404);

      const unknownRes = await fetch(`${baseUrl}/api/notify/non-existent`);
      expect(unknownRes.status).toBe(404);
      expect(unknownRes.headers.get('content-type')).toContain('application/json');
    });

    it('exposes test-outbox and test-reset when testMailboxEnabled is true', async () => {
      const { baseUrl } = await startApiServer({ testMailboxEnabled: true });
      const { challenge, solution } = await fetchChallengeAndSolve(baseUrl);

      await fetch(`${baseUrl}/api/notify/request-verification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'box@neu.edu.vn',
          interest: 'aporia',
          challengeId: challenge.challengeId,
          nonce: challenge.nonce,
          solution,
          signature: challenge.signature,
          clientElapsedMs: 500,
        }),
      });

      const outboxRes = await fetch(`${baseUrl}/api/notify/test-outbox?email=box@neu.edu.vn`);
      expect(outboxRes.status).toBe(200);
      const outboxJson = await outboxRes.json();
      expect(outboxJson.messages).toHaveLength(1);
      expect(outboxJson.messages[0].code).toMatch(/^\d{6}$/);

      const resetRes = await fetch(`${baseUrl}/api/notify/test-reset`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      expect(resetRes.status).toBe(200);

      const outboxAfter = await fetch(`${baseUrl}/api/notify/test-outbox?email=box@neu.edu.vn`);
      expect((await outboxAfter.json()).messages).toHaveLength(0);
    });
  });

  describe('7. Disk Persistence (Zero Plaintext OTP) & Real TCP SMTP Transport', () => {
    it('persists confirmed registration atomically without plaintext OTP on disk', async () => {
      const { baseUrl, storePath } = await startApiServer({ testMailboxEnabled: true });
      const { challenge, solution } = await fetchChallengeAndSolve(baseUrl);

      const reqRes = await fetch(`${baseUrl}/api/notify/request-verification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Lê Minh Khôi',
          email: 'khoi@neu.edu.vn',
          interest: 'aporia',
          challengeId: challenge.challengeId,
          nonce: challenge.nonce,
          solution,
          signature: challenge.signature,
          clientElapsedMs: 500,
        }),
      });
      const { verificationId } = await reqRes.json();
      const outbox = await (await fetch(`${baseUrl}/api/notify/test-outbox?email=khoi@neu.edu.vn`)).json();
      const otp = outbox.messages[0].code;

      const verifyRes = await fetch(`${baseUrl}/api/notify/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ verificationId, email: 'khoi@neu.edu.vn', code: otp }),
      });
      expect(verifyRes.status).toBe(200);

      const rawDisk = fs.readFileSync(storePath, 'utf8');
      expect(rawDisk).not.toContain(otp);
      const records = JSON.parse(rawDisk);
      expect(records).toHaveLength(1);
      expect(records[0]).toMatchObject({
        email: 'khoi@neu.edu.vn',
        name: 'Lê Minh Khôi',
        interest: 'aporia',
      });
      expect(records[0].registrationId).toMatch(/^REG-/);
      expect(records[0].otp).toBeUndefined();
      expect(records[0].code).toBeUndefined();
    });

    it('delivers email over real node:net TCP SMTP with AUTH PLAIN, HTML escaping, and CRLF injection guard', async () => {
      const receivedCommands = [];
      let capturedData = '';

      const smtpServer = net.createServer((socket) => {
        let buf = '';
        let inData = false;
        socket.write('220 localhost ESMTP ready\r\n');

        socket.on('data', (chunk) => {
          buf += chunk.toString('utf8');
          if (inData) {
            const endIdx = buf.indexOf('\r\n.\r\n');
            if (endIdx !== -1) {
              capturedData = buf.slice(0, endIdx);
              buf = buf.slice(endIdx + 5);
              inData = false;
              socket.write('250 2.0.0 Ok: queued\r\n');
            }
            return;
          }

          let nl;
          while ((nl = buf.indexOf('\r\n')) !== -1) {
            const line = buf.slice(0, nl);
            buf = buf.slice(nl + 2);
            receivedCommands.push(line);
            const upper = line.toUpperCase();
            if (upper.startsWith('EHLO')) {
              socket.write('250-localhost\r\n250 AUTH PLAIN LOGIN\r\n');
            } else if (upper.startsWith('AUTH PLAIN')) {
              socket.write('235 2.7.0 Authentication successful\r\n');
            } else if (upper.startsWith('MAIL FROM')) {
              socket.write('250 2.1.0 Ok\r\n');
            } else if (upper.startsWith('RCPT TO')) {
              socket.write('250 2.1.5 Ok\r\n');
            } else if (upper === 'DATA') {
              inData = true;
              socket.write('354 End data with <CR><LF>.<CR><LF>\r\n');
              break;
            } else if (upper === 'QUIT') {
              socket.write('221 2.0.0 Bye\r\n');
              socket.end();
            } else {
              socket.write('250 Ok\r\n');
            }
          }
        });
      });

      await new Promise((resolve) => smtpServer.listen(0, '127.0.0.1', resolve));
      openServers.push(smtpServer);
      const { port } = smtpServer.address();

      const transport = createMailTransport({
        smtpHost: '127.0.0.1',
        smtpPort: port,
        smtpSecure: false,
        smtpUser: 'tedx-mailer',
        smtpPass: 'secret-pass',
        smtpFrom: 'TEDx NEU <no-reply@tedxneu.vn>',
        captureOutbox: false,
      });

      await transport.sendVerificationOtp({
        to: 'recipient@neu.edu.vn',
        name: '<script>alert(1)</script>',
        code: '654321',
        verificationId: 'v-123',
        interest: 'aporia',
        expiresInMinutes: 10,
      });

      expect(receivedCommands.some((c) => c.startsWith('AUTH PLAIN '))).toBe(true);
      expect(receivedCommands).toContain('MAIL FROM:<no-reply@tedxneu.vn>');
      expect(receivedCommands).toContain('RCPT TO:<recipient@neu.edu.vn>');
      expect(capturedData).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
      expect(capturedData).not.toContain('<script>alert(1)</script>');
      expect(capturedData).toContain('Subject: =?UTF-8?B?');
      expect(capturedData).toContain('654321');

      await expect(
        transport.sendVerificationOtp({
          to: 'bad@neu.edu.vn\r\nBcc:evil@x.com',
          name: 'Test',
          code: '123456',
          verificationId: 'v-124',
        })
      ).rejects.toThrow(/control characters/i);
    });

    it('parses AUTH=LOGIN capability syntax and rejects stalled STARTTLS handshakes on timeout', async () => {
      // 1) AUTH=LOGIN syntax
      const authCommands = [];
      let loginStage = 0;
      const loginServer = net.createServer((socket) => {
        let buf = '';
        let inData = false;
        socket.write('220 localhost ESMTP ready\r\n');

        socket.on('data', (chunk) => {
          buf += chunk.toString('utf8');
          if (inData) {
            const endIdx = buf.indexOf('\r\n.\r\n');
            if (endIdx !== -1) {
              buf = buf.slice(endIdx + 5);
              inData = false;
              socket.write('250 2.0.0 Ok: queued\r\n');
            }
            return;
          }

          let nl;
          while ((nl = buf.indexOf('\r\n')) !== -1) {
            const line = buf.slice(0, nl);
            buf = buf.slice(nl + 2);
            authCommands.push(line);
            const upper = line.toUpperCase();
            if (upper.startsWith('EHLO')) {
              socket.write('250-localhost\r\n250 AUTH=LOGIN\r\n');
            } else if (upper === 'AUTH LOGIN') {
              loginStage = 1;
              socket.write('334 VXNlcm5hbWU6\r\n');
            } else if (loginStage === 1) {
              loginStage = 2;
              socket.write('334 UGFzc3dvcmQ6\r\n');
            } else if (loginStage === 2) {
              loginStage = 0;
              socket.write('235 2.7.0 Authentication successful\r\n');
            } else if (upper.startsWith('MAIL FROM') || upper.startsWith('RCPT TO')) {
              socket.write('250 2.1.0 Ok\r\n');
            } else if (upper === 'DATA') {
              inData = true;
              socket.write('354 End data\r\n');
              break;
            } else if (upper === 'QUIT') {
              socket.write('221 Bye\r\n');
              socket.end();
            } else {
              socket.write('250 Ok\r\n');
            }
          }
        });
      });

      await new Promise((resolve) => loginServer.listen(0, '127.0.0.1', resolve));
      openServers.push(loginServer);
      const loginPort = loginServer.address().port;

      const loginTransport = createMailTransport({
        smtpHost: '127.0.0.1',
        smtpPort: loginPort,
        smtpSecure: false,
        smtpUser: 'user-login',
        smtpPass: 'pass-login',
        smtpFrom: 'TEDx NEU <no-reply@tedxneu.vn>',
        captureOutbox: false,
      });

      await loginTransport.sendVerificationOtp({
        to: 'login-test@neu.edu.vn',
        name: 'Login User',
        code: '112233',
        verificationId: 'v-login-1',
      });
      expect(authCommands).toContain('AUTH LOGIN');

      // 2) Stalled STARTTLS handshake rejects cleanly via socket timeout guard
      const stallServer = net.createServer((socket) => {
        let buf = '';
        socket.write('220 localhost ESMTP ready\r\n');
        socket.on('data', (chunk) => {
          buf += chunk.toString('utf8');
          let nl;
          while ((nl = buf.indexOf('\r\n')) !== -1) {
            const line = buf.slice(0, nl);
            buf = buf.slice(nl + 2);
            const upper = line.toUpperCase();
            if (upper.startsWith('EHLO')) {
              socket.write('250-localhost\r\n250 STARTTLS\r\n');
            } else if (upper === 'STARTTLS') {
              socket.write('220 Ready to start TLS\r\n');
              // Intentionally stall without responding to TLS ClientHello
            }
          }
        });
      });

      await new Promise((resolve) => stallServer.listen(0, '127.0.0.1', resolve));
      openServers.push(stallServer);
      const stallPort = stallServer.address().port;

      const stallTransport = createMailTransport({
        smtpHost: '127.0.0.1',
        smtpPort: stallPort,
        smtpSecure: false,
        startTls: true,
        smtpTimeoutMs: 150,
        smtpFrom: 'TEDx NEU <no-reply@tedxneu.vn>',
        captureOutbox: false,
      });

      await expect(
        stallTransport.sendVerificationOtp({
          to: 'stall@neu.edu.vn',
          name: 'Stall User',
          code: '445566',
          verificationId: 'v-stall-1',
        })
      ).rejects.toThrow(/timed out/i);
    });
  });

  describe('8. Vite Plugin Middleware & prodServer.js Integration', () => {
    it('mounts createRegistrationMiddleware and real vite.config.js plugin to handle /api/notify/*', async () => {
      const dir = makeTempDir('tedx-vite-mw-');
      const mw = createRegistrationMiddleware({
        storePath: path.join(dir, 'reg.json'),
        testMailboxEnabled: false,
      });

      const server = http.createServer((req, res) => {
        mw(req, res, () => {
          res.statusCode = 200;
          res.end('SPA_HTML');
        });
      });

      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      openServers.push(server);
      const { port } = server.address();

      const chRes = await fetch(`http://127.0.0.1:${port}/api/notify/challenge`);
      expect(chRes.status).toBe(200);

      const gatedRes = await fetch(`http://127.0.0.1:${port}/api/notify/test-outbox`);
      expect(gatedRes.status).toBe(404);

      const spaRes = await fetch(`http://127.0.0.1:${port}/`);
      expect(spaRes.status).toBe(200);
      expect(await spaRes.text()).toBe('SPA_HTML');

      // Also verify real vite.config.js plugin exports configureServer + configurePreviewServer in Node
      const script = [
        "import http from 'node:http';",
        "import cfg from './vite.config.js';",
        "const plugin = cfg.plugins.find((p) => p && p.name === 'tedx-registration-api');",
        "if (!plugin || typeof plugin.configureServer !== 'function' || typeof plugin.configurePreviewServer !== 'function') throw new Error('Missing Vite plugin hooks');",
        'const mws = [];',
        'plugin.configurePreviewServer({ middlewares: { use: (fn) => mws.push(fn) } });',
        'const srv = http.createServer((req, res) => {',
        "  let i = 0; const next = () => { const fn = mws[i++]; if (!fn) { res.statusCode = 200; res.end('OK'); return; } fn(req, res, next); }; next();",
        '});',
        "await new Promise((r) => srv.listen(0, '127.0.0.1', r));",
        'const { port } = srv.address();',
        'const r1 = await fetch(`http://127.0.0.1:${port}/api/notify/challenge`);',
        'const r2 = await fetch(`http://127.0.0.1:${port}/api/notify/test-outbox`);',
        'srv.closeAllConnections?.();',
        'srv.close();',
        'console.log(JSON.stringify({ ch: r1.status, outbox: r2.status }));',
      ].join('\n');

      const { stdout } = await execFileAsync(process.execPath, ['--input-type=module', '-e', script], {
        cwd: process.cwd(),
        env: { ...process.env, TEDX_ENABLE_TEST_MAILBOX: '0' },
      });
      const parsed = JSON.parse(stdout.trim());
      expect(parsed.ch).toBe(200);
      expect(parsed.outbox).toBe(404);
    });

    it('serves dist static files, SPA fallback, security headers, hashed-only immutable cache, blocks traversal & symlink escape, and gates test-outbox in prodServer.js', async () => {
      const distDir = makeTempDir('tedx-dist-');
      const outsideDir = makeTempDir('tedx-outside-');
      const dataDir = makeTempDir('tedx-prod-data-');
      fs.mkdirSync(path.join(distDir, 'assets'), { recursive: true });
      fs.writeFileSync(path.join(distDir, 'index.html'), '<!doctype html><html><body>TEDx NEU</body></html>', 'utf8');
      fs.writeFileSync(path.join(distDir, 'assets', 'LOGO TEDx.txt'), 'logo', 'utf8');
      fs.writeFileSync(path.join(distDir, 'assets', 'index-AbCd1234.js'), 'console.log("ok");', 'utf8');
      fs.writeFileSync(path.join(outsideDir, 'secret.txt'), 'TOP_SECRET', 'utf8');
      fs.symlinkSync(
        outsideDir,
        path.join(distDir, 'escape-link'),
        process.platform === 'win32' ? 'junction' : 'dir'
      );

      const prodApp = createProdServer({
        distDir,
        apiOptions: {
          storePath: path.join(dataDir, 'registrations.json'),
          testMailboxEnabled: false,
        },
      });
      const addr = await prodApp.listen(0, '127.0.0.1');
      openServers.push(prodApp.server);
      const baseUrl = `http://127.0.0.1:${addr.port}`;

      const homeRes = await fetch(`${baseUrl}/`);
      expect(homeRes.status).toBe(200);
      expect(homeRes.headers.get('x-content-type-options')).toBe('nosniff');
      expect(homeRes.headers.get('x-frame-options')).toBe('DENY');
      expect(homeRes.headers.get('cache-control')).toBe('no-store, no-cache, must-revalidate');
      expect(await homeRes.text()).toContain('TEDx NEU');

      const encodedAssetRes = await fetch(`${baseUrl}/assets/LOGO%20TEDx.txt`);
      expect(encodedAssetRes.status).toBe(200);
      expect(encodedAssetRes.headers.get('cache-control')).toBe('public, max-age=3600');
      expect(await encodedAssetRes.text()).toBe('logo');

      const hashedAssetRes = await fetch(`${baseUrl}/assets/index-AbCd1234.js`);
      expect(hashedAssetRes.status).toBe(200);
      expect(hashedAssetRes.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');

      const spaRoute = await fetch(`${baseUrl}/trien-lam`);
      expect(spaRoute.status).toBe(200);
      expect(spaRoute.headers.get('cache-control')).toBe('no-store, no-cache, must-revalidate');
      expect(await spaRoute.text()).toContain('TEDx NEU');

      const missingAsset = await fetch(`${baseUrl}/assets/does-not-exist.js`);
      expect(missingAsset.status).toBe(404);

      const symlinkEscapeRes = await fetch(`${baseUrl}/escape-link/secret.txt`);
      expect(symlinkEscapeRes.status).toBe(403);

      const traversalStatus = await new Promise((resolve, reject) => {
        const req = http.request(
          {
            host: '127.0.0.1',
            port: addr.port,
            method: 'GET',
            path: '/%2e%2e/%2e%2e/package.json',
          },
          (res) => {
            res.resume();
            resolve(res.statusCode);
          }
        );
        req.on('error', reject);
        req.end();
      });
      expect(traversalStatus).toBe(403);

      const challengeRes = await fetch(`${baseUrl}/api/notify/challenge`);
      expect(challengeRes.status).toBe(200);

      const testOutboxRes = await fetch(`${baseUrl}/api/notify/test-outbox`);
      expect(testOutboxRes.status).toBe(404);
    });
  });

  describe('9. <RegistrationSection /> Multi-Step UI Integration (Real Ephemeral Backend)', () => {
    it('completes Aporia CTA activation, PoW + request-verification, wrong OTP feedback, and 200 OTP confirmation with zero DD/MM dates in Card 2/panel', async () => {
      const { baseUrl } = await startApiServer({
        testMailboxEnabled: true,
        powDifficulty: 2,
        minClientElapsedMs: 0,
        minServerElapsedMs: 0,
      });

      const originalFetch = globalThis.fetch;
      globalThis.fetch = (input, init) => {
        if (typeof input === 'string' && input.startsWith('/')) {
          return originalFetch(`${baseUrl}${input}`, init);
        }
        return originalFetch(input, init);
      };

      try {
        const user = userEvent.setup();
        const { container } = render(React.createElement(RegistrationSection, { isMaintenanceMode: false, enableAporiaRegistration: true }));

        // Exactly 2 <h3> headings inside #dang-ky-ve (required by E2E getRegistrationCards)
        const section = container.querySelector('#dang-ky-ve');
        expect(section).toBeInTheDocument();
        expect(section.querySelectorAll('h3')).toHaveLength(2);

        // First input[type="text"] must be Name (honeypot must come AFTER Name & Email)
        const textInputs = section.querySelectorAll('input[type="text"]');
        expect(textInputs.length).toBeGreaterThanOrEqual(2);
        expect(textInputs[0].getAttribute('name')).not.toBe('website');
        expect(textInputs[1].getAttribute('name')).toBe('website');

        // Activate Aporia CTA
        const aporiaCta = screen.getByTestId('aporia-notify-cta');
        await user.click(aporiaCta);

        const emailInput = container.querySelector('#notify-email');
        expect(document.activeElement).toBe(emailInput);

        // Fill Name (including XSS string) and Email
        await user.type(textInputs[0], 'Phương Thảo <script>window.__xss=1</script>');
        await user.type(emailInput, 'thao.aporia@neu.edu.vn');

        const submitBtn = section.querySelector('button[type="submit"]');
        await user.click(submitBtn);

        // Wait for Step 2 OTP form
        await waitFor(() => {
          expect(screen.getByTestId('otp-verification-form')).toBeInTheDocument();
        });
        expect(window.__xss).toBeUndefined();

        const panel = container.querySelector('#aporia-notify-panel');
        expect(panel.textContent).toContain('Bước 2 trên 2');
        expect(panel.textContent).toContain('10 phút');
        expect(panel.textContent).not.toMatch(/\b\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b/);
        expect(panel.textContent).not.toMatch(/demo|thử nghiệm|mô phỏng|xem trước|TEDx\s+(?:NEU\s+)?Talk/i);

        // Fetch real OTP from test-outbox
        const outboxRes = await originalFetch(`${baseUrl}/api/notify/test-outbox?email=thao.aporia@neu.edu.vn`);
        const outboxData = await outboxRes.json();
        expect(outboxData.messages).toHaveLength(1);
        const realOtp = outboxData.messages[0].code;
        const wrongOtp = realOtp === '000000' ? '111111' : '000000';

        // Try wrong OTP first -> shows remaining attempts
        const otpInput = screen.getByTestId('otp-input');
        await user.type(otpInput, wrongOtp);
        await user.click(screen.getByRole('button', { name: /Xác nhận mã OTP/i }));

        await waitFor(() => {
          expect(screen.getByTestId('registration-error')).toBeInTheDocument();
        });
        expect(screen.getByTestId('registration-error').textContent).toContain('4');

        // Enter real OTP -> confirmed!
        await user.clear(otpInput);
        await user.type(otpInput, realOtp);
        await user.click(screen.getByRole('button', { name: /Xác nhận mã OTP/i }));

        await waitFor(() => {
          expect(screen.getByTestId('registration-confirmed')).toBeInTheDocument();
        });
        const confirmedBox = screen.getByTestId('registration-confirmed');
        expect(confirmedBox.textContent).toContain('Xác thực email & đăng ký thành công!');
        expect(confirmedBox.textContent).toContain('thao.aporia@neu.edu.vn');
        expect(panel.textContent).not.toMatch(/\b\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b/);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  });
});
