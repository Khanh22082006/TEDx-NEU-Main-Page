import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Download,
  ExternalLink,
  Maximize2,
  Minimize2,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import LuckyDrawLotteryCage from './LuckyDrawLotteryCage';
import LuckyDrawReel from './LuckyDrawReel';
import FireworksOverlay from './FireworksOverlay';
import LuckyDrawBackgroundLayer, { TEDX_BG_PRESETS } from './LuckyDrawBackgroundLayer';
import { tedxLuckyDrawAudio } from './luckyDrawAudio';
import { renderTedxSafe } from '../../utils/formatTedx';

const STORAGE_KEY = 'tedx_lucky_draw_standalone_v4';
const QUIZORRA_QR_ROOM_URL = 'https://quizorra.ddns.net/admin/lucky-draw';

const DEFAULT_PRIZES = [
  { id: 'prize-1', name: 'Giải Nhất', quantity: 1 },
  { id: 'prize-2', name: 'Giải Nhì', quantity: 2 },
  { id: 'prize-3', name: 'Giải Ba', quantity: 2 },
];

const SAMPLE_NAMES = [
  'Nguyễn Minh Anh', 'Trần Hoàng Nam', 'Lê Thị Khánh Linh', 'Phạm Đức Mạnh', 'Vũ Ngọc Hà',
  'Đỗ Quang Huy', 'Bùi Công Minh', 'Hoàng Thảo Vy', 'Đinh Thị Minh Huyền', 'Ngô Trường Dương',
  'Nguyễn Việt Hoàng', 'Lê Minh Đại', 'Tăng Hoàng Nam', 'Nguyễn Thị Chi', 'Nguyễn Mai Anh',
  'Nguyễn Hải Đăng', 'Nguyễn Đình Khiêm', 'Nguyễn Thị Hồng Hà', 'Đặng Đỗ Thành Long', 'Phan Gia Bảo',
  'Trịnh Phương Thảo', 'Võ Quốc Khánh', 'Lương Thanh Tùng', 'Đào Ngọc Trâm', 'Chu Minh Quân',
  'Nguyễn Thu Trang', 'Trần Bảo Ngọc', 'Lê Anh Tuấn', 'Phạm Nhật Minh', 'Hồ Khánh Vân',
];

function maskStudentId(raw) {
  const s = String(raw || '').trim();
  if (s.length <= 4) return s;
  if (s.length <= 6) return `${s.slice(0, 2)}${'*'.repeat(s.length - 3)}${s.slice(-1)}`;
  return `${s.slice(0, 2)}****${s.slice(-2)}`;
}

function getRequiredDigits(totalCodesNeeded, currentDigits) {
  let d = Math.max(3, Math.min(6, Number(currentDigits) || 3));
  while (d < 6 && totalCodesNeeded >= 10 ** d) {
    d += 1;
  }
  return d;
}

function formatCode(num, digits) {
  return String(num).padStart(digits, '0');
}

function allocateCodesForEntries(entries, codeDigits, codesPerPerson) {
  const needed = entries.length * codesPerPerson;
  const finalDigits = getRequiredDigits(needed, codeDigits);
  const maxPool = 10 ** finalDigits;
  const used = new Set();

  // Keep existing valid codes zero-padded to finalDigits first
  const updated = entries.map((e) => {
    const kept = [];
    for (const c of e.codes || []) {
      const padded = String(c).padStart(finalDigits, '0').slice(-finalDigits);
      if (!used.has(padded) && kept.length < codesPerPerson) {
        used.add(padded);
        kept.push(padded);
      }
    }
    return { ...e, codes: kept };
  });

  // Assign missing codes randomly without collision
  for (const e of updated) {
    while (e.codes.length < codesPerPerson && used.size < maxPool) {
      let candidate = formatCode(Math.floor(Math.random() * maxPool), finalDigits);
      let guard = 0;
      while (used.has(candidate) && guard < 25) {
        candidate = formatCode(Math.floor(Math.random() * maxPool), finalDigits);
        guard += 1;
      }
      if (used.has(candidate)) {
        for (let k = 0; k < maxPool; k++) {
          const seq = formatCode(k, finalDigits);
          if (!used.has(seq)) {
            candidate = seq;
            break;
          }
        }
      }
      if (!used.has(candidate)) {
        used.add(candidate);
        e.codes.push(candidate);
      } else {
        break;
      }
    }
  }

  return { entries: updated, codeDigits: finalDigits };
}

function looksLikeStudentId(token) {
  const s = String(token || '').trim();
  if (!s) return false;
  if (/^\d{5,14}$/.test(s)) return true;
  if (/^[A-Za-z]{1,4}\d{4,10}$/.test(s)) return true;
  const digits = (s.match(/\d/g) || []).length;
  return digits >= 4 && !/\s/.test(s);
}

function parseRowsSmart(rawRows) {
  const out = [];
  for (const row of rawRows) {
    const cells = row.map((c) => String(c ?? '').trim()).filter(Boolean);
    if (cells.length === 0) continue;
    const firstLower = cells[0].toLowerCase();
    if (
      firstLower === 'stt' ||
      firstLower === 'msv' ||
      firstLower === 'studentid' ||
      firstLower.includes('mã sinh viên') ||
      firstLower.includes('họ tên') ||
      firstLower.includes('họ và tên')
    ) {
      continue;
    }
    // Strip leading STT column if 3+ columns and col 0 is small integer
    let cols = cells;
    if (cols.length >= 3 && /^\d{1,4}$/.test(cols[0])) {
      cols = cols.slice(1);
    }
    if (cols.length === 1) {
      out.push({ studentId: cols[0], fullName: cols[0] });
      continue;
    }
    const a = cols[0];
    const b = cols[1];
    if (looksLikeStudentId(a) && !looksLikeStudentId(b)) {
      out.push({ studentId: a, fullName: b });
    } else if (!looksLikeStudentId(a) && looksLikeStudentId(b)) {
      out.push({ studentId: b, fullName: a });
    } else {
      out.push({ studentId: a, fullName: b });
    }
  }
  return out;
}

