import React, { useState, useRef, useEffect } from 'react';
import {
  Ticket,
  BellRing,
  Calendar,
  MapPin,
  Award,
  CheckCircle2,
  Clock,
  Sparkles,
  Flame,
  ShieldCheck,
  MailCheck,
  AlertCircle,
  Loader2,
  RefreshCw,
  ExternalLink,
  Globe,
} from 'lucide-react';
import defaultFeed from '../../data/fanpageUpdates.json';
import { EXHIBITION_DATA, getAporiaRegistrationPhase } from '../../data/exhibitionData';
import { useLanguage } from '../../context/LanguageContext';

const IS_STATIC_ARCHIVE = import.meta.env.VITE_STATIC_ARCHIVE === 'true';

function getInitialTicketStatus() {
  const live = typeof window !== 'undefined' ? window.__TEDX_BOOTSTRAP__?.updates?.ticketStatus : null;
  return live || defaultFeed?.ticketStatus || null;
}

const SHA256_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

function rotr(value, bits) {
  return (value >>> bits) | (value << (32 - bits));
}

function sha256PureJsHex(input) {
  const utf8Bytes = new TextEncoder().encode(input);
  const bitLen = utf8Bytes.length * 8;
  const totalLen = Math.ceil((utf8Bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(totalLen);
  padded.set(utf8Bytes);
  padded[utf8Bytes.length] = 0x80;

  const view = new DataView(padded.buffer);
  const highBits = Math.floor(bitLen / 0x100000000);
  const lowBits = bitLen >>> 0;
  view.setUint32(totalLen - 8, highBits, false);
  view.setUint32(totalLen - 4, lowBits, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);

  for (let offset = 0; offset < totalLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((val) => val.toString(16).padStart(8, '0'))
    .join('');
}

async function sha256Hex(input) {
  if (typeof globalThis.crypto?.subtle?.digest === 'function') {
    const encoded = new TextEncoder().encode(input);
    const buffer = await globalThis.crypto.subtle.digest('SHA-256', encoded);
    const bytes = new Uint8Array(buffer);
    let hex = '';
    for (let i = 0; i < bytes.length; i += 1) {
      hex += bytes[i].toString(16).padStart(2, '0');
    }
    return hex;
  }
  return sha256PureJsHex(input);
}

async function solvePowChallenge({ challengeId, nonce, difficulty }, { signal, yieldEvery = 250 } = {}) {
  const safeDifficulty = Math.max(0, Math.min(8, Number(difficulty) || 0));
  const prefix = '0'.repeat(safeDifficulty);

  for (let counter = 0; counter < 5_000_000; counter += 1) {
    if (signal?.aborted) {
      const abortErr = new Error('PoW aborted');
      abortErr.name = 'AbortError';
      throw abortErr;
    }
    const solution = String(counter);
    const digest = await sha256Hex(`${challengeId}:${nonce}:${solution}`);
    if (digest.startsWith(prefix)) {
      return solution;
    }
    if (counter > 0 && counter % yieldEvery === 0) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }
  throw new Error('PoW search exhausted');
}

const INTEREST_OPTIONS = [
  { id: 'exhibition', label: { vi: '1. Triển lãm RẠN', en: '1. RẠN Exhibition' } },
  { id: 'aporia', label: { vi: '2. TEDx NEU 2026: APORIA', en: '2. TEDx NEU 2026: APORIA' } },
  { id: 'both', label: { vi: '3. Cả hai sự kiện', en: '3. Both events' } },
];

function getInterestLabel(interestId, lang = 'vi') {
  const found = INTEREST_OPTIONS.find((opt) => opt.id === interestId);
  return found ? found.label[lang] : lang === 'vi' ? '3. Cả hai sự kiện' : '3. Both events';
}

function isClientEmailValid(rawEmail) {
  if (typeof rawEmail !== 'string') return false;
  if (/[\x00-\x1F\x7F]/.test(rawEmail)) return false;
  const trimmed = rawEmail.trim();
  if (!trimmed || trimmed.length > 254 || /\s/.test(trimmed)) return false;
  const parts = trimmed.split('@');
  if (parts.length !== 2) return false;
  const [local, domain] = parts;
  if (!local || local.length > 64 || local.startsWith('.') || local.endsWith('.') || local.includes('..')) {
    return false;
  }
  if (!domain || domain.length < 3 || domain.startsWith('.') || domain.endsWith('.') || domain.includes('..') || !domain.includes('.')) {
    return false;
  }
  const tld = domain.split('.').pop();
  return Boolean(tld && /^(?:[a-zA-Z]{2,}|xn--[a-zA-Z0-9-]{2,})$/.test(tld));
}

export default function RegistrationSection({
  enableAporiaRegistration = false,
  viewMode = 'all', // 'all' | 'tickets' | 'main-event'
} = {}) {
  const { lang } = useLanguage();
  const aporiaEvent = EXHIBITION_DATA.events[1];
  const [ticketStatus, setTicketStatus] = useState(getInitialTicketStatus);
  const regPhase = getAporiaRegistrationPhase(new Date(), { ticketStatus });
  const isEarlyBirdOpen = regPhase === 'early-bird-open';
  const isGeneralOpen = regPhase === 'general-open';
  const isGeneralClosed = regPhase === 'general-closed';
  const [step, setStep] = useState('input'); // 'input' | 'verify' | 'confirmed'
  const [notifyEmail, setNotifyEmail] = useState('');
  const [notifyName, setNotifyName] = useState('');
  const [selectedInterest, setSelectedInterest] = useState('both');
  const [honeypot, setHoneypot] = useState('');
  const [isAporiaHighlighted, setIsAporiaHighlighted] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [statusHint, setStatusHint] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [verifySession, setVerifySession] = useState(null);
  const [otpCode, setOtpCode] = useState('');
  const [remainingAttempts, setRemainingAttempts] = useState(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [confirmedData, setConfirmedData] = useState(null);

  const emailInputRef = useRef(null);
  const otpInputRef = useRef(null);
  const panelRef = useRef(null);
  const submitLockRef = useRef(false);
  const formLoadedAtRef = useRef(Date.now());
  const abortControllerRef = useRef(null);

  useEffect(() => {
    let active = true;
    if (typeof fetch !== 'function') return undefined;
    const loadTicketStatus = () => {
      fetch('/api/fanpage-updates', { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (active && data?.ticketStatus) {
            setTicketStatus(data.ticketStatus);
          }
        })
        .catch(() => {});
    };
    loadTicketStatus();
    const timer = setInterval(loadTicketStatus, 5 * 60 * 1000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const handleActivateAporiaFlow = () => {
    setSelectedInterest('aporia');
    setIsAporiaHighlighted(true);
    setErrorMsg('');

    if (step === 'confirmed') {
      setStep('input');
      setConfirmedData(null);
      setVerifySession(null);
      setOtpCode('');
      setRemainingAttempts(null);
    }

    if (panelRef.current && typeof panelRef.current.scrollIntoView === 'function') {
      panelRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    setTimeout(() => {
      if (step === 'verify' && otpInputRef.current) {
        otpInputRef.current.focus();
      } else if (emailInputRef.current) {
        emailInputRef.current.focus();
      }
    }, 0);
  };

  const executeVerificationRequest = async ({ email, name, interest }) => {
    if (submitLockRef.current) return;
    submitLockRef.current = true;

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsSubmitting(true);
    setErrorMsg('');
    setStatusHint(lang === 'vi' ? 'Đang khởi tạo phiên bảo mật...' : 'Initializing security session...');

    try {
      const challengeRes = await fetch('/api/notify/challenge', {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal,
      });

      if (challengeRes.status === 429) {
        const retryHeader = Number(challengeRes.headers.get('Retry-After') || 60);
        const body = await challengeRes.json().catch(() => ({}));
        const waitSec = Number(body.retryAfterSeconds || retryHeader || 60);
        setErrorMsg(
          lang === 'vi'
            ? `Bạn thao tác quá nhanh. Vui lòng thử lại sau ${waitSec} giây.`
            : `Too many requests. Please try again in ${waitSec}s.`
        );
        return;
      }

      if (!challengeRes.ok) {
        setErrorMsg(
          lang === 'vi'
            ? 'Không thể khởi tạo phiên xác thực bảo mật. Vui lòng thử lại.'
            : 'Unable to initialize security verification session. Please try again.'
        );
        return;
      }

      const challenge = await challengeRes.json();
      setStatusHint(
        lang === 'vi'
          ? 'Đang thực hiện kiểm tra bảo mật chống tự động...'
          : 'Running automated security check...'
      );

      const solution = await solvePowChallenge(challenge, { signal: controller.signal });
      const clientElapsedMs = Math.max(0, Date.now() - formLoadedAtRef.current);

      setStatusHint(
        lang === 'vi' ? 'Đang gửi mã xác nhận qua email...' : 'Sending verification code via email...'
      );

      const reqRes = await fetch('/api/notify/request-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          email,
          interest,
          challengeId: challenge.challengeId,
          nonce: challenge.nonce,
          solution,
          signature: challenge.signature,
          website: honeypot,
          clientElapsedMs,
        }),
        signal: controller.signal,
      });

      const payload = await reqRes.json().catch(() => ({}));

      if (reqRes.status === 202 && payload.verificationId) {
        setVerifySession({
          verificationId: payload.verificationId,
          maskedEmail: payload.maskedEmail || email,
          submittedEmail: email.trim().toLowerCase(),
          expiresAt: payload.expiresAt,
          expiresInMinutes: payload.expiresInMinutes || 10,
          name,
          interest,
        });
        setOtpCode('');
        setRemainingAttempts(null);
        setResendCooldown(45);
        setStep('verify');
        setTimeout(() => {
          otpInputRef.current?.focus();
        }, 0);
        return;
      }

      if (reqRes.status === 400) {
        setErrorMsg(
          lang === 'vi'
            ? 'Thông tin chưa hợp lệ. Vui lòng kiểm tra lại họ tên và địa chỉ email.'
            : 'Invalid details. Please check your name and email address.'
        );
      } else if (reqRes.status === 403) {
        setErrorMsg(
          lang === 'vi'
            ? 'Xác thực chống tự động không hợp lệ hoặc đã hết hạn. Vui lòng gửi lại.'
            : 'Security challenge invalid or expired. Please submit again.'
        );
      } else if (reqRes.status === 429) {
        const retryHeader = Number(reqRes.headers.get('Retry-After') || 60);
        const waitSec = Number(payload.retryAfterSeconds || retryHeader || 60);
        setErrorMsg(
          lang === 'vi'
            ? `Bạn thao tác quá nhanh. Vui lòng thử lại sau ${waitSec} giây.`
            : `Too many requests. Please try again in ${waitSec}s.`
        );
      } else {
        setErrorMsg(
          lang === 'vi'
            ? 'Không thể kết nối hệ thống gửi mã xác thực. Vui lòng thử lại sau giây lát.'
            : 'Unable to reach verification mail service. Please try again shortly.'
        );
      }
    } catch (err) {
      if (err?.name !== 'AbortError') {
        setErrorMsg(
          lang === 'vi'
            ? 'Không thể kết nối hệ thống xác thực. Vui lòng thử lại sau giây lát.'
            : 'Unable to reach verification system. Please try again shortly.'
        );
      }
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
      setStatusHint('');
    }
  };

  const handleRequestVerification = async (e) => {
    e.preventDefault();
    if (submitLockRef.current || isSubmitting) return;

    const trimmedEmail = notifyEmail.trim();
    const trimmedName = notifyName.trim();

    if (!isClientEmailValid(trimmedEmail)) {
      setErrorMsg(
        lang === 'vi'
          ? 'Địa chỉ email không hợp lệ. Vui lòng nhập đúng định dạng email.'
          : 'Invalid email address. Please enter a valid email.'
      );
      return;
    }

    if (/[\x00-\x1F\x7F]/.test(trimmedName) || trimmedName.length > 120) {
      setErrorMsg(
        lang === 'vi'
          ? 'Họ và tên không hợp lệ hoặc vượt quá 120 ký tự.'
          : 'Name is invalid or exceeds 120 characters.'
      );
      return;
    }

    await executeVerificationRequest({
      email: trimmedEmail,
      name: trimmedName,
      interest: selectedInterest,
    });
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    if (submitLockRef.current || isVerifying || !verifySession) return;

    const cleanCode = otpCode.replace(/\D/g, '').slice(0, 6);
    if (cleanCode.length !== 6) {
      setErrorMsg(
        lang === 'vi'
          ? 'Vui lòng nhập đủ mã xác nhận gồm 6 chữ số.'
          : 'Please enter the full 6-digit verification code.'
      );
      return;
    }

    submitLockRef.current = true;
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsVerifying(true);
    setErrorMsg('');

    try {
      const verifyRes = await fetch('/api/notify/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          verificationId: verifySession.verificationId,
          email: verifySession.submittedEmail,
          code: cleanCode,
        }),
        signal: controller.signal,
      });

      const payload = await verifyRes.json().catch(() => ({}));

      if (verifyRes.ok && payload.status === 'confirmed') {
        setConfirmedData(payload);
        setStep('confirmed');
        setOtpCode('');
        setRemainingAttempts(null);
        return;
      }

      if (verifyRes.status === 401) {
        if (typeof payload.remainingAttempts === 'number') {
          setRemainingAttempts(payload.remainingAttempts);
          setErrorMsg(
            lang === 'vi'
              ? `Mã xác nhận không chính xác. Bạn còn ${payload.remainingAttempts} lần thử.`
              : `Incorrect verification code. ${payload.remainingAttempts} attempts remaining.`
          );
        } else {
          setErrorMsg(
            lang === 'vi'
              ? 'Phiên xác thực không hợp lệ hoặc mã xác nhận không đúng.'
              : 'Invalid verification session or incorrect code.'
          );
        }
      } else if (verifyRes.status === 403) {
        setRemainingAttempts(0);
        setErrorMsg(
          lang === 'vi'
            ? 'Phiên xác thực đã bị khóa do vượt quá số lần thử hoặc email không khớp. Vui lòng yêu cầu mã mới.'
            : 'Verification session locked due to too many attempts or email mismatch. Please request a new code.'
        );
      } else if (verifyRes.status === 410) {
        setResendCooldown(0);
        setErrorMsg(
          lang === 'vi'
            ? 'Mã xác nhận đã hết hạn hoặc đã được sử dụng (hiệu lực 10 phút). Vui lòng gửi lại mã mới.'
            : 'Verification code expired or already used (valid 10 minutes). Please request a new code.'
        );
      } else if (verifyRes.status === 429) {
        const retryHeader = Number(verifyRes.headers.get('Retry-After') || 60);
        const waitSec = Number(payload.retryAfterSeconds || retryHeader || 60);
        setErrorMsg(
          lang === 'vi'
            ? `Bạn thao tác quá nhanh. Vui lòng thử lại sau ${waitSec} giây.`
            : `Too many requests. Please try again in ${waitSec}s.`
        );
      } else if (verifyRes.status === 400) {
        setErrorMsg(
          lang === 'vi'
            ? 'Mã xác nhận phải gồm đúng 6 chữ số.'
            : 'Verification code must be exactly 6 digits.'
        );
      } else {
        setErrorMsg(
          lang === 'vi'
            ? 'Không thể xác thực mã lúc này. Vui lòng thử lại.'
            : 'Unable to verify code right now. Please try again.'
        );
      }
    } catch (err) {
      if (err?.name !== 'AbortError') {
        setErrorMsg(
          lang === 'vi'
            ? 'Không thể kết nối hệ thống xác thực. Vui lòng thử lại sau giây lát.'
            : 'Unable to reach verification system. Please try again shortly.'
        );
      }
    } finally {
      submitLockRef.current = false;
      setIsVerifying(false);
    }
  };

  const handleResendOtp = async () => {
    if (submitLockRef.current || isSubmitting || resendCooldown > 0 || !verifySession) return;
    await executeVerificationRequest({
      email: verifySession.submittedEmail,
      name: verifySession.name,
      interest: verifySession.interest,
    });
  };

  const handleBackToInput = () => {
    abortControllerRef.current?.abort();
    setStep('input');
    setVerifySession(null);
    setOtpCode('');
    setRemainingAttempts(null);
    setErrorMsg('');
    setStatusHint('');
    setTimeout(() => {
      emailInputRef.current?.focus();
    }, 0);
  };

  const handleResetConfirmed = () => {
    setStep('input');
    setConfirmedData(null);
    setVerifySession(null);
    setOtpCode('');
    setRemainingAttempts(null);
    setErrorMsg('');
    setNotifyEmail('');
    setTimeout(() => {
      emailInputRef.current?.focus();
    }, 0);
  };

  if (viewMode === 'main-event') {
    return (
      <section
        id="su-kien-chinh"
        data-testid="aporia-showcase-section"
        className="py-10 sm:py-14 lg:py-16 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 relative overflow-x-clip font-manrope"
      >
        <div className="text-center max-w-2xl mx-auto mb-8 relative z-10">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#EB0028]/20 border border-[#EB0028]/40 text-red-200 text-xs font-unbounded font-semibold tracking-widest mb-3">
            <Flame className="w-3.5 h-3.5 text-[#EB0028]" />
            <span>{lang === 'vi' ? 'SỰ KIỆN CHÍNH • MAIN EVENT' : 'MAIN EVENT • TEDx NEU 2026'}</span>
          </div>
          <h2 className="text-3xl sm:text-4xl font-black font-unbounded text-white tracking-tight">
            TEDx NEU 2026: APORIA
          </h2>
        </div>

        <div className="glass-psd-panel rounded-3xl p-6 sm:p-8 flex flex-col justify-between shadow-2xl border border-[#EB0028]/45 relative z-10">
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="px-3 py-1 rounded-full bg-[#EB0028]/25 text-red-200 border border-[#EB0028]/50 text-[11px] font-unbounded font-bold tracking-wider flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-[#EB0028]" />
                <span>{lang === 'vi' ? 'SỰ KIỆN CHÍNH • MAIN EVENT' : 'MAIN EVENT • TEDx NEU 2026'}</span>
              </span>
              <span className="text-xs font-unbounded text-[#F0DCC0] font-bold uppercase tracking-wider">
                GRACE AMIDST RIFT
              </span>
            </div>

            <div>
              <h3 className="text-2xl sm:text-3xl font-black font-unbounded text-white">
                {lang === 'vi' ? 'Sự kiện chính: TEDx NEU 2026: APORIA' : 'Main Event: TEDx NEU 2026: APORIA'}
              </h3>
              <p className="text-xs sm:text-sm text-[#F0DCC0] font-semibold mt-1">
                {lang === 'vi'
                  ? `📍 Địa điểm: ${aporiaEvent.venue}`
                  : `📍 Venue: ${aporiaEvent.venueEn}`}
              </p>
            </div>

            <div className="rounded-2xl overflow-hidden border border-white/20 bg-[#050715] shadow-xl">
              <img
                src="/assets/aporia/aporia-banner.jpg"
                alt="TEDx NEU 2026: APORIA — Grace Amidst Rift Official Banner"
                className="w-full h-52 sm:h-64 object-cover object-center block"
              />
            </div>

            <div className="p-4 sm:p-5 rounded-2xl bg-[#050715]/80 border border-white/15 space-y-2.5 text-xs sm:text-sm text-zinc-200">
              <div className="flex items-start gap-2.5 text-white font-semibold">
                <Calendar className="w-4 h-4 text-[#EB0028] shrink-0 mt-0.5" />
                <span>
                  {lang === 'vi'
                    ? `Thời gian: ${aporiaEvent.time}`
                    : `Time: ${aporiaEvent.timeEn}`}
                </span>
              </div>
              <div className="flex items-start gap-2.5 text-white font-semibold">
                <MapPin className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                <span>
                  {lang === 'vi'
                    ? `Địa điểm: ${aporiaEvent.venue}`
                    : `Venue: ${aporiaEvent.venueEn}`}
                </span>
              </div>
              <div className="flex items-start gap-2.5 text-emerald-300 font-semibold">
                <Ticket className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  {lang === 'vi'
                    ? `Giá vé: ${aporiaEvent.price} • Ngôn ngữ: ${aporiaEvent.languages}`
                    : `Admission: ${aporiaEvent.priceEn} • Languages: ${aporiaEvent.languagesEn}`}
                </span>
              </div>
              <div className="flex items-start gap-2.5 text-[#F0DCC0] font-bold">
                <Award className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>
                  {lang === 'vi'
                    ? `Quyền lợi: ${aporiaEvent.benefit}`
                    : `Benefits: ${aporiaEvent.benefitEn}`}
                </span>
              </div>
              <div className="font-unbounded font-bold text-white text-xs sm:text-sm flex items-center gap-2 pt-2 border-t border-white/10">
                <Sparkles className="w-4 h-4 text-[#EB0028] shrink-0" />
                <span>
                  {lang === 'vi'
                    ? 'Buổi diễn thuyết TEDx NEU 2026: APORIA - Grace Amidst Rift'
                    : 'TEDx NEU 2026: APORIA — Grace Amidst Rift Conference'}
                </span>
              </div>
              <p className="leading-relaxed">
                {lang === 'vi'
                  ? 'Khám phá điểm chạm giữa những giới hạn nhận thức (APORIA) và ánh sáng của sự nhân từ (Grace Amidst Rift) cùng dàn diễn giả chính thức trên sân khấu Hội trường A2.'
                  : 'Explore the intersection between cognitive boundaries (APORIA) and the light of grace (Grace Amidst Rift) alongside our official main-stage speakers at A2 Hall.'}
              </p>
              <ul className="space-y-1.5 pt-2 border-t border-white/10">
                {(lang === 'vi' ? aporiaEvent.highlights : aporiaEvent.highlightsEn).map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#EB0028] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="mt-6 pt-5 border-t border-white/15 space-y-3">
            {isGeneralOpen ? (
              <>
                <div className="p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-400/40 text-xs text-emerald-100 flex items-start gap-2.5">
                  <Globe className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                  <span>
                    {lang === 'vi' ? (
                      <>
                        <strong>
                          Đang mở đơn vé General
                          {ticketStatus?.windowText ? ` (${ticketStatus.windowText})` : ''}:
                        </strong>{' '}
                        Số lượng vé có hạn và đơn đăng ký có thể đóng sớm ngay khi hết vé.
                      </>
                    ) : (
                      <>
                        <strong>
                          General Ticket Registration Open
                          {ticketStatus?.windowText ? ` (${ticketStatus.windowText})` : ''}:
                        </strong>{' '}
                        Tickets are limited and registration closes automatically once filled.
                      </>
                    )}
                  </span>
                </div>
                <a
                  href={ticketStatus.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="aporia-notify-cta"
                  className="w-full min-h-[48px] py-3.5 px-4 rounded-xl bg-gradient-to-r from-[#EB0028] via-[#e61e38] to-[#9E1B2D] hover:brightness-110 text-white font-unbounded font-bold text-xs sm:text-sm border border-red-500/50 shadow-xl glow-red flex items-center justify-center gap-2 transition-all cursor-pointer btn-shimmer-effect"
                >
                  <Ticket className="w-4 h-4 shrink-0" />
                  <span>
                    {lang === 'vi'
                      ? 'ĐĂNG KÝ VÉ GENERAL • TEDx NEU 2026: APORIA'
                      : 'REGISTER GENERAL TICKETS • TEDx NEU 2026: APORIA'}
                  </span>
                  <ExternalLink className="w-4 h-4 shrink-0" />
                </a>
              </>
            ) : isEarlyBirdOpen ? (
              <>
                <div className="p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-400/40 text-xs text-emerald-100 flex items-start gap-2.5">
                  <Globe className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                  <span>
                    {lang === 'vi' ? (
                      <>
                        <strong>Mở đơn vé Early Bird ({aporiaEvent.earlyBird.windowVi}):</strong>{' '}
                        {aporiaEvent.earlyBird.noteVi}
                      </>
                    ) : (
                      <>
                        <strong>Early Bird Registration ({aporiaEvent.earlyBird.windowEn}):</strong>{' '}
                        {aporiaEvent.earlyBird.noteEn}
                      </>
                    )}
                  </span>
                </div>
                <a
                  href={aporiaEvent.earlyBird.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="aporia-notify-cta"
                  className="w-full min-h-[48px] py-3.5 px-4 rounded-xl bg-gradient-to-r from-[#EB0028] via-[#e61e38] to-[#9E1B2D] hover:brightness-110 text-white font-unbounded font-bold text-xs sm:text-sm border border-red-500/50 shadow-xl glow-red flex items-center justify-center gap-2 transition-all cursor-pointer btn-shimmer-effect"
                >
                  <Ticket className="w-4 h-4 shrink-0" />
                  <span>
                    {lang === 'vi'
                      ? 'ĐĂNG KÝ VÉ EARLY BIRD • TEDx NEU 2026: APORIA'
                      : 'REGISTER EARLY BIRD • TEDx NEU 2026: APORIA'}
                  </span>
                  <ExternalLink className="w-4 h-4 shrink-0" />
                </a>
              </>
            ) : (
              <>
                <div className="p-3.5 rounded-xl bg-zinc-900/80 border border-amber-500/30 text-xs text-amber-200/90 flex items-start gap-2.5">
                  <Clock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    {isGeneralClosed ? (
                      lang === 'vi' ? (
                        <>
                          <strong>Trạng thái:</strong> Đợt đăng ký vé General đã đóng. Theo dõi Fanpage TEDx NEU để cập nhật thông báo mới nhất trước giờ G.
                        </>
                      ) : (
                        <>
                          <strong>Status:</strong> General ticket registration has closed. Follow the official TEDx NEU Fanpage for event updates.
                        </>
                      )
                    ) : lang === 'vi' ? (
                      <>
                        <strong>Trạng thái:</strong> Hạng vé Early Bird hiện đã hết vé và cổng đăng ký đã đóng. Đợt mở đơn vé General sẽ được Ban Tổ chức công bố sớm trên Fanpage TEDx NEU.
                      </>
                    ) : (
                      <>
                        <strong>Status:</strong> Early Bird tickets are sold out and registration is closed. General ticket registration will be announced soon on the official TEDx NEU Fanpage.
                      </>
                    )}
                  </span>
                </div>
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  data-testid="aporia-earlybird-disabled-btn"
                  className="w-full min-h-[48px] py-3.5 px-4 rounded-xl bg-zinc-800/80 text-zinc-400 font-unbounded font-bold text-xs sm:text-sm border border-white/15 flex items-center justify-center gap-2 opacity-60 cursor-not-allowed select-none"
                >
                  <Ticket className="w-4 h-4 shrink-0" />
                  <span>
                    {isGeneralClosed
                      ? lang === 'vi'
                        ? 'ĐÃ ĐÓNG ĐƠN VÉ GENERAL • TEDx NEU 2026: APORIA'
                        : 'GENERAL REGISTRATION CLOSED • TEDx NEU 2026: APORIA'
                      : lang === 'vi'
                        ? 'ĐÃ HẾT VÉ EARLY BIRD • TEDx NEU 2026: APORIA'
                        : 'EARLY BIRD SOLD OUT • TEDx NEU 2026: APORIA'}
                  </span>
                </button>
                <a
                  href="https://www.facebook.com/tedxneu"
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="aporia-notify-cta"
                  className="w-full min-h-[44px] py-3 px-4 rounded-xl bg-white/10 hover:bg-white/20 text-white font-unbounded font-bold text-xs sm:text-sm border border-white/25 flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <span>
                    {lang === 'vi'
                      ? 'THEO DÕI MỞ VÉ GENERAL TRÊN FANPAGE TEDx NEU'
                      : 'FOLLOW GENERAL TICKETS ON TEDx NEU FANPAGE'}
                  </span>
                  <ExternalLink className="w-4 h-4 shrink-0" />
                </a>
              </>
            )}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      id="dang-ky-ve"
      className="py-10 sm:py-14 lg:py-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative overflow-x-clip font-manrope"
    >
      {/* Section Header */}
      <div className="text-center max-w-3xl mx-auto mb-8 sm:mb-10 relative z-10">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/20 text-[#F0DCC0] text-xs font-unbounded font-semibold uppercase tracking-widest mb-3">
          <Ticket className="w-3.5 h-3.5 text-[#EB0028]" />
          <span>{lang === 'vi' ? 'Cổng thông tin & Đăng ký sự kiện' : 'Event Info & Registration Portal'}</span>
        </div>
        <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black font-unbounded text-white tracking-tight">
          {lang === 'vi' ? 'Vé & đăng ký tham gia' : 'Tickets & Registration'}
        </h2>
      </div>

      {/* 2 Official Event Cards: Card 1 = Triển lãm RẠN, Card 2 = Sự kiện chính TEDx NEU 2026: APORIA */}
      <div className={`grid grid-cols-1 lg:grid-cols-2 gap-8 ${enableAporiaRegistration ? 'mb-14' : ''} relative z-10 items-stretch`}>
        {/* CARD 1: Triển lãm nghệ thuật "RẠN" */}
        <div className="glass-psd-panel rounded-3xl p-6 sm:p-8 flex flex-col justify-between shadow-2xl border border-white/20">
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="px-3 py-1 rounded-full bg-white/10 text-[#F0DCC0] border border-white/20 text-[11px] font-unbounded font-bold uppercase tracking-wider">
                {lang === 'vi' ? 'Sự kiện 01 • Triển lãm nghệ thuật' : 'Event 01 • Art Exhibition'}
              </span>
              <span className="text-xs font-unbounded text-[#F0DCC0] font-bold">
                26/11/2026
              </span>
            </div>

            <div>
              <h3 className="text-2xl sm:text-3xl font-black font-unbounded text-white">
                {lang === 'vi' ? 'Triển lãm nghệ thuật: "RẠN"' : 'Art Exhibition: “RẠN”'}
              </h3>
              <p className="text-xs sm:text-sm text-zinc-300 mt-1">
                {lang === 'vi'
                  ? 'Không gian triển lãm đa giác quan qua 3 giai đoạn nhận thức: Khải – Ngưỡng – Rạng.'
                  : 'A multisensory exhibition across 3 stages of perception: Khải – Ngưỡng – Rạng.'}
              </p>
            </div>

            {/* Official Schedule & Venue from PSD */}
            <div className="p-4 rounded-2xl bg-[#050715]/80 border border-white/15 space-y-2.5 text-xs sm:text-sm">
              <div className="flex items-start gap-2.5 text-white font-semibold">
                <Calendar className="w-4 h-4 text-[#EB0028] shrink-0 mt-0.5" />
                <span>
                  {lang === 'vi'
                    ? 'Thời gian: 17h30 - 20h45, 26/11/2026'
                    : 'Time: 17:30 – 20:45, Nov 26, 2026'}
                </span>
              </div>
              <div className="flex items-start gap-2.5 text-white font-semibold">
                <MapPin className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                <span>
                  {lang === 'vi'
                    ? 'Địa điểm: Sảnh phía ngoài phòng Hội thảo B101-102, Hầm B1, NEU'
                    : 'Venue: Foyer outside Seminar Rooms B101–102, Basement B1, NEU'}
                </span>
              </div>
              <div className="flex items-start gap-2.5 text-[#F0DCC0] font-bold">
                <Award className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>{lang === 'vi' ? 'Quyền lợi: 3 điểm Đoàn' : 'Benefit: 3 Youth Union points'}</span>
              </div>
            </div>

            <ul className="text-xs sm:text-sm text-zinc-200 space-y-2 pt-1">
              {(lang === 'vi'
                ? EXHIBITION_DATA.events[0].highlights
                : [
                    'Experience all 3 stages of awareness: Khải (Tinh Khảm), Ngưỡng (Giao Ranh & Rạn Sinh), Rạng (Chiếu Tự & Nhãn Rạng)',
                    'Interact directly with Anaglyph color prisms and Chiếu Tự projection installations',
                    'Earn 3 Youth Union points for participating students',
                  ]
              ).map((item, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#EB0028] shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Closed Registration State */}
          <div className="mt-6 pt-5 border-t border-white/15">
            <div className="p-3.5 rounded-xl bg-zinc-900/80 border border-amber-400/35 text-xs text-zinc-200 flex items-start gap-2.5">
              <Clock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>
                {lang === 'vi' ? (
                  <>
                    <strong>Trạng thái:</strong> Cổng đăng ký tham gia Triển lãm &ldquo;RẠN&rdquo; hiện đã đóng.
                  </>
                ) : (
                  <>
                    <strong>Status:</strong> Registration for the &ldquo;RẠN&rdquo; Exhibition is now closed.
                  </>
                )}
              </span>
            </div>
          </div>
        </div>

        {/* CARD 2: Sự kiện chính TEDx NEU 2026: APORIA */}
        <div
          id="su-kien-chinh"
          data-testid="aporia-showcase-section"
          className="glass-psd-panel rounded-3xl p-6 sm:p-8 flex flex-col justify-between shadow-2xl border border-[#EB0028]/45 scroll-mt-28"
        >
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="px-3 py-1 rounded-full bg-[#EB0028]/25 text-red-200 border border-[#EB0028]/50 text-[11px] font-unbounded font-bold tracking-wider flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-[#EB0028]" />
                <span>{lang === 'vi' ? 'SỰ KIỆN CHÍNH • MAIN EVENT' : 'MAIN EVENT • TEDx NEU 2026'}</span>
              </span>
              <span className="text-xs font-unbounded text-[#F0DCC0] font-bold">
                {aporiaEvent.date}
              </span>
            </div>

            <div>
              <h3 className="text-2xl sm:text-3xl font-black font-unbounded text-white">
                {lang === 'vi' ? 'Sự kiện chính: TEDx NEU 2026: APORIA' : 'Main Event: TEDx NEU 2026: APORIA'}
              </h3>
              <p className="text-xs sm:text-sm text-[#F0DCC0] font-semibold mt-1">
                {lang === 'vi'
                  ? `📍 Địa điểm: ${aporiaEvent.venue}`
                  : `📍 Venue: ${aporiaEvent.venueEn}`}
              </p>
            </div>

            {/* Official TEDx NEU 2026: APORIA Key Visual Banner */}
            <div className="rounded-2xl overflow-hidden border border-white/20 bg-[#050715] shadow-xl">
              <img
                src="/assets/aporia/aporia-banner.jpg"
                alt="TEDx NEU 2026: APORIA — Grace Amidst Rift Official Banner"
                className="w-full h-44 sm:h-48 object-cover object-center block"
              />
            </div>

            <div className="p-4 rounded-2xl bg-[#050715]/80 border border-white/15 space-y-2.5 text-xs sm:text-sm text-zinc-200">
              <div className="flex items-start gap-2.5 text-white font-semibold">
                <Calendar className="w-4 h-4 text-[#EB0028] shrink-0 mt-0.5" />
                <span>
                  {lang === 'vi'
                    ? `Thời gian: ${aporiaEvent.time}`
                    : `Time: ${aporiaEvent.timeEn}`}
                </span>
              </div>
              <div className="flex items-start gap-2.5 text-white font-semibold">
                <MapPin className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                <span>
                  {lang === 'vi'
                    ? `Địa điểm: ${aporiaEvent.venue}`
                    : `Venue: ${aporiaEvent.venueEn}`}
                </span>
              </div>
              <div className="flex items-start gap-2.5 text-emerald-300 font-semibold">
                <Ticket className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  {lang === 'vi'
                    ? `Giá vé: ${aporiaEvent.price} • Ngôn ngữ: ${aporiaEvent.languages}`
                    : `Admission: ${aporiaEvent.priceEn} • Languages: ${aporiaEvent.languagesEn}`}
                </span>
              </div>
              <div className="flex items-start gap-2.5 text-[#F0DCC0] font-bold">
                <Award className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>
                  {lang === 'vi'
                    ? `Quyền lợi: ${aporiaEvent.benefit}`
                    : `Benefits: ${aporiaEvent.benefitEn}`}
                </span>
              </div>
              <div className="font-unbounded font-bold text-white text-xs flex items-center gap-2 pt-2 border-t border-white/10">
                <Sparkles className="w-4 h-4 text-[#EB0028] shrink-0" />
                <span>
                  {lang === 'vi'
                    ? 'Buổi diễn thuyết TEDx NEU 2026: APORIA - Grace Amidst Rift'
                    : 'TEDx NEU 2026: APORIA — Grace Amidst Rift Conference'}
                </span>
              </div>
              <p className="leading-relaxed">
                {lang === 'vi'
                  ? 'Khám phá điểm chạm giữa những giới hạn nhận thức (APORIA) và ánh sáng của sự nhân từ (Grace Amidst Rift) cùng dàn diễn giả chính thức trên sân khấu Hội trường A2.'
                  : 'Explore the intersection between cognitive boundaries (APORIA) and the light of grace (Grace Amidst Rift) alongside our official main-stage speakers at A2 Hall.'}
              </p>
              <ul className="space-y-1.5 pt-1">
                {(lang === 'vi' ? aporiaEvent.highlights : aporiaEvent.highlightsEn).map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#EB0028] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="mt-6 pt-5 border-t border-white/15 space-y-3">
            {!enableAporiaRegistration ? (
              isGeneralOpen ? (
                <>
                  <div className="p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-400/40 text-xs text-emerald-100 flex items-start gap-2.5">
                    <Globe className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                    <span>
                      {lang === 'vi' ? (
                        <>
                          <strong>
                            Đang mở đơn vé General
                            {ticketStatus?.windowText ? ` (${ticketStatus.windowText})` : ''}:
                          </strong>{' '}
                          Số lượng vé có hạn và đơn đăng ký có thể đóng sớm ngay khi hết vé.
                        </>
                      ) : (
                        <>
                          <strong>
                            General Ticket Registration Open
                            {ticketStatus?.windowText ? ` (${ticketStatus.windowText})` : ''}:
                          </strong>{' '}
                          Tickets are limited and registration closes automatically once filled.
                        </>
                      )}
                    </span>
                  </div>

                  <a
                    href={ticketStatus.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="aporia-notify-cta"
                    className="w-full min-h-[48px] py-3.5 px-4 rounded-xl bg-gradient-to-r from-[#EB0028] via-[#e61e38] to-[#9E1B2D] hover:brightness-110 text-white font-unbounded font-bold text-xs sm:text-sm border border-red-500/50 shadow-xl glow-red flex items-center justify-center gap-2 transition-all cursor-pointer btn-shimmer-effect"
                  >
                    <Ticket className="w-4 h-4 shrink-0" />
                    <span>
                      {lang === 'vi'
                        ? 'ĐĂNG KÝ VÉ GENERAL • TEDx NEU 2026: APORIA'
                        : 'REGISTER GENERAL TICKETS • TEDx NEU 2026: APORIA'}
                    </span>
                    <ExternalLink className="w-4 h-4 shrink-0" />
                  </a>
                </>
              ) : isEarlyBirdOpen ? (
                <>
                  <div className="p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-400/40 text-xs text-emerald-100 flex items-start gap-2.5">
                    <Globe className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                    <span>
                      {lang === 'vi' ? (
                        <>
                          <strong>Đang mở đơn vé Early Bird ({aporiaEvent.earlyBird.windowVi}):</strong>{' '}
                          {aporiaEvent.earlyBird.noteVi}
                        </>
                      ) : (
                        <>
                          <strong>Early Bird Open ({aporiaEvent.earlyBird.windowEn}):</strong>{' '}
                          {aporiaEvent.earlyBird.noteEn}
                        </>
                      )}
                    </span>
                  </div>

                  <a
                    href={aporiaEvent.earlyBird.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="aporia-notify-cta"
                    className="w-full min-h-[48px] py-3.5 px-4 rounded-xl bg-gradient-to-r from-[#EB0028] via-[#e61e38] to-[#9E1B2D] hover:brightness-110 text-white font-unbounded font-bold text-xs sm:text-sm border border-red-500/50 shadow-xl glow-red flex items-center justify-center gap-2 transition-all cursor-pointer btn-shimmer-effect"
                  >
                    <Ticket className="w-4 h-4 shrink-0" />
                    <span>
                      {lang === 'vi'
                        ? 'ĐĂNG KÝ VÉ EARLY BIRD • TEDx NEU 2026: APORIA'
                        : 'REGISTER EARLY BIRD • TEDx NEU 2026: APORIA'}
                    </span>
                    <ExternalLink className="w-4 h-4 shrink-0" />
                  </a>
                </>
              ) : (
                <>
                  <div className="p-3.5 rounded-xl bg-zinc-900/80 border border-amber-500/30 text-xs text-amber-200/90 flex items-start gap-2.5">
                    <Clock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <span>
                      {isGeneralClosed ? (
                        lang === 'vi' ? (
                          <>
                            <strong>Trạng thái:</strong> Đợt đăng ký vé General đã đóng. Theo dõi Fanpage TEDx NEU để cập nhật thông báo mới nhất trước giờ G.
                          </>
                        ) : (
                          <>
                            <strong>Status:</strong> General ticket registration has closed. Follow the official TEDx NEU Fanpage for event updates.
                          </>
                        )
                      ) : lang === 'vi' ? (
                        <>
                          <strong>Trạng thái:</strong> Hạng vé Early Bird hiện đã hết vé và cổng đăng ký đã đóng. Đợt mở đơn vé General sẽ được Ban Tổ chức công bố sớm trên Fanpage TEDx NEU.
                        </>
                      ) : (
                        <>
                          <strong>Status:</strong> Early Bird tickets are sold out and registration is closed. General ticket registration will be announced soon on the official TEDx NEU Fanpage.
                        </>
                      )}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled
                    aria-disabled="true"
                    data-testid="aporia-earlybird-disabled-btn"
                    className="w-full min-h-[48px] py-3.5 px-4 rounded-xl bg-zinc-800/80 text-zinc-400 font-unbounded font-bold text-xs sm:text-sm border border-white/15 flex items-center justify-center gap-2 opacity-60 cursor-not-allowed select-none"
                  >
                    <Ticket className="w-4 h-4 shrink-0" />
                    <span>
                      {isGeneralClosed
                        ? lang === 'vi'
                          ? 'ĐÃ ĐÓNG ĐƠN VÉ GENERAL • TEDx NEU 2026: APORIA'
                          : 'GENERAL REGISTRATION CLOSED • TEDx NEU 2026: APORIA'
                        : lang === 'vi'
                          ? 'ĐÃ HẾT VÉ EARLY BIRD • TEDx NEU 2026: APORIA'
                          : 'EARLY BIRD SOLD OUT • TEDx NEU 2026: APORIA'}
                    </span>
                  </button>

                  <a
                    href="https://www.facebook.com/tedxneu"
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="aporia-notify-cta"
                    className="w-full min-h-[44px] py-3 px-4 rounded-xl bg-white/10 hover:bg-white/20 text-white font-unbounded font-bold text-xs sm:text-sm border border-white/25 flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    <span>
                      {lang === 'vi'
                        ? 'THEO DÕI MỞ VÉ GENERAL TRÊN FANPAGE TEDx NEU'
                        : 'FOLLOW GENERAL TICKETS ON TEDx NEU FANPAGE'}
                    </span>
                    <ExternalLink className="w-4 h-4 shrink-0" />
                  </a>
                </>
              )
            ) : (
              <button
                type="button"
                data-testid="aporia-notify-cta"
                onClick={handleActivateAporiaFlow}
                className="w-full min-h-[44px] py-3 px-4 rounded-xl bg-gradient-to-r from-[#EB0028] to-[#9E1B2D] hover:brightness-110 text-white font-unbounded font-bold text-xs sm:text-sm transition-all flex items-center justify-center gap-2 shadow-xl glow-red cursor-pointer"
              >
                <BellRing className="w-4 h-4 shrink-0" />
                <span>
                  {lang === 'vi'
                    ? 'Đăng ký nhận thông báo mở cổng TEDx NEU 2026: APORIA'
                    : 'Notify me when TEDx NEU 2026: APORIA opens'}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Official Notification Subscription Panel */}
      {enableAporiaRegistration && IS_STATIC_ARCHIVE && (
        <div
          id="aporia-notify-panel"
          ref={panelRef}
          className="max-w-3xl mx-auto glass-psd-panel rounded-3xl p-6 sm:p-10 shadow-2xl relative z-10 border border-[#EB0028]/40 text-center space-y-4"
        >
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#EB0028]/20 border border-[#EB0028]/45 text-[#F0DCC0] text-[11px] font-unbounded font-bold tracking-wider uppercase">
            <Sparkles className="w-3.5 h-3.5 text-[#EB0028]" />
            <span>{lang === 'vi' ? 'LƯU NIỆM SỰ KIỆN • TEDx NEU 2026' : 'EVENT ARCHIVE • TEDx NEU 2026'}</span>
          </div>
          <h4 className="text-xl sm:text-2xl font-bold font-unbounded text-white">
            {lang === 'vi'
              ? 'TEDx NEU 2026: APORIA đã khép lại thành công tốt đẹp'
              : 'TEDx NEU 2026: APORIA Has Successfully Concluded'}
          </h4>
          <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed max-w-xl mx-auto">
            {lang === 'vi'
              ? 'Cổng đăng ký vé và thông báo sự kiện đã hoàn thành sứ mệnh. Hãy tiếp tục theo dõi những hình ảnh, video diễn thuyết và hoạt động tiếp theo của TEDx NEU trên Fanpage và kênh YouTube chính thức!'
              : 'Ticket registration and alert sign-ups have concluded. Follow post-event photos, official talks, and upcoming seasons on the TEDx NEU Fanpage and YouTube channel!'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <a
              href="https://www.facebook.com/tedxneu"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-[#EB0028] to-[#9E1B2D] hover:brightness-110 text-white text-xs sm:text-sm font-unbounded font-bold transition shadow-lg"
            >
              <span>{lang === 'vi' ? 'Fanpage TEDx NEU' : 'TEDx NEU Fanpage'}</span>
              <ExternalLink className="w-4 h-4" />
            </a>
            <a
              href="https://www.youtube.com/@TEDxNEUsince2022"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/25 text-white text-xs sm:text-sm font-unbounded font-bold transition"
            >
              <span>{lang === 'vi' ? 'YouTube TEDx NEU' : 'TEDx NEU YouTube'}</span>
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>
        </div>
      )}

      {enableAporiaRegistration && !IS_STATIC_ARCHIVE && (
        <div
          id="aporia-notify-panel"
          ref={panelRef}
          className={`max-w-3xl mx-auto glass-psd-panel rounded-3xl p-6 sm:p-10 shadow-2xl relative z-10 border transition-colors ${
            isAporiaHighlighted
              ? 'border-[#EB0028]/70 shadow-[0_0_40px_rgba(235,0,40,0.22)]'
              : 'border-white/20'
          }`}
        >
          <>
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                <img
                  src="/assets/aporia/aporia-avatar.jpg"
                  alt="TEDx NEU 2026: APORIA Official Emblem"
                  className="w-14 h-14 rounded-2xl object-cover border border-white/25 shrink-0"
                />
                <div>
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-unbounded font-semibold uppercase tracking-wider text-[#F0DCC0] mb-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#EB0028]" />
                    <span>
                      {step === 'verify'
                        ? lang === 'vi'
                          ? 'Bước 2 trên 2 • Xác thực sở hữu email'
                          : 'Step 2 of 2 • Verify email ownership'
                        : step === 'confirmed'
                          ? lang === 'vi'
                            ? 'Hoàn tất xác thực email'
                            : 'Email verification complete'
                          : lang === 'vi'
                            ? 'Bước 1 trên 2 • Nhập thông tin nhận thông báo'
                            : 'Step 1 of 2 • Enter notification details'}
                    </span>
                  </div>
                  <h4 className="text-xl sm:text-2xl font-bold font-unbounded text-white">
                    {lang === 'vi'
                      ? 'Đăng ký nhận thông báo mở cổng chính thức'
                      : 'Subscribe for official registration alerts'}
                  </h4>
                  <p className="text-xs sm:text-sm text-zinc-300 mt-1">
                    {lang === 'vi'
                      ? 'Để lại email để nhận đường dẫn đăng ký chính thức cho Triển lãm RẠN và Sự kiện chính TEDx NEU 2026: APORIA ngay khi Ban Tổ Chức cập nhật.'
                      : 'Leave your email to receive official registration links for the RẠN Exhibition and TEDx NEU 2026: APORIA as soon as they open.'}
                  </p>
                </div>
              </div>
            </div>

            {step === 'input' && (
              <form onSubmit={handleRequestVerification} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="notify-name" className="block text-xs font-semibold text-zinc-200 mb-1.5">
                      {lang === 'vi' ? 'Họ và tên của bạn:' : 'Your full name:'}
                    </label>
                    <input
                      id="notify-name"
                      type="text"
                      maxLength={120}
                      value={notifyName}
                      onChange={(e) => setNotifyName(e.target.value)}
                      placeholder={lang === 'vi' ? 'Ví dụ: Nguyễn Hoàng Phương Thảo' : 'e.g. Alex Nguyen'}
                      className="w-full min-h-[44px] bg-[#050715] border border-white/20 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-white focus:outline-none focus:border-[#EB0028]"
                    />
                  </div>

                  <div>
                    <label htmlFor="notify-email" className="block text-xs font-semibold text-zinc-200 mb-1.5">
                      {lang === 'vi' ? 'Địa chỉ email nhận thông báo' : 'Notification email address'}{' '}
                      <span className="text-[#EB0028]">*</span>:
                    </label>
                    <input
                      id="notify-email"
                      ref={emailInputRef}
                      type="email"
                      required
                      maxLength={254}
                      value={notifyEmail}
                      onChange={(e) => setNotifyEmail(e.target.value)}
                      placeholder="email@neu.edu.vn"
                      className="w-full min-h-[44px] bg-[#050715] border border-white/20 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-white focus:outline-none focus:border-[#EB0028]"
                    />
                  </div>
                </div>

                {/* Honeypot field placed AFTER Name & Email inputs in DOM order */}
                <div
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    left: '-9999px',
                    width: '1px',
                    height: '1px',
                    overflow: 'hidden',
                    opacity: 0,
                    pointerEvents: 'none',
                  }}
                >
                  <label htmlFor="notify-website">Website</label>
                  <input
                    id="notify-website"
                    type="text"
                    name="website"
                    value={honeypot}
                    onChange={(e) => setHoneypot(e.target.value)}
                    tabIndex={-1}
                    autoComplete="off"
                    aria-hidden="true"
                  />
                </div>

                {/* Event Interest Selection */}
                <div>
                  <label className="block text-xs font-semibold text-zinc-200 mb-1.5">
                    {lang === 'vi' ? 'Sự kiện bạn quan tâm:' : 'Events of interest:'}
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {INTEREST_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSelectedInterest(opt.id)}
                        className={`min-h-[44px] py-2 px-3 rounded-xl border text-xs font-manrope font-semibold transition-all cursor-pointer ${
                          selectedInterest === opt.id
                            ? 'bg-[#EB0028]/25 border-[#EB0028] text-white'
                            : 'bg-[#050715]/80 border-white/15 text-zinc-300 hover:border-white/35'
                        }`}
                      >
                        {opt.label[lang]}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full min-h-[44px] py-3 px-4 rounded-xl bg-gradient-to-r from-[#EB0028] to-[#9E1B2D] text-white font-unbounded font-bold text-xs sm:text-sm shadow-xl hover:brightness-110 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                      <span>{statusHint || (lang === 'vi' ? 'Đang xử lý...' : 'Processing...')}</span>
                    </>
                  ) : (
                    <span>
                      {lang === 'vi'
                        ? 'Đăng ký nhận thông báo chính thức'
                        : 'Subscribe for official notifications'}
                    </span>
                  )}
                </button>
              </form>
            )}

            {step === 'verify' && verifySession && (
              <form onSubmit={handleVerifyOtp} data-testid="otp-verification-form" className="space-y-4">
                <div className="p-4 rounded-2xl bg-[#050715]/85 border border-[#EB0028]/35 text-xs sm:text-sm text-zinc-200 flex items-start gap-3">
                  <MailCheck className="w-5 h-5 text-[#EB0028] shrink-0 mt-0.5" />
                  <div className="space-y-1 min-w-0">
                    <p className="text-white font-semibold">
                      {lang === 'vi' ? 'Mã xác nhận 6 chữ số đã được gửi tới ' : 'A 6-digit verification code has been sent to '}
                      <strong className="text-[#F0DCC0] break-all">{verifySession.maskedEmail}</strong>.
                    </p>
                    <p className="text-xs text-zinc-300">
                      {lang === 'vi' ? (
                        <>
                          Mã có hiệu lực trong <strong>10 phút</strong>. Vui lòng nhập đúng mã để hoàn tất đăng ký nhận thông báo.
                        </>
                      ) : (
                        <>
                          The code is valid for <strong>10 minutes</strong>. Enter it below to complete your subscription.
                        </>
                      )}
                    </p>
                  </div>
                </div>

                <div>
                  <label htmlFor="notify-otp" className="block text-xs font-semibold text-zinc-200 mb-1.5">
                    {lang === 'vi' ? 'Mã xác nhận 6 chữ số' : '6-digit verification code'}{' '}
                    <span className="text-[#EB0028]">*</span>:
                  </label>
                  <input
                    id="notify-otp"
                    ref={otpInputRef}
                    data-testid="otp-input"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    pattern="\d{6}"
                    required
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="w-full min-h-[44px] bg-[#050715] border border-white/25 rounded-xl px-4 py-2.5 text-base sm:text-lg font-unbounded tracking-[0.35em] text-center text-white focus:outline-none focus:border-[#EB0028]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isVerifying || otpCode.length !== 6}
                  className="w-full min-h-[44px] py-3 px-4 rounded-xl bg-gradient-to-r from-[#EB0028] to-[#9E1B2D] text-white font-unbounded font-bold text-xs sm:text-sm shadow-xl hover:brightness-110 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {isVerifying ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                      <span>{lang === 'vi' ? 'Đang xác thực mã OTP...' : 'Verifying OTP code...'}</span>
                    </>
                  ) : (
                    <span>{lang === 'vi' ? 'Xác nhận mã OTP' : 'Confirm OTP code'}</span>
                  )}
                </button>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    onClick={handleResendOtp}
                    disabled={isSubmitting || resendCooldown > 0}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-white/10 border border-white/20 text-xs font-semibold text-zinc-100 hover:bg-white/15 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-2"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isSubmitting ? 'animate-spin' : ''}`} />
                    <span>
                      {resendCooldown > 0
                        ? lang === 'vi'
                          ? `Gửi lại mã xác nhận (${resendCooldown} giây)`
                          : `Resend code (${resendCooldown}s)`
                        : lang === 'vi'
                          ? 'Gửi lại mã xác nhận'
                          : 'Resend code'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleBackToInput}
                    disabled={isVerifying}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-transparent border border-white/20 text-xs font-semibold text-zinc-300 hover:text-white hover:border-white/40 transition-all cursor-pointer"
                  >
                    {lang === 'vi' ? 'Thay đổi email' : 'Change email'}
                  </button>
                </div>
              </form>
            )}

            {errorMsg && (
              <div
                role="alert"
                data-testid="registration-error"
                className="mt-4 p-3.5 rounded-2xl bg-[#EB0028]/15 border border-[#EB0028]/50 text-red-100 text-xs sm:text-sm flex items-start gap-2.5"
              >
                <AlertCircle className="w-4 h-4 text-[#EB0028] shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p>{errorMsg}</p>
                  {typeof remainingAttempts === 'number' && remainingAttempts > 0 && (
                    <p className="text-xs text-red-200/90">
                      {lang === 'vi'
                        ? `Số lần thử còn lại cho phiên này: ${remainingAttempts}`
                        : `Attempts remaining for this session: ${remainingAttempts}`}
                    </p>
                  )}
                </div>
              </div>
            )}

            {step === 'confirmed' && confirmedData?.status === 'confirmed' && (
              <div
                data-testid="registration-confirmed"
                className="mt-2 p-5 rounded-2xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-100 text-xs sm:text-sm space-y-3"
              >
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                  <div className="space-y-1 min-w-0">
                    <p className="font-unbounded font-bold text-white text-sm sm:text-base">
                      {lang === 'vi'
                        ? 'Xác thực email & đăng ký thành công!'
                        : 'Email verified & subscription confirmed!'}
                    </p>
                    <p className="text-xs sm:text-sm text-emerald-100">
                      {lang === 'vi' ? 'Ban Tổ Chức TEDx NEU đã xác nhận email ' : 'The TEDx NEU team has confirmed '}
                      <strong className="text-white break-all">{confirmedData.email}</strong>
                      {lang === 'vi'
                        ? ' và sẽ gửi thông báo chính thức ngay khi mở cổng đăng ký.'
                        : ' and will send official alerts as soon as registration opens.'}
                    </p>
                    <div className="pt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-emerald-200/90">
                      <span>
                        {lang === 'vi' ? 'Mã xác nhận đăng ký: ' : 'Confirmation ID: '}
                        <strong className="text-white">{confirmedData.registrationId}</strong>
                      </span>
                      <span>
                        {lang === 'vi' ? 'Quan tâm: ' : 'Interest: '}
                        <strong className="text-white">{getInterestLabel(confirmedData.interest, lang)}</strong>
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleResetConfirmed}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-white/10 border border-white/25 text-xs font-semibold text-white hover:bg-white/20 transition-all cursor-pointer"
                >
                  {lang === 'vi' ? 'Đăng ký email khác' : 'Register another email'}
                </button>
              </div>
            )}
          </>
        </div>
      )}
    </section>
  );
}
