import net from 'node:net';
import tls from 'node:tls';

const DEFAULT_MAX_OUTBOX = 500;
const DEFAULT_SMTP_TIMEOUT_MS = 15000;

function assertNoCrlf(value, fieldName) {
  const str = String(value ?? '');
  if (/[\r\n\0]/.test(str)) {
    throw new Error(`Invalid control characters in ${fieldName}`);
  }
  return str;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function encodeSubjectBase64(subject) {
  assertNoCrlf(subject, 'subject');
  const b64 = Buffer.from(subject, 'utf8').toString('base64');
  return `=?UTF-8?B?${b64}?=`;
}

function extractEnvelopeAddress(fromHeader) {
  const clean = assertNoCrlf(fromHeader, 'SMTP_FROM').trim();
  const match = clean.match(/<([^<>]+)>/);
  const address = (match ? match[1] : clean).trim();
  if (!address || /[\s<>]/.test(address) || !address.includes('@')) {
    throw new Error('Invalid SMTP_FROM address');
  }
  return address;
}

function dotStuffSmtpBody(rawMessage) {
  const normalized = rawMessage.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');
  const stuffed = lines.map((line) => (line.startsWith('.') ? `.${line}` : line));
  return stuffed.join('\r\n');
}

function maskEmail(email) {
  const [local = '', domain = ''] = String(email).split('@');
  if (!local || !domain) return '***';
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

function interestLabelVi(interest) {
  if (interest === 'exhibition') return 'Triển lãm nghệ thuật RẠN';
  if (interest === 'aporia') return 'Sự kiện chính TEDx NEU: Aporia';
  return 'Triển lãm RẠN & TEDx NEU: Aporia';
}

function buildVerificationEmail({ fromHeader, to, name, code, interest, expiresInMinutes }) {
  const safeFrom = assertNoCrlf(fromHeader, 'fromHeader').trim();
  const safeTo = assertNoCrlf(to, 'to').trim();
  const safeName = escapeHtml(name ? name.trim() : 'Bạn');
  const safeCode = escapeHtml(code);
  const safeInterest = escapeHtml(interestLabelVi(interest));
  const ttlMinutes = Number.isFinite(Number(expiresInMinutes)) ? Number(expiresInMinutes) : 10;

  const subjectText = `[TEDx NEU] Mã xác nhận email đăng ký (${code})`;
  const encodedSubject = encodeSubjectBase64(subjectText);

  const htmlBody = [
    '<!DOCTYPE html>',
    '<html lang="vi">',
    '<head><meta charset="UTF-8" /></head>',
    '<body style="font-family: Arial, sans-serif; background:#050715; color:#f4f4f5; padding:24px;">',
    '  <div style="max-width:520px; margin:0 auto; background:#0b1024; border:1px solid rgba(255,255,255,0.16); border-radius:16px; padding:24px;">',
    '    <h2 style="margin:0 0 12px; color:#ffffff;">TEDx NEU — Xác thực địa chỉ email</h2>',
    `    <p style="margin:0 0 12px; color:#d4d4d8;">Xin chào <strong>${safeName}</strong>,</p>`,
    `    <p style="margin:0 0 16px; color:#d4d4d8;">Bạn đã yêu cầu nhận thông báo mở cổng cho: <strong>${safeInterest}</strong>.</p>`,
    '    <div style="background:#141a33; border:1px solid #EB0028; border-radius:12px; padding:16px; text-align:center; margin:16px 0;">',
    '      <div style="font-size:12px; color:#F0DCC0; text-transform:uppercase; letter-spacing:1px;">Mã xác nhận của bạn</div>',
    `      <div style="font-size:32px; font-weight:700; letter-spacing:8px; color:#ffffff; margin-top:6px;">${safeCode}</div>`,
    '    </div>',
    `    <p style="margin:0; font-size:13px; color:#a1a1aa;">Mã có hiệu lực trong <strong>${ttlMinutes} phút</strong>. Nếu bạn không thực hiện yêu cầu này, vui lòng bỏ qua email.</p>`,
    '  </div>',
    '</body>',
    '</html>',
  ].join('\n');

  const headers = [
    `From: ${safeFrom}`,
    `To: <${safeTo}>`,
    `Subject: ${encodedSubject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: 8bit',
  ];

  return `${headers.join('\r\n')}\r\n\r\n${htmlBody}`;
}

function createSmtpClient(socket, timeoutMs) {
  let buffer = '';
  let closed = false;
  let pendingResolve = null;
  let pendingReject = null;
  let currentLines = [];

  const cleanup = () => {
    socket.removeListener('data', onData);
    socket.removeListener('error', onError);
    socket.removeListener('close', onClose);
    socket.removeListener('timeout', onTimeout);
  };

  const failPending = (err) => {
    if (pendingReject) {
      const rej = pendingReject;
      pendingResolve = null;
      pendingReject = null;
      rej(err);
    }
  };

  const processBuffer = () => {
    while (pendingResolve) {
      const idx = buffer.indexOf('\n');
      if (idx === -1) break;
      const rawLine = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 1);
      const line = rawLine.replace(/\r$/, '');
      currentLines.push(line);

      const match = line.match(/^(\d{3})([ -])(.*)$/);
      if (match && match[2] === ' ') {
        const res = pendingResolve;
        const lines = currentLines;
        pendingResolve = null;
        pendingReject = null;
        currentLines = [];
        res({ code: Number(match[1]), text: lines.join('\n') });
      }
    }
  };

  const onData = (chunk) => {
    buffer += chunk.toString('utf8');
    processBuffer();
  };

  const onError = (err) => {
    closed = true;
    failPending(err);
  };

  const onClose = () => {
    closed = true;
    failPending(new Error('SMTP connection closed unexpectedly'));
  };

  const onTimeout = () => {
    socket.destroy(new Error('SMTP connection timed out'));
  };

  socket.setTimeout(timeoutMs);
  socket.on('data', onData);
  socket.on('error', onError);
  socket.on('close', onClose);
  socket.on('timeout', onTimeout);

  const readResponse = () => {
    if (closed) {
      return Promise.reject(new Error('SMTP connection already closed'));
    }
    if (pendingResolve) {
      return Promise.reject(new Error('Concurrent SMTP read not supported'));
    }
    return new Promise((resolve, reject) => {
      pendingResolve = resolve;
      pendingReject = reject;
      processBuffer();
    });
  };

  const sendCommand = async (cmd, expectedCodes) => {
    socket.write(`${cmd}\r\n`);
    const response = await readResponse();
    if (!expectedCodes.includes(response.code)) {
      throw new Error(`SMTP error (${response.code}) for ${cmd.split(' ')[0]}: ${response.text}`);
    }
    return response;
  };

  const rebindSocket = (newSocket) => {
    cleanup();
    socket = newSocket;
    buffer = '';
    currentLines = [];
    closed = false;
    socket.setTimeout(timeoutMs);
    socket.on('data', onData);
    socket.on('error', onError);
    socket.on('close', onClose);
    socket.on('timeout', onTimeout);
  };

  return {
    readResponse,
    sendCommand,
    rebindSocket,
    cleanup,
    getSocket: () => socket,
  };
}

async function sendOverSmtp(config, payload) {
  const toAddress = assertNoCrlf(payload.to, 'recipient').trim();
  if (!toAddress || /[\s<>]/.test(toAddress) || !toAddress.includes('@')) {
    throw new Error('Invalid recipient email');
  }
  const fromAddress = extractEnvelopeAddress(config.smtpFrom);
  const rawMime = buildVerificationEmail({
    fromHeader: config.smtpFrom,
    to: toAddress,
    name: payload.name,
    code: payload.code,
    interest: payload.interest,
    expiresInMinutes: payload.expiresInMinutes,
  });

  const servername = net.isIP(config.smtpHost) ? undefined : config.smtpHost;

  const initialSocket = await new Promise((resolve, reject) => {
    const onError = (err) => reject(err);
    if (config.smtpSecure) {
      const sock = tls.connect(
        {
          host: config.smtpHost,
          port: config.smtpPort,
          servername,
          rejectUnauthorized: config.rejectUnauthorized,
        },
        () => {
          sock.removeListener('error', onError);
          resolve(sock);
        }
      );
      sock.once('error', onError);
    } else {
      const sock = net.connect({ host: config.smtpHost, port: config.smtpPort }, () => {
        sock.removeListener('error', onError);
        resolve(sock);
      });
      sock.once('error', onError);
    }
  });

  const client = createSmtpClient(initialSocket, config.smtpTimeoutMs);
  try {
    const greeting = await client.readResponse();
    if (greeting.code !== 220) {
      throw new Error(`SMTP greeting rejected (${greeting.code}): ${greeting.text}`);
    }

    let ehlo = await client.sendCommand(`EHLO ${config.heloDomain}`, [250]);

    const supportsStartTls = /\bSTARTTLS\b/i.test(ehlo.text);
    const shouldStartTls =
      !config.smtpSecure &&
      (config.startTls === true || (config.startTls !== false && supportsStartTls));

    if (shouldStartTls) {
      await client.sendCommand('STARTTLS', [220]);
      const plainSock = client.getSocket();
      client.cleanup();
      const tlsSock = await new Promise((resolve, reject) => {
        let settled = false;
        let upgraded;

        const cleanupUpgradeListeners = () => {
          plainSock.removeListener('timeout', onUpgradeTimeout);
          plainSock.removeListener('error', onUpgradeError);
          if (upgraded) {
            upgraded.removeListener('timeout', onUpgradeTimeout);
            upgraded.removeListener('error', onUpgradeError);
          }
        };

        const finishReject = (err) => {
          if (settled) return;
          settled = true;
          cleanupUpgradeListeners();
          reject(err);
        };

        const onUpgradeError = (err) => {
          finishReject(err);
        };

        const onUpgradeTimeout = () => {
          const timeoutErr = new Error('SMTP STARTTLS handshake timed out');
          finishReject(timeoutErr);
          plainSock.on('error', () => {});
          if (upgraded) {
            upgraded.on('error', () => {});
            if (!upgraded.destroyed) {
              upgraded.destroy();
            }
          }
          if (!plainSock.destroyed) {
            plainSock.destroy();
          }
        };

        plainSock.setTimeout(config.smtpTimeoutMs);
        plainSock.once('timeout', onUpgradeTimeout);
        plainSock.once('error', onUpgradeError);

        upgraded = tls.connect(
          {
            socket: plainSock,
            servername,
            rejectUnauthorized: config.rejectUnauthorized,
          },
          () => {
            if (settled) return;
            settled = true;
            cleanupUpgradeListeners();
            resolve(upgraded);
          }
        );
        upgraded.once('timeout', onUpgradeTimeout);
        upgraded.once('error', onUpgradeError);
      });
      client.rebindSocket(tlsSock);
      ehlo = await client.sendCommand(`EHLO ${config.heloDomain}`, [250]);
    }

    if (config.smtpUser && config.smtpPass) {
      const authMatch = ehlo.text.match(/AUTH[\s=]+([^\n]+)/i);
      const mechanisms = authMatch ? authMatch[1].toUpperCase() : 'PLAIN';
      if (mechanisms.includes('PLAIN')) {
        const token = Buffer.from(`\0${config.smtpUser}\0${config.smtpPass}`, 'utf8').toString('base64');
        await client.sendCommand(`AUTH PLAIN ${token}`, [235]);
      } else if (mechanisms.includes('LOGIN')) {
        await client.sendCommand('AUTH LOGIN', [334]);
        await client.sendCommand(Buffer.from(config.smtpUser, 'utf8').toString('base64'), [334]);
        await client.sendCommand(Buffer.from(config.smtpPass, 'utf8').toString('base64'), [235]);
      } else {
        const token = Buffer.from(`\0${config.smtpUser}\0${config.smtpPass}`, 'utf8').toString('base64');
        await client.sendCommand(`AUTH PLAIN ${token}`, [235]);
      }
    }

    await client.sendCommand(`MAIL FROM:<${fromAddress}>`, [250]);
    await client.sendCommand(`RCPT TO:<${toAddress}>`, [250, 251]);
    await client.sendCommand('DATA', [354]);

    const stuffed = dotStuffSmtpBody(rawMime);
    client.getSocket().write(`${stuffed}\r\n.\r\n`);
    const dataResp = await client.readResponse();
    if (dataResp.code !== 250) {
      throw new Error(`SMTP DATA rejected (${dataResp.code}): ${dataResp.text}`);
    }

    try {
      await client.sendCommand('QUIT', [221]);
    } catch {
      // Ignore QUIT close race after 250 DATA acceptance
    }
  } finally {
    client.cleanup();
    const sock = client.getSocket();
    if (sock && !sock.destroyed) {
      sock.destroy();
    }
  }
}

export function createMailTransport(options = {}) {
  const smtpHost = String(options.smtpHost ?? process.env.SMTP_HOST ?? '').trim();
  const smtpPort = Number(options.smtpPort ?? process.env.SMTP_PORT ?? 587);
  const smtpSecure =
    options.smtpSecure ??
    (process.env.SMTP_SECURE !== undefined
      ? process.env.SMTP_SECURE === 'true'
      : smtpPort === 465);
  const smtpUser = String(options.smtpUser ?? process.env.SMTP_USER ?? '');
  const smtpPass = String(options.smtpPass ?? process.env.SMTP_PASS ?? '');
  const smtpFrom = String(options.smtpFrom ?? process.env.SMTP_FROM ?? 'TEDx NEU <no-reply@tedxneu.vn>');
  const heloDomain = String(options.heloDomain ?? 'localhost');
  const smtpTimeoutMs = Number(options.smtpTimeoutMs ?? DEFAULT_SMTP_TIMEOUT_MS);
  const rejectUnauthorized = options.rejectUnauthorized ?? true;
  const startTls = options.startTls;
  const maxOutboxEntries = Number(options.maxOutboxEntries ?? DEFAULT_MAX_OUTBOX);
  const captureOutbox =
    options.captureOutbox ?? (!smtpHost || process.env.TEDX_ENABLE_TEST_MAILBOX === '1');
  const logDevOtp = options.logDevOtp ?? (process.env.TEDX_LOG_DEV_OTP === '1');

  const outbox = [];

  const pushOutbox = (entry) => {
    if (outbox.length >= maxOutboxEntries) {
      outbox.shift();
    }
    outbox.push(entry);
  };

  return {
    mode: smtpHost ? 'smtp' : 'outbox',

    async sendVerificationOtp({ to, name = '', code, verificationId, interest = 'both', expiresInMinutes = 10, sentAt }) {
      const normalizedTo = assertNoCrlf(to, 'recipient').trim().toLowerCase();
      assertNoCrlf(name, 'name');
      assertNoCrlf(code, 'code');
      assertNoCrlf(verificationId, 'verificationId');

      const timestamp = sentAt || new Date().toISOString();

      if (smtpHost) {
        await sendOverSmtp(
          {
            smtpHost,
            smtpPort,
            smtpSecure,
            smtpUser,
            smtpPass,
            smtpFrom,
            heloDomain,
            smtpTimeoutMs,
            rejectUnauthorized,
            startTls,
          },
          {
            to: normalizedTo,
            name,
            code,
            interest,
            expiresInMinutes,
          }
        );
      }

      if (captureOutbox) {
        pushOutbox({
          email: normalizedTo,
          name: String(name || ''),
          code: String(code),
          verificationId: String(verificationId),
          interest: String(interest),
          sentAt: timestamp,
        });
      }

      if (logDevOtp) {
        console.info(`[mailTransport] verification OTP for ${maskEmail(normalizedTo)}: ${code}`);
      }

      return { accepted: true, mode: smtpHost ? 'smtp' : 'outbox' };
    },

    getOutbox(email) {
      if (!email) {
        return outbox.map((item) => ({ ...item }));
      }
      const target = String(email).trim().toLowerCase();
      return outbox.filter((item) => item.email === target).map((item) => ({ ...item }));
    },

    clearOutbox(email) {
      if (!email) {
        outbox.length = 0;
        return;
      }
      const target = String(email).trim().toLowerCase();
      for (let i = outbox.length - 1; i >= 0; i -= 1) {
        if (outbox[i].email === target) {
          outbox.splice(i, 1);
        }
      }
    },
  };
}