function parsePlainTextImport(text) {
  const lines = String(text || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const rows = lines.map((line) => {
    if (line.includes('\t')) return line.split('\t');
    if (line.includes(',')) return line.split(',');
    if (line.includes(';')) return line.split(';');
    if (line.includes(' - ')) return line.split(' - ');
    return [line];
  });
  return parseRowsSmart(rows);
}

function createDefaultState() {
  return {
    entries: [],
    winners: [],
    cancelledWinners: [],
    prizes: DEFAULT_PRIZES.map((p) => ({ ...p })),
    prizeOrderMode: 'reverse', // Default reverse: Giải Ba -> Giải Nhì -> Giải Nhất
    activePrizeId: 'prize-3',
    codeDigits: 3,
    codesPerPerson: 1,
    spinDurationSec: 10,
    reelStyle: 'cage', // 'cage' | 'drum'
    maskStudentId: true,
    bgmMood: 'off', // 'gala' | 'lounge' | 'off'
    masterVolume: 0.55,
    soundOn: true,
    background: { type: 'preset', presetId: 'tedx-crimson', overlayOpacity: 10 },
    awardBackdrop: false,
    awardCaption: 'HÂN HẠNH TÀI TRỢ',
    awardSubCaption: 'TEDx NEU 2026: APORIA — Grace Amidst Rift',
  };
}

function loadSavedState() {
  if (typeof window === 'undefined') return createDefaultState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState();
    const parsed = JSON.parse(raw);
    return { ...createDefaultState(), ...parsed };
  } catch {
    return createDefaultState();
  }
}

export default function LuckyDrawStandalonePage({ onGoHome }) {
  const [config, setConfig] = useState(loadSavedState);
  const [spinState, setSpinState] = useState({
    phase: 'idle',
    spinId: 0,
    spinStartedAt: 0,
    spinEndsAt: 0,
    spinDurationMs: 10000,
    currentSpinTargetCode: '',
    currentSpinIsTest: false,
    currentSpinPrizeName: '',
    currentWinner: null,
    lastTestSpinResult: null,
  });
  const [fireworksKey, setFireworksKey] = useState(0);
  const [isFullscreenStage, setIsFullscreenStage] = useState(false);
  const [newStudentId, setNewStudentId] = useState('');
  const [newFullName, setNewFullName] = useState('');
  const [pasteText, setPasteText] = useState('');
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [showPrizeEditor, setShowPrizeEditor] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [toast, setToast] = useState('');
  const stageWrapRef = useRef(null);
  const fileInputRef = useRef(null);
  const spinTimerRef = useRef(null);

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 3200);
  }, []);

  // Persist to localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch {}
  }, [config]);

  // Sync audio volume & BGM mood
  useEffect(() => {
    tedxLuckyDrawAudio.setMasterVolume(config.soundOn ? config.masterVolume : 0);
  }, [config.masterVolume, config.soundOn]);

  useEffect(() => {
    if (!config.soundOn || config.bgmMood === 'off') {
      tedxLuckyDrawAudio.setBgmMood('off');
    } else {
      tedxLuckyDrawAudio.setBgmMood(config.bgmMood);
    }
    return () => {
      tedxLuckyDrawAudio.setBgmMood('off');
    };
  }, [config.bgmMood, config.soundOn]);

  // Cleanup timer on unmount
  useEffect(() => {
    return () => {
      if (spinTimerRef.current) clearTimeout(spinTimerRef.current);
      tedxLuckyDrawAudio.setSpinning(false);
    };
  }, []);

  // Ordered prizes according to forward / reverse
  const orderedPrizes = useMemo(() => {
    const list = config.prizes || [];
    return config.prizeOrderMode === 'reverse' ? [...list].reverse() : list;
  }, [config.prizes, config.prizeOrderMode]);

  const prizeProgress = useMemo(() => {
    const counts = new Map();
    for (const w of config.winners) {
      counts.set(w.prizeId, (counts.get(w.prizeId) || 0) + 1);
    }
    return orderedPrizes.map((p) => ({
      ...p,
      drawnCount: counts.get(p.id) || 0,
    }));
  }, [orderedPrizes, config.winners]);

  const activePrize = useMemo(() => {
    const chosen = prizeProgress.find((p) => p.id === config.activePrizeId && p.drawnCount < p.quantity);
    if (chosen) return chosen;
    const nextOpen = prizeProgress.find((p) => p.drawnCount < p.quantity);
    return nextOpen || prizeProgress[0] || { id: 'prize-1', name: 'Giải thưởng', quantity: 1, drawnCount: 0 };
  }, [prizeProgress, config.activePrizeId]);

  const totalPrizeSlots = useMemo(
    () => (config.prizes || []).reduce((acc, p) => acc + (Number(p.quantity) || 1), 0),
    [config.prizes]
  );

  const winnerStudentIds = useMemo(
    () => new Set(config.winners.map((w) => w.studentId)),
    [config.winners]
  );

  const eligibleEntries = useMemo(
    () => config.entries.filter((e) => !winnerStudentIds.has(e.studentId)),
    [config.entries, winnerStudentIds]
  );

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return config.entries;
    return config.entries.filter(
      (e) =>
        e.studentId.toLowerCase().includes(q) ||
        e.fullName.toLowerCase().includes(q) ||
        (e.codes || []).some((c) => c.includes(q))
    );
  }, [config.entries, searchQuery]);

  // Combined state object compatible with V4 LuckyDrawLotteryCage & LuckyDrawReel
  const stageState = useMemo(() => {
    const winnerForStage = spinState.currentWinner
      ? {
          ...spinState.currentWinner,
          studentId: config.maskStudentId
            ? maskStudentId(spinState.currentWinner.studentId)
            : spinState.currentWinner.studentId,
        }
      : null;
    return {
      ...spinState,
      isSpinning: spinState.phase === 'spinning',
      codeDigits: config.codeDigits,
      maskStudentId: config.maskStudentId,
      currentWinner: winnerForStage,
      prizes: prizeProgress,
      activePrizeId: activePrize.id,
    };
  }, [spinState, config.codeDigits, config.maskStudentId, prizeProgress, activePrize.id]);

  // Add participants (batch helper with strictly-upward auto-expanding digits)
  const addParticipantsBatch = useCallback(
    (rows) => {
      if (!rows.length) return;
      setConfig((prev) => {
        const existingMap = new Map(prev.entries.map((e) => [e.studentId.toLowerCase(), e]));
        let added = 0;
        const nextList = [...prev.entries];
        for (const r of rows) {
          const sid = String(r.studentId || '').trim();
          const name = String(r.fullName || sid).trim();
          if (!sid) continue;
          const key = sid.toLowerCase();
          if (existingMap.has(key)) continue;
          const item = { studentId: sid, fullName: name || sid, codes: [] };
          existingMap.set(key, item);
          nextList.push(item);
          added += 1;
        }
        if (added === 0) {
          showToast('Tất cả MSV trong danh sách đã tồn tại.');
          return prev;
        }
        const { entries, codeDigits } = allocateCodesForEntries(
          nextList,
          prev.codeDigits,
          prev.codesPerPerson
        );
        const pad = (c) => String(c || '').padStart(codeDigits, '0').slice(-codeDigits);
        const upgradedNote =
          codeDigits > prev.codeDigits
            ? ` (tự động nâng lên ${codeDigits} chữ số)`
            : '';
        showToast(`Đã thêm ${added} người tham dự${upgradedNote}.`);
        return {
          ...prev,
          entries,
          codeDigits,
          winners: prev.winners.map((w) => ({ ...w, code: pad(w.code) })),
          cancelledWinners: prev.cancelledWinners.map((w) => ({ ...w, code: pad(w.code) })),
        };
      });
    },
    [showToast]
  );

  const handleManualAdd = (e) => {
    e.preventDefault();
    if (!newStudentId.trim()) return;
    addParticipantsBatch([{ studentId: newStudentId.trim(), fullName: newFullName.trim() || newStudentId.trim() }]);
    setNewStudentId('');
    setNewFullName('');
  };

  const handleGenerateSamples = () => {
    const sampleRows = SAMPLE_NAMES.map((fullName, idx) => ({
      studentId: `1125${String(1001 + idx).padStart(4, '0')}`,
      fullName,
    }));
    addParticipantsBatch(sampleRows);
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const nameLower = file.name.toLowerCase();
    try {
      if (nameLower.endsWith('.json')) {
        const text = await file.text();
        const data = JSON.parse(text);
        const arr = Array.isArray(data) ? data : data.entries || data.participants || [];
        const rows = arr.map((item) => ({
          studentId: item.studentId || item.msv || item.id || '',
          fullName: item.fullName || item.name || item.hoTen || '',
        }));
        addParticipantsBatch(rows);
      } else if (nameLower.endsWith('.xlsx') || nameLower.endsWith('.xls')) {
        const ExcelJS = (await import('exceljs')).default;
        const wb = new ExcelJS.Workbook();
        await wb.xlsx.load(await file.arrayBuffer());
        const ws = wb.worksheets[0];
        if (!ws) throw new Error('Không tìm thấy sheet dữ liệu');
        const rawRows = [];
        ws.eachRow((row) => {
          const vals = row.values.slice(1).map((v) =>
            v && typeof v === 'object' && 'text' in v ? v.text : v
          );
          rawRows.push(vals);
        });
        addParticipantsBatch(parseRowsSmart(rawRows));
      } else {
        const text = await file.text();
        addParticipantsBatch(parsePlainTextImport(text));
      }
    } catch (err) {
      showToast(`Không đọc được file: ${err?.message || 'Định dạng chưa hỗ trợ'}`);
    }
  };

  const handleExport = async (format) => {
    const rows = config.winners.length > 0 ? config.winners : config.entries;
    const isWinners = config.winners.length > 0;
    const filename = isWinners ? 'tedx-neu-ket-qua-trung-giai' : 'tedx-neu-danh-sach-quay-so';

    if (format === 'json') {
      const blob = new Blob([JSON.stringify({ winners: config.winners, entries: config.entries }, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${filename}.json`;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }

    if (format === 'csv') {
      const header = isWinners ? 'STT,Hạng giải,Mã trúng,MSV,Họ và tên' : 'STT,MSV,Họ và tên,Mã dự thưởng';
      const lines = rows.map((r, i) =>
        isWinners
          ? `${i + 1},"${r.prizeName}","${r.code}","${r.studentId}","${r.fullName}"`
          : `${i + 1},"${r.studentId}","${r.fullName}","${(r.codes || []).join(' ')}"`
      );
      const blob = new Blob(['\uFEFF' + [header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${filename}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }

    try {
      const ExcelJS = (await import('exceljs')).default;
      const wb = new ExcelJS.Workbook();
      const wsWin = wb.addWorksheet('Kết quả trúng giải');
      wsWin.addRow(['STT', 'Hạng giải', 'Mã dự thưởng', 'MSV', 'Họ và tên']);
      config.winners.forEach((w, i) => wsWin.addRow([i + 1, w.prizeName, w.code, w.studentId, w.fullName]));
      const wsAll = wb.addWorksheet('Danh sách tham dự');
      wsAll.addRow(['STT', 'MSV', 'Họ và tên', 'Mã dự thưởng']);
      config.entries.forEach((e, i) => wsAll.addRow([i + 1, e.studentId, e.fullName, (e.codes || []).join(', ')]));
      const buf = await wb.xlsx.writeBuffer();
      const blob = new Blob([buf], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${filename}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      showToast('Không thể xuất file Excel trên trình duyệt này, hãy thử xuất CSV.');
    }
  };

  const handleChangeDigits = (nextDigits) => {
    const needed = config.entries.length * config.codesPerPerson;
    const minNeeded = getRequiredDigits(needed, 3);
    if (nextDigits < minNeeded) {
      showToast(`Cần tối thiểu ${minNeeded} chữ số cho ${needed} mã hiện tại.`);
      return;
    }
    setConfig((prev) => {
      const { entries, codeDigits } = allocateCodesForEntries(prev.entries, nextDigits, prev.codesPerPerson);
      const pad = (c) => String(c || '').padStart(codeDigits, '0').slice(-codeDigits);
      return {
        ...prev,
        entries,
        codeDigits,
        winners: prev.winners.map((w) => ({ ...w, code: pad(w.code) })),
      };
    });
  };

  const handleChangeCodesPerPerson = (nextCount) => {
    const clamped = Math.max(1, Math.min(10, Number(nextCount) || 1));
    setConfig((prev) => {
      // Strictly upward digit expansion — never auto-downgrade!
      const { entries, codeDigits } = allocateCodesForEntries(prev.entries, prev.codeDigits, clamped);
      const pad = (c) => String(c || '').padStart(codeDigits, '0').slice(-codeDigits);
      if (codeDigits > prev.codeDigits) {
        showToast(`Hệ thống tự động nâng lên ${codeDigits} chữ số để đủ cấp mã.`);
      }
      return {
        ...prev,
        entries,
        codeDigits,
        codesPerPerson: clamped,
        winners: prev.winners.map((w) => ({ ...w, code: pad(w.code) })),
      };
    });
  };

  const handleSpin = (isTest = false) => {
    if (spinState.phase === 'spinning') return;
    if (!isTest && eligibleEntries.length === 0) {
      showToast('Chưa có người tham dự hợp lệ! Hãy nhập file Excel hoặc bấm "Tạo 30 mẫu thử".');
      return;
    }
    if (!isTest && activePrize.drawnCount >= activePrize.quantity) {
      showToast('Đã quay đủ tất cả các hạng giải thưởng.');
      return;
    }

    tedxLuckyDrawAudio.unlock();
    if (config.awardBackdrop) {
      setConfig((prev) => ({ ...prev, awardBackdrop: false }));
    }

    const durationMs = Math.max(5, Math.min(30, config.spinDurationSec)) * 1000;
    const now = Date.now();
    const nextSpinId = spinState.spinId + 1;

    let targetCode = '';
    let chosenWinner = null;

    if (isTest) {
      const maxPool = 10 ** config.codeDigits;
      targetCode = formatCode(Math.floor(Math.random() * maxPool), config.codeDigits);
    } else {
      // Pick uniformly among all eligible codes
      const pool = [];
      for (const entry of eligibleEntries) {
        for (const c of entry.codes || []) {
          pool.push({ entry, code: c });
        }
      }
      const picked = pool[Math.floor(Math.random() * pool.length)];
      targetCode = picked.code;
      chosenWinner = {
        code: picked.code,
        studentId: picked.entry.studentId,
        fullName: picked.entry.fullName,
        prizeId: activePrize.id,
        prizeName: activePrize.name,
        wonAt: now + durationMs,
      };
    }

    const trackSec = [5, 10, 15, 20, 30].includes(config.spinDurationSec) ? config.spinDurationSec : 10;
    if (config.soundOn) {
      tedxLuckyDrawAudio.setSpinning(true, {
        spinId: nextSpinId,
        durationMs,
        customUrl: `/sounds/spin-${trackSec}s.ogg`,
        trimMode: 'from-start',
        startOffsetSec: 0,
      });
    }

    setSpinState({
      phase: 'spinning',
      spinId: nextSpinId,
      spinStartedAt: now,
      spinEndsAt: now + durationMs,
      spinDurationMs: durationMs,
      currentSpinTargetCode: targetCode,
      currentSpinIsTest: isTest,
      currentSpinPrizeName: isTest ? 'Quay thử' : activePrize.name,
      currentWinner: null,
      lastTestSpinResult: null,
    });

    if (spinTimerRef.current) clearTimeout(spinTimerRef.current);
    spinTimerRef.current = setTimeout(() => {
      tedxLuckyDrawAudio.setSpinning(false);
      if (config.soundOn) {
        tedxLuckyDrawAudio.playVictoryFanfare?.();
      }
      setFireworksKey(Date.now());

      if (isTest) {
        setSpinState((prev) => ({
          ...prev,
          phase: 'revealed',
          lastTestSpinResult: { code: targetCode, label: 'Kết quả quay thử' },
        }));
      } else if (chosenWinner) {
        setSpinState((prev) => ({
          ...prev,
          phase: 'revealed',
          currentWinner: chosenWinner,
        }));
        setConfig((prev) => ({
          ...prev,
          winners: [...prev.winners, chosenWinner],
        }));
      }
    }, durationMs);
  };

  const handleCancelLastWinner = () => {
    if (config.winners.length === 0 || spinState.phase === 'spinning') return;
    setConfig((prev) => {
      const last = prev.winners[prev.winners.length - 1];
      return {
        ...prev,
        winners: prev.winners.slice(0, -1),
        cancelledWinners: [...prev.cancelledWinners, last],
        activePrizeId: last.prizeId,
      };
    });
    setSpinState((prev) => ({ ...prev, phase: 'idle', currentWinner: null }));
    showToast('Đã hủy kết quả gần nhất — bạn có thể quay bù hoặc khôi phục lại.');
  };

  const handleRestoreCancelled = (studentId) => {
    setConfig((prev) => {
      const idx = prev.cancelledWinners.findIndex((w) => w.studentId === studentId);
      if (idx === -1) return prev;
      const item = prev.cancelledWinners[idx];
      return {
        ...prev,
        cancelledWinners: prev.cancelledWinners.filter((_, i) => i !== idx),
        winners: [...prev.winners, item],
      };
    });
    showToast('Đã khôi phục quyền trúng giải.');
  };

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && stageWrapRef.current) {
        await stageWrapRef.current.requestFullscreen();
        setIsFullscreenStage(true);
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
        setIsFullscreenStage(false);
      }
    } catch {
      setIsFullscreenStage((v) => !v);
    }
  };

  useEffect(() => {
    const onFs = () => setIsFullscreenStage(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#050715] text-zinc-100 font-manrope pb-10">
      {/* Top Action Bar */}
      <div className="border-b border-white/10 bg-[#080d22]/90 px-4 sm:px-6 py-3">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {onGoHome && (
              <button
                type="button"
                onClick={onGoHome}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-300 hover:text-white transition cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Trang chủ</span>
              </button>
            )}
            <span className="px-2.5 py-1 rounded-lg bg-[#E62B1E] text-white text-xs font-unbounded font-black tracking-wide">
              TEDx NEU
            </span>
            <div>
              <h1 className="text-sm sm:text-base font-unbounded font-bold text-white leading-tight">
                {renderTedxSafe('QUAY SỐ MAY MẮN')}
              </h1>
              <p className="text-[11px] text-zinc-400">
                Quay trực tiếp tại đây · {config.entries.length} người tham dự ·{' '}
                {config.winners.length}/{totalPrizeSlots} giải đã quay
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={QUIZORRA_QR_ROOM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/40 text-indigo-200 text-xs font-semibold transition"
              title="Mở trang quay số trực tuyến có quét mã QR trên Quizorra"
            >
              <Users className="w-3.5 h-3.5" />
              <span>Quay số trên Quizorra</span>
              <ExternalLink className="w-3 h-3 opacity-80" />
            </a>

            <button
              type="button"
              onClick={handleToggleFullscreen}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold text-white transition cursor-pointer"
            >
              {isFullscreenStage ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              <span>{isFullscreenStage ? 'Thoát toàn màn hình' : 'Chiếu toàn màn hình'}</span>
            </button>
          </div>
        </div>
      </div>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl bg-[#111830]/95 border border-[#E62B1E]/50 text-xs sm:text-sm text-[#F0DCC0] shadow-2xl">
          {toast}
        </div>
      )}

      {/* Main Layout */}
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 pt-5 grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* LEFT: Interactive Broadcast Stage (8 cols) */}
        <div className="xl:col-span-8 space-y-4">
          <div
            ref={stageWrapRef}
            className={`relative rounded-3xl overflow-hidden border border-white/15 bg-[#09060c] shadow-2xl ${
              isFullscreenStage ? 'w-screen h-screen rounded-none border-0 flex flex-col' : 'min-h-[540px] flex flex-col'
            }`}
          >
            <LuckyDrawBackgroundLayer background={config.background} positionClass="absolute inset-0" />
            <FireworksOverlay triggerKey={fireworksKey} positionClass="absolute inset-0" />

            {/* Stage Top Header */}
            <div className="relative z-10 flex items-center justify-between px-5 py-3.5 border-b border-white/10 bg-black/25 backdrop-blur-sm">
              <div className="flex items-center gap-2.5">
                <span className="px-2.5 py-0.5 rounded-md bg-[#E62B1E] text-white text-xs font-unbounded font-black">
                  TEDx NEU
                </span>
                <span className="text-sm sm:text-base font-unbounded font-bold text-white tracking-wide">
                  QUAY SỐ MAY MẮN
                </span>
                <span className="hidden sm:inline-flex px-2.5 py-0.5 rounded-full bg-white/10 text-zinc-200 text-xs">
                  {config.entries.length} người tham gia
                </span>
              </div>

              <div className="flex items-center gap-2">
                {isFullscreenStage && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleSpin(false)}
                      disabled={spinState.phase === 'spinning'}
                      className="px-3.5 py-1.5 rounded-lg bg-[#E62B1E] hover:bg-[#ff3022] disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                    >
                      {spinState.phase === 'spinning' ? 'Đang quay...' : `Quay ${activePrize.name}`}
                    </button>
                    <button
                      type="button"
                      onClick={handleToggleFullscreen}
                      className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs cursor-pointer"
                    >
                      Thoát
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Stage Content: Award Backdrop OR Cage/Drum + Winners */}
            {config.awardBackdrop ? (
              <div className="relative z-10 flex-1 flex flex-col items-center justify-center text-center px-6 py-12 space-y-5">
                <div className="px-6 py-3 rounded-2xl bg-[#E62B1E] text-white text-3xl sm:text-5xl font-unbounded font-black tracking-wider shadow-[0_0_60px_rgba(230,43,30,0.55)]">
                  TEDx NEU
                </div>
                <p className="text-lg sm:text-2xl font-unbounded font-bold tracking-[0.2em] text-[#F0DCC0] uppercase">
                  {config.awardCaption || 'HÂN HẠNH TÀI TRỢ'}
                </p>
                {config.awardSubCaption && (
                  <p className="text-sm sm:text-base text-zinc-300 font-manrope max-w-xl">
                    {config.awardSubCaption}
                  </p>
                )}
              </div>
            ) : (
              <div className="relative z-10 flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 p-4 sm:p-5 items-center">
                <div className="lg:col-span-8 flex flex-col items-center justify-center">
                  {/* Active Prize Badge */}
                  <div className="mb-3 inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-black/55 border border-[#F0DCC0]/35 text-[#F0DCC0] text-xs font-unbounded font-bold uppercase tracking-wider">
                    <Award className="w-3.5 h-3.5 text-amber-400" />
                    <span>
                      {spinState.currentSpinIsTest
                        ? 'QUAY THỬ NGHIỆM'
                        : `${activePrize.name} (${Math.min(activePrize.drawnCount + (spinState.phase === 'revealed' ? 0 : 1), activePrize.quantity)}/${activePrize.quantity})`}
                    </span>
                  </div>

                  {/* V4 Lottery Cage OR 3D Drum */}
                  <div className="w-full h-[360px] sm:h-[420px] lg:h-[460px] flex flex-col">
                    {config.reelStyle === 'cage' ? (
                      <LuckyDrawLotteryCage state={stageState} soundOn={config.soundOn} />
                    ) : (
                      <LuckyDrawReel state={stageState} soundOn={config.soundOn} />
                    )}
                  </div>
                </div>

                {/* Winners Column */}
                <div className="lg:col-span-4 h-full flex flex-col rounded-2xl border border-white/15 bg-black/40 backdrop-blur-md p-3.5 max-h-[430px]">
                  <div className="flex items-center justify-between pb-2.5 mb-2 border-b border-white/10">
                    <span className="text-xs font-unbounded font-bold text-[#F0DCC0] uppercase">
                      Danh sách trúng giải ({config.winners.length}/{totalPrizeSlots})
                    </span>
                  </div>
                  <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                    {config.winners.length === 0 ? (
                      <div className="h-full flex flex-col items-center justify-center text-center text-xs text-zinc-400 py-10">
                        <p>Chưa có kết quả quay số.</p>
                        <p className="text-[11px] text-zinc-500 mt-1">Các mã trúng giải sẽ hiển thị ngay tại đây.</p>
                      </div>
                    ) : (
                      config.winners.map((w, idx) => (
                        <div
                          key={`${w.studentId}-${w.code}-${idx}`}
                          className="flex items-center justify-between gap-2 rounded-xl bg-white/5 border border-white/10 px-3 py-2"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-6 h-6 rounded-full bg-[#E62B1E]/90 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                              #{idx + 1}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-white truncate">{w.fullName}</div>
                              <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                                <span>{config.maskStudentId ? maskStudentId(w.studentId) : w.studentId}</span>
                                <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-semibold">
                                  {w.prizeName}
                                </span>
                              </div>
                            </div>
                          </div>
                          <span className="px-2 py-1 rounded-lg bg-black/60 border border-white/15 text-xs font-unbounded font-bold text-[#F0DCC0] shrink-0">
                            {w.code}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Stage Quick Control Bar */}
          <div className="rounded-2xl border border-white/10 bg-[#0b1024]/90 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Primary Spin Triggers */}
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => handleSpin(false)}
                  disabled={spinState.phase === 'spinning'}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#E62B1E] to-amber-500 hover:brightness-110 disabled:opacity-50 text-white text-sm font-unbounded font-bold shadow-lg transition cursor-pointer"
                >
                  {spinState.phase === 'spinning'
                    ? 'Đang quay...'
                    : `Quay ${activePrize.name} · ${config.spinDurationSec}s`}
                </button>
                <button
                  type="button"
                  onClick={() => handleSpin(true)}
                  disabled={spinState.phase === 'spinning'}
                  className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-50 text-xs font-semibold text-white transition cursor-pointer"
                >
                  Quay thử
                </button>
                <button
                  type="button"
                  onClick={handleCancelLastWinner}
                  disabled={config.winners.length === 0 || spinState.phase === 'spinning'}
                  className="px-3.5 py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 disabled:opacity-40 border border-rose-400/30 text-rose-200 text-xs font-semibold transition cursor-pointer"
                >
                  Hủy & quay bù
                </button>
                <button
                  type="button"
                  onClick={() => setConfig((prev) => ({ ...prev, awardBackdrop: !prev.awardBackdrop }))}
                  className={`px-3.5 py-2.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                    config.awardBackdrop
                      ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                      : 'bg-white/5 hover:bg-white/10 border-white/15 text-zinc-200'
                  }`}
                >
                  {config.awardBackdrop ? 'Tắt nền trao giải' : 'Bật nền trao giải'}
                </button>
              </div>

              {/* Reel Style Toggle */}
              <div className="inline-flex rounded-xl bg-black/40 p-1 border border-white/10">
                <button
                  type="button"
                  onClick={() => setConfig((prev) => ({ ...prev, reelStyle: 'cage' }))}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    config.reelStyle === 'cage' ? 'bg-[#E62B1E] text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Lồng bóng xổ số
                </button>
                <button
                  type="button"
                  onClick={() => setConfig((prev) => ({ ...prev, reelStyle: 'drum' }))}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    config.reelStyle === 'drum' ? 'bg-[#E62B1E] text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Trống số 3D
                </button>
              </div>
            </div>

            {/* Audio, Duration & Settings Row */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-3 border-t border-white/10 text-xs">
              {/* Duration */}
              <div className="flex items-center justify-between gap-2 bg-black/30 rounded-xl px-3 py-2 border border-white/5">
                <span className="text-zinc-400">Thời lượng quay:</span>
                <div className="flex items-center gap-1">
                  {[5, 10, 15, 20, 30].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setConfig((prev) => ({ ...prev, spinDurationSec: sec }))}
                      className={`px-2 py-1 rounded-md font-bold transition cursor-pointer ${
                        config.spinDurationSec === sec
                          ? 'bg-[#E62B1E] text-white'
                          : 'bg-white/5 text-zinc-300 hover:bg-white/10'
                      }`}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>
              </div>

              {/* Audio Volume & BGM */}
              <div className="flex items-center gap-2 bg-black/30 rounded-xl px-3 py-2 border border-white/5">
                <button
                  type="button"
                  onClick={() => setConfig((prev) => ({ ...prev, soundOn: !prev.soundOn }))}
                  className="text-zinc-200 hover:text-white cursor-pointer"
                  title="Bật / Tắt âm thanh"
                >
                  {config.soundOn ? <Volume2 className="w-4 h-4 text-amber-400" /> : <VolumeX className="w-4 h-4 text-zinc-500" />}
                </button>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(config.masterVolume * 100)}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, masterVolume: Number(e.target.value) / 100, soundOn: true }))
                  }
                  className="flex-1 accent-[#E62B1E]"
                />
                <span className="w-8 text-right text-zinc-300">{Math.round(config.masterVolume * 100)}%</span>
                <select
                  value={config.bgmMood}
                  onChange={(e) => setConfig((prev) => ({ ...prev, bgmMood: e.target.value }))}
                  className="bg-[#111830] border border-white/15 rounded-lg px-2 py-1 text-[11px] text-zinc-200"
                >
                  <option value="off">Nhạc: Tắt</option>
                  <option value="gala">Nhạc: Gala</option>
                  <option value="lounge">Nhạc: Nhẹ</option>
                </select>
              </div>

              {/* Background Preset */}
              <div className="flex items-center justify-between gap-2 bg-black/30 rounded-xl px-3 py-2 border border-white/5">
                <span className="text-zinc-400">Hình nền:</span>
                <select
                  value={config.background?.presetId || 'tedx-crimson'}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      background: { type: 'preset', presetId: e.target.value, overlayOpacity: 10 },
                    }))
                  }
                  className="bg-[#111830] border border-white/15 rounded-lg px-2.5 py-1 text-xs text-zinc-200"
                >
                  {TEDX_BG_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT: Prizes + Participants + Import/Export (4 cols) */}
        <div className="xl:col-span-4 space-y-4">
          {/* Prize Tiers Card */}
          <div className="rounded-2xl border border-white/10 bg-[#0b1024]/90 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-unbounded font-bold text-[#F0DCC0] uppercase">
                Cơ cấu giải thưởng ({config.winners.length}/{totalPrizeSlots})
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setConfig((prev) => ({
                      ...prev,
                      prizeOrderMode: prev.prizeOrderMode === 'reverse' ? 'forward' : 'reverse',
                    }))
                  }
                  className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] text-zinc-300 cursor-pointer"
                >
                  {config.prizeOrderMode === 'reverse' ? 'Thứ tự: Nhỏ → Lớn' : 'Thứ tự: Lớn → Nhỏ'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowPrizeEditor((v) => !v)}
                  className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-semibold text-white cursor-pointer"
                >
                  {showPrizeEditor ? 'Xong' : 'Chỉnh sửa'}
                </button>
              </div>
            </div>

            {showPrizeEditor ? (
              <div className="space-y-2">
                {config.prizes.map((p, idx) => (
                  <div key={p.id} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={p.name}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          prizes: prev.prizes.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)),
                        }))
                      }
                      className="flex-1 bg-black/40 border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white"
                    />
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={p.quantity}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          prizes: prev.prizes.map((x, i) =>
                            i === idx ? { ...x, quantity: Math.max(1, Number(e.target.value) || 1) } : x
                          ),
                        }))
                      }
                      className="w-16 bg-black/40 border border-white/15 rounded-lg px-2 py-1.5 text-xs text-center text-white"
                    />
                    {config.prizes.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setConfig((prev) => ({
                            ...prev,
                            prizes: prev.prizes.filter((_, i) => i !== idx),
                          }))
                        }
                        className="p-1.5 rounded-lg bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    setConfig((prev) => ({
                      ...prev,
                      prizes: [
                        ...prev.prizes,
                        { id: `prize-${Date.now()}`, name: `Giải #${prev.prizes.length + 1}`, quantity: 1 },
                      ],
                    }))
                  }
                  className="w-full py-1.5 rounded-lg border border-dashed border-white/25 text-xs text-zinc-300 hover:bg-white/5 cursor-pointer"
                >
                  + Thêm hạng giải
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {prizeProgress.map((p) => {
                  const isActive = p.id === activePrize.id;
                  const done = p.drawnCount >= p.quantity;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setConfig((prev) => ({ ...prev, activePrizeId: p.id }))}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                        isActive
                          ? 'bg-[#E62B1E]/25 border-[#E62B1E] text-white'
                          : done
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 opacity-75'
                          : 'bg-white/5 border-white/10 text-zinc-300 hover:bg-white/10'
                      }`}
                    >
                      {p.name}{' '}
                      <span className="opacity-75">
                        ({p.drawnCount}/{p.quantity})
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Code Digits & Mask MSV */}
            <div className="pt-2.5 border-t border-white/10 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-400">Số chữ số mã:</span>
                <div className="flex items-center gap-1">
                  {[3, 4, 5, 6].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => handleChangeDigits(d)}
                      className={`px-2.5 py-1 rounded-lg font-bold transition cursor-pointer ${
                        config.codeDigits === d ? 'bg-[#E62B1E] text-white' : 'bg-white/5 text-zinc-300 hover:bg-white/10'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-400">Số mã mỗi người (1–10):</span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={config.codesPerPerson}
                  onChange={(e) => handleChangeCodesPerPerson(e.target.value)}
                  className="w-16 bg-black/40 border border-white/15 rounded-lg px-2 py-1 text-center text-white font-bold"
                />
              </div>
              <label className="flex items-center justify-between gap-2 cursor-pointer select-none">
                <span className="text-zinc-300">Ẩn 4 số giữa MSV trên màn hình (11****57)</span>
                <input
                  type="checkbox"
                  checked={config.maskStudentId}
                  onChange={(e) => setConfig((prev) => ({ ...prev, maskStudentId: e.target.checked }))}
                  className="accent-[#E62B1E] w-4 h-4"
                />
              </label>
            </div>
          </div>

          {/* Participants & Import/Export Card */}
          <div className="rounded-2xl border border-white/10 bg-[#0b1024]/90 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-unbounded font-bold text-[#F0DCC0] uppercase">
                Danh sách tham dự ({config.entries.length})
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleGenerateSamples}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 text-[11px] font-semibold cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>30 mẫu thử</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfig((prev) => ({ ...prev, winners: [], cancelledWinners: [] }));
                    setSpinState((prev) => ({ ...prev, phase: 'idle', currentWinner: null, lastTestSpinResult: null }));
                    showToast('Đã đặt lại kết quả quay (giữ nguyên danh sách người chơi).');
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-300 text-[11px] cursor-pointer"
                  title="Đặt lại kết quả quay"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Đặt lại</span>
                </button>
              </div>
            </div>

            {/* Import / Export Buttons */}
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv,.tsv,.txt,.json"
                onChange={handleFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/30 text-emerald-200 text-xs font-semibold cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Nhập Excel / CSV</span>
              </button>
              <button
                type="button"
                onClick={() => setShowPasteModal((v) => !v)}
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
              >
                Dán nhanh
              </button>
              <button
                type="button"
                onClick={() => handleExport('xlsx')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-xs text-zinc-200 cursor-pointer"
              >
                <Download className="w-3 h-3" />
                <span>XLS/XLSX</span>
              </button>
              <button
                type="button"
                onClick={() => handleExport('csv')}
                className="px-2 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-xs text-zinc-200 cursor-pointer"
              >
                CSV
              </button>
            </div>

            {showPasteModal && (
              <div className="space-y-2 rounded-xl bg-black/40 p-2.5 border border-white/10">
                <textarea
                  rows={4}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder="Mỗi dòng 1 người, VD:&#10;11241957, Nguyễn Văn A&#10;Trần Thị B, 11250002"
                  className="w-full bg-black/50 border border-white/15 rounded-lg p-2 text-xs text-white"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPasteModal(false)}
                    className="px-2.5 py-1 rounded-lg bg-white/5 text-xs text-zinc-300 cursor-pointer"
                  >
                    Đóng
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      addParticipantsBatch(parsePlainTextImport(pasteText));
                      setPasteText('');
                      setShowPasteModal(false);
                    }}
                    className="px-3 py-1 rounded-lg bg-[#E62B1E] text-xs font-bold text-white cursor-pointer"
                  >
                    Thêm vào phòng
                  </button>
                </div>
              </div>
            )}

            {/* Manual Add Row */}
            <form onSubmit={handleManualAdd} className="flex items-center gap-1.5">
              <input
                type="text"
                value={newStudentId}
                onChange={(e) => setNewStudentId(e.target.value)}
                placeholder="MSV..."
                className="w-28 bg-black/40 border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white"
              />
              <input
                type="text"
                value={newFullName}
                onChange={(e) => setNewFullName(e.target.value)}
                placeholder="Họ và tên..."
                className="flex-1 bg-black/40 border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white"
              />
              <button
                type="submit"
                className="p-1.5 rounded-lg bg-[#E62B1E] hover:bg-[#ff3022] text-white cursor-pointer"
                title="Thêm người tham dự"
              >
                <Plus className="w-4 h-4" />
              </button>
            </form>

            {/* Search & List */}
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm theo MSV, họ tên hoặc mã..."
                className="flex-1 bg-black/35 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white"
              />
              {config.entries.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setConfig((prev) => ({ ...prev, entries: [], winners: [], cancelledWinners: [] }));
                    setSpinState((prev) => ({ ...prev, phase: 'idle', currentWinner: null }));
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-xs cursor-pointer"
                >
                  Xóa hết
                </button>
              )}
            </div>

            <div className="max-h-[260px] overflow-y-auto space-y-1.5 pr-1">
              {filteredEntries.length === 0 ? (
                <p className="text-center text-xs text-zinc-500 py-6">
                  Chưa có người tham dự. Nhập Excel/CSV hoặc bấm <strong>30 mẫu thử</strong> để quay ngay.
                </p>
              ) : (
                filteredEntries.slice(0, 120).map((entry) => (
                  <div
                    key={entry.studentId}
                    className="flex items-center justify-between gap-2 rounded-xl bg-white/5 border border-white/5 px-3 py-1.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-white truncate">{entry.fullName}</div>
                      <div className="text-[11px] text-zinc-400">{entry.studentId}</div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="px-2 py-0.5 rounded bg-black/50 border border-white/10 font-mono text-[11px] text-[#F0DCC0]">
                        {(entry.codes || []).slice(0, 2).join(', ')}
                        {(entry.codes || []).length > 2 ? ` +${entry.codes.length - 2}` : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setConfig((prev) => ({
                            ...prev,
                            entries: prev.entries.filter((x) => x.studentId !== entry.studentId),
                          }))
                        }
                        className="text-zinc-500 hover:text-rose-400 cursor-pointer"
                        title="Xóa khỏi danh sách"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
              {filteredEntries.length > 120 && (
                <p className="text-center text-[11px] text-zinc-500 pt-1">
                  Đang hiển thị 120 / {filteredEntries.length} người (dùng ô tìm kiếm để lọc nhanh).
                </p>
              )}
            </div>

            {config.cancelledWinners.length > 0 && (
              <div className="pt-2 border-t border-white/10 space-y-1.5">
                <div className="text-[11px] font-semibold text-amber-300">
                  Kết quả đã hủy ({config.cancelledWinners.length}) — có thể khôi phục:
                </div>
                {config.cancelledWinners.map((w, idx) => (
                  <div
                    key={`${w.studentId}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-lg bg-amber-500/10 border border-amber-400/20 px-2.5 py-1 text-[11px]"
                  >
                    <span className="truncate text-zinc-200">
                      {w.fullName} ({w.code} · {w.prizeName})
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRestoreCancelled(w.studentId)}
                      className="text-amber-300 hover:underline font-semibold shrink-0 cursor-pointer"
                    >
                      Khôi phục
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
