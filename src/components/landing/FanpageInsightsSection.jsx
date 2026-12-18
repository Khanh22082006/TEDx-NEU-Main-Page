import React, { useState, useEffect } from 'react';
import {
  BarChart3,
  Heart,
  MessageSquare,
  Share2,
  PlayCircle,
  CalendarRange,
  Award,
  Sparkles,
  ExternalLink,
  Layers,
  TrendingUp,
  Clock,
  Flame,
} from 'lucide-react';
import defaultInsightsData from '../../data/fanpageInsights.json';
import { useLanguage } from '../../context/LanguageContext';

const REACTION_META = [
  { key: 'love', color: '#EB0028', vi: 'Yêu thích', en: 'Love' },
  { key: 'like', color: '#38BDF8', vi: 'Thích', en: 'Like' },
  { key: 'sad', color: '#818CF8', vi: 'Buồn', en: 'Sad' },
  { key: 'care', color: '#FB7185', vi: 'Thương thương', en: 'Care' },
  { key: 'haha', color: '#FBBF24', vi: 'Haha', en: 'Haha' },
  { key: 'wow', color: '#34D399', vi: 'Wow', en: 'Wow' },
  { key: 'angry', color: '#F97316', vi: 'Phẫn nộ', en: 'Angry' },
];

const INSIGHTS_SYNC_SLOTS_VN = [
  { hour: 5, minute: 30 },
  { hour: 13, minute: 30 },
  { hour: 21, minute: 30 },
];
const PRE_UPDATE_LEAD_SEC = 5 * 60;
const POST_UPDATE_GRACE_SEC = 2 * 60;

export function getInsightsSyncWindowState(nowMs = Date.now()) {
  const vn = new Date(nowMs + 7 * 60 * 60 * 1000);
  const secOfDay =
    vn.getUTCHours() * 3600 + vn.getUTCMinutes() * 60 + vn.getUTCSeconds();
  const msRemainder = vn.getUTCMilliseconds();
  const pad = (n) => String(n).padStart(2, '0');

  for (const slot of INSIGHTS_SYNC_SLOTS_VN) {
    const targetSec = slot.hour * 3600 + slot.minute * 60;
    const startSec = targetSec - PRE_UPDATE_LEAD_SEC;
    const endSec = targetSec + POST_UPDATE_GRACE_SEC;
    if (secOfDay >= startSec && secOfDay <= endSec) {
      return {
        isPreUpdateWindow: true,
        targetLabel: `${pad(slot.hour)}:${pad(slot.minute)}`,
        msUntilNextWindow: 0,
      };
    }
  }

  let nextDelaySec = null;
  for (const slot of INSIGHTS_SYNC_SLOTS_VN) {
    const startSec = slot.hour * 3600 + slot.minute * 60 - PRE_UPDATE_LEAD_SEC;
    if (startSec > secOfDay) {
      nextDelaySec = startSec - secOfDay;
      break;
    }
  }
  if (nextDelaySec === null) {
    const firstSlot = INSIGHTS_SYNC_SLOTS_VN[0];
    nextDelaySec =
      24 * 3600 -
      secOfDay +
      (firstSlot.hour * 3600 + firstSlot.minute * 60 - PRE_UPDATE_LEAD_SEC);
  }

  return {
    isPreUpdateWindow: false,
    targetLabel: null,
    msUntilNextWindow: Math.max(1000, nextDelaySec * 1000 - msRemainder),
  };
}

function formatVnTimestamp(utcIso) {
  if (!utcIso) return '';
  const d = new Date(utcIso);
  if (Number.isNaN(d.getTime())) return utcIso;
  const vn = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(vn.getUTCDate())}/${pad(vn.getUTCMonth() + 1)}/${vn.getUTCFullYear()} ${pad(vn.getUTCHours())}:${pad(vn.getUTCMinutes())} (UTC+7)`;
}

function ReactionDonutChart({ breakdown, lang, fmtNum }) {
  const [hoveredKey, setHoveredKey] = useState(null);
  const entries = REACTION_META.map((item) => ({
    ...item,
    count: Number(breakdown?.[item.key] || 0),
  })).filter((e) => e.count > 0);
  const total = entries.reduce((acc, e) => acc + e.count, 0) || 1;

  const radius = 76;
  const circumference = 2 * Math.PI * radius;
  let cumulative = 0;

  const activeEntry = hoveredKey ? entries.find((e) => e.key === hoveredKey) : null;

  return (
    <div
      data-testid="chart-reaction-donut"
      className="glass-psd-panel rounded-3xl p-5 sm:p-6 border border-white/15 flex flex-col gap-5"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="font-unbounded font-bold text-base sm:text-lg text-white">
            {lang === 'vi' ? 'Cơ cấu Cảm xúc (Reactions)' : 'Reaction Breakdown'}
          </h3>
          <p className="text-[11px] text-zinc-400 mt-0.5">
            {lang === 'vi'
              ? 'Biểu đồ Donut tỷ trọng 7 loại cảm xúc thực tế'
              : 'Donut chart across all 7 reaction types'}
          </p>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-rose-500/15 border border-rose-400/30 text-[10.5px] font-unbounded font-bold text-rose-200">
          {fmtNum(total)}
        </span>
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-5">
        <div className="relative w-48 h-48 xl:w-52 xl:h-52 shrink-0">
          <svg
            viewBox="0 0 200 200"
            className="w-full h-full -rotate-90"
            role="img"
            aria-label={lang === 'vi' ? 'Biểu đồ tròn cảm xúc' : 'Reaction breakdown donut chart'}
          >
            <circle
              cx="100"
              cy="100"
              r={radius}
              fill="none"
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="20"
            />
            {entries.map((entry) => {
              const fraction = entry.count / total;
              const segLen = fraction * circumference;
              const dashOffset = -cumulative * circumference;
              cumulative += fraction;
              const isHighlighted = !hoveredKey || hoveredKey === entry.key;
              return (
                <circle
                  key={entry.key}
                  cx="100"
                  cy="100"
                  r={radius}
                  fill="none"
                  stroke={entry.color}
                  strokeWidth={hoveredKey === entry.key ? 24 : 20}
                  strokeDasharray={`${segLen} ${circumference}`}
                  strokeDashoffset={dashOffset}
                  opacity={isHighlighted ? 0.96 : 0.35}
                  className="transition-all duration-200 cursor-pointer"
                  onMouseEnter={() => setHoveredKey(entry.key)}
                  onMouseLeave={() => setHoveredKey(null)}
                />
              );
            })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6 pointer-events-none">
            <span className="text-[9px] font-unbounded uppercase tracking-wider text-zinc-400 leading-tight">
              {activeEntry
                ? lang === 'vi'
                  ? activeEntry.vi
                  : activeEntry.en
                : lang === 'vi'
                  ? 'Tổng cảm xúc'
                  : 'Total'}
            </span>
            <span className="font-unbounded font-black text-base sm:text-lg text-white mt-0.5">
              {fmtNum(activeEntry ? activeEntry.count : total)}
            </span>
            <span className="text-[10.5px] font-semibold text-amber-300">
              {activeEntry
                ? `${((activeEntry.count / total) * 100).toFixed(1)}%`
                : `Love ${(((entries[0]?.count || 0) / total) * 100).toFixed(1)}%`}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-y-2 sm:gap-y-2.5 w-full">
          {entries.map((entry) => {
            const pct = ((entry.count / total) * 100).toFixed(1);
            return (
              <div
                key={entry.key}
                onMouseEnter={() => setHoveredKey(entry.key)}
                onMouseLeave={() => setHoveredKey(null)}
                className={`flex items-center justify-between gap-2 text-xs px-2 py-1 rounded-lg transition-colors cursor-default ${
                  hoveredKey === entry.key ? 'bg-white/10' : ''
                }`}
              >
                <span className="inline-flex items-center gap-2 text-zinc-200 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: entry.color }}
                  />
                  <span>{lang === 'vi' ? entry.vi : entry.en}</span>
                </span>
                <span className="text-zinc-300 tabular-nums shrink-0">
                  <strong className="text-white">{fmtNum(entry.count)}</strong>{' '}
                  <span className="text-zinc-400">({pct}%)</span>
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function YearlyStackedChart({ byEventYear, byYear, lang, fmtNum }) {
  const items =
    Array.isArray(byEventYear) && byEventYear.length > 0
      ? byEventYear
      : (byYear || []).map((y) => ({
          seasonNumber: y.year,
          shortLabel: { vi: String(y.year), en: String(y.year) },
          rangeLabel: { vi: '', en: '' },
          ...y,
        }));
  const maxEng = Math.max(...items.map((y) => y.engagement), 1);
  const chartH = 148;
  const topPad = 24;
  const plotLeft = 32;
  const plotWidth = 384;
  const stepX = plotWidth / Math.max(items.length, 1);
  const barW = Math.min(42, stepX * 0.56);

  return (
    <div
      data-testid="chart-yearly-stacked"
      className="glass-psd-panel rounded-3xl p-5 sm:p-6 border border-white/15 flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-unbounded font-bold text-base sm:text-lg text-white">
            {lang === 'vi'
              ? 'So sánh theo Năm sự kiện (Năm 1 – Năm 5)'
              : 'Event Season Comparison (Seasons 1–5)'}
          </h3>
          <p className="text-[11px] text-zinc-400 mt-0.5">
            {lang === 'vi'
              ? 'Cột chồng: Cảm xúc + Bình luận + Chia sẻ (tính từ mốc tuyển thành viên)'
              : 'Stacked bars: Reactions + Comments + Shares (by recruitment kickoff)'}
          </p>
        </div>
        <div className="flex items-center gap-3 text-[10.5px] text-zinc-300">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#EB0028]" />
            {lang === 'vi' ? 'Cảm xúc' : 'React'}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-sky-400" />
            {lang === 'vi' ? 'Bình luận' : 'Cmt'}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-amber-400" />
            {lang === 'vi' ? 'Chia sẻ' : 'Share'}
          </span>
        </div>
      </div>

      <svg
        viewBox="0 0 430 236"
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label={lang === 'vi' ? 'Biểu đồ cột chồng tương tác theo Năm sự kiện 1-5' : 'Seasons 1-5 stacked engagement chart'}
      >
        {[0.25, 0.5, 0.75, 1].map((t) => {
          const yPos = topPad + chartH * (1 - t);
          return (
            <g key={t}>
              <line
                x1={plotLeft}
                y1={yPos}
                x2="416"
                y2={yPos}
                stroke="rgba(255,255,255,0.08)"
                strokeDasharray="3 4"
              />
              <text
                x={plotLeft - 5}
                y={yPos + 3}
                textAnchor="end"
                fill="rgba(161,161,170,0.7)"
                fontSize="9"
              >
                {Math.round((maxEng * t) / 1000)}k
              </text>
            </g>
          );
        })}

        <line
          x1={plotLeft}
          y1={topPad + chartH}
          x2="416"
          y2={topPad + chartH}
          stroke="rgba(255,255,255,0.22)"
        />

        {items.map((yr, idx) => {
          const cx = plotLeft + idx * stepX + stepX / 2;
          const x = cx - barW / 2;
          const totalH = (yr.engagement / maxEng) * chartH;
          const reactH = (yr.reactions / maxEng) * chartH;
          const cmtH = (yr.comments / maxEng) * chartH;
          const shareH = Math.max(2, totalH - reactH - cmtH);

          const baseY = topPad + chartH;
          const reactY = baseY - reactH;
          const cmtY = reactY - cmtH;
          const shareY = cmtY - shareH;

          return (
            <g key={yr.seasonNumber || yr.year || idx}>
              <rect x={x} y={reactY} width={barW} height={reactH} rx="2" fill="#EB0028" />
              <rect x={x} y={cmtY} width={barW} height={cmtH} fill="#38BDF8" />
              <rect x={x} y={shareY} width={barW} height={shareH} rx="2" fill="#FBBF24" />
              <text
                x={cx}
                y={shareY - 7}
                textAnchor="middle"
                fill="#F8FAFC"
                fontSize="10"
                fontWeight="700"
              >
                {fmtNum(yr.engagement)}
              </text>
              <text
                x={cx}
                y={baseY + 16}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="11.5"
                fontWeight="800"
              >
                {yr.shortLabel?.[lang] || yr.year}
              </text>
              {yr.rangeLabel?.[lang] && (
                <text
                  x={cx}
                  y={baseY + 29}
                  textAnchor="middle"
                  fill="#FBBF24"
                  fontSize="8.5"
                  fontWeight="600"
                >
                  {yr.rangeLabel[lang]}
                </text>
              )}
              <text
                x={cx}
                y={baseY + 42}
                textAnchor="middle"
                fill="#A1A1AA"
                fontSize="9"
              >
                {yr.posts} {lang === 'vi' ? 'bài' : 'p'} · {Math.round(yr.avgEngagement)}/b
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function Monthly2026Chart({ monthlySeason5, monthly2026, lang, fmtNum }) {
  const sourceMonths =
    Array.isArray(monthlySeason5) && monthlySeason5.length > 0 ? monthlySeason5 : monthly2026 || [];
  const byMonthMap = new Map(sourceMonths.map((m) => [m.month, m]));
  const lastMonthStr = sourceMonths[sourceMonths.length - 1]?.month || '2026-11';
  const lastMonthNum = Math.max(11, Number(lastMonthStr.split('-')[1] || 11));
  const series = [];
  for (let m = 5; m <= lastMonthNum; m += 1) {
    const key = `2026-${String(m).padStart(2, '0')}`;
    const item = byMonthMap.get(key);
    series.push({
      month: key,
      shortLabel: `T${m}`,
      enLabel: String(m).padStart(2, '0'),
      posts: item?.posts || 0,
      engagement: item?.engagement || 0,
      avgEngagement: item?.avgEngagement || 0,
    });
  }

  const maxEng = Math.max(...series.map((s) => s.engagement), 1);
  const maxAvg = Math.max(...series.map((s) => s.avgEngagement), 1);
  const chartW = 410;
  const leftPad = 34;
  const topPad = 24;
  const chartH = 142;
  const stepX = chartW / Math.max(series.length, 1);
  const barW = Math.min(28, stepX * 0.54);

  const linePoints = series
    .map((s, idx) => {
      const cx = leftPad + idx * stepX + stepX / 2;
      const cy = topPad + chartH - (s.avgEngagement / maxAvg) * (chartH * 0.9);
      return `${cx.toFixed(1)},${cy.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div
      data-testid="chart-monthly-2026"
      className="glass-psd-panel rounded-3xl p-5 sm:p-6 border border-white/15 flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-unbounded font-bold text-base sm:text-lg text-white">
            {lang === 'vi'
              ? 'Nhịp tăng trưởng Năm 5 (05/2026 – nay)'
              : 'Season 5 Monthly Trend (May 2026 – Now)'}
          </h3>
          <p className="text-[11px] text-zinc-400 mt-0.5">
            {lang === 'vi'
              ? 'Cột: Tổng tương tác tháng • Đường: Trung bình / bài'
              : 'Bars: Monthly engagement • Line: Avg per post'}
          </p>
        </div>
        <div className="flex items-center gap-3 text-[10.5px] text-zinc-300">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#EB0028]" />
            {lang === 'vi' ? 'Giai đoạn chính' : 'Official phase'}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-3 h-0.5 bg-amber-300 inline-block" />
            {lang === 'vi' ? 'TB/bài' : 'Avg/post'}
          </span>
        </div>
      </div>

      <svg
        viewBox="0 0 460 220"
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label={lang === 'vi' ? 'Biểu đồ xu hướng 2026 theo tháng' : '2026 monthly trend chart'}
      >
        {[0.25, 0.5, 0.75, 1].map((t) => {
          const yPos = topPad + chartH * (1 - t);
          return (
            <g key={t}>
              <line
                x1={leftPad}
                y1={yPos}
                x2={leftPad + chartW}
                y2={yPos}
                stroke="rgba(255,255,255,0.08)"
                strokeDasharray="3 4"
              />
              <text
                x={leftPad - 6}
                y={yPos + 3}
                textAnchor="end"
                fill="rgba(161,161,170,0.7)"
                fontSize="9"
              >
                {Math.round(maxEng * t)}
              </text>
            </g>
          );
        })}

        <line
          x1={leftPad}
          y1={topPad + chartH}
          x2={leftPad + chartW}
          y2={topPad + chartH}
          stroke="rgba(255,255,255,0.22)"
        />

        {series.map((s, idx) => {
          const cx = leftPad + idx * stepX + stepX / 2;
          const x = cx - barW / 2;
          const h = s.engagement > 0 ? Math.max(4, (s.engagement / maxEng) * chartH) : 0;
          const y = topPad + chartH - h;
          const isMainPhase = s.month >= '2026-07';

          return (
            <g key={s.month}>
              {h > 0 && (
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={h}
                  rx="4"
                  fill={isMainPhase ? '#EB0028' : '#38BDF8'}
                  opacity={isMainPhase ? 0.92 : 0.68}
                />
              )}
              <text
                x={cx}
                y={topPad + chartH + 16}
                textAnchor="middle"
                fill={isMainPhase ? '#FFFFFF' : '#A1A1AA'}
                fontSize="10"
                fontWeight={isMainPhase ? '700' : '500'}
              >
                {lang === 'vi' ? s.shortLabel : s.enLabel}
              </text>
              <text
                x={cx}
                y={topPad + chartH + 29}
                textAnchor="middle"
                fill="#71717A"
                fontSize="8.5"
              >
                {s.posts > 0 ? `${s.posts}b` : '0'}
              </text>
            </g>
          );
        })}

        <polyline
          fill="none"
          stroke="#FBBF24"
          strokeWidth="2.2"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={linePoints}
        />

        {series.map((s, idx) => {
          const cx = leftPad + idx * stepX + stepX / 2;
          const cy = topPad + chartH - (s.avgEngagement / maxAvg) * (chartH * 0.9);
          const isPeakAvg = s.avgEngagement > 0 && s.avgEngagement === maxAvg;
          return (
            <circle
              key={`pt-${s.month}`}
              cx={cx}
              cy={cy}
              r={isPeakAvg ? 4.5 : 3}
              fill={isPeakAvg ? '#EB0028' : '#FBBF24'}
              stroke="#050715"
              strokeWidth="1.5"
            />
          );
        })}

        {series.map((s, idx) => {
          if (s.engagement <= 0) return null;
          const cx = leftPad + idx * stepX + stepX / 2;
          const h = Math.max(4, (s.engagement / maxEng) * chartH);
          const y = topPad + chartH - h;
          const dotY = topPad + chartH - (s.avgEngagement / maxAvg) * (chartH * 0.9);
          const prevDotY =
            idx > 0
              ? topPad + chartH - (series[idx - 1].avgEngagement / maxAvg) * (chartH * 0.9)
              : dotY;
          const nextDotY =
            idx < series.length - 1
              ? topPad + chartH - (series[idx + 1].avgEngagement / maxAvg) * (chartH * 0.9)
              : dotY;
          const isValley = dotY > prevDotY + 12 && dotY > nextDotY + 12;
          const labelY = isValley
            ? Math.max(12, Math.min(y, dotY) - 18)
            : Math.abs(y - dotY) < 18
              ? Math.max(12, Math.min(y, dotY) - 10)
              : Math.max(12, y - 7);
          const isMainPhase = s.month >= '2026-07';

          return (
            <text
              key={`lbl-${s.month}`}
              x={cx}
              y={labelY}
              textAnchor="middle"
              fill={isMainPhase ? '#FDE68A' : '#CBD5E1'}
              stroke="#090e21"
              strokeWidth="4"
              paintOrder="stroke"
              strokeLinejoin="round"
              fontSize="8.5"
              fontWeight="700"
            >
              {fmtNum(s.engagement)}
            </text>
          );
        })}
      </svg>
    </div>
  );
}

function MediaFormatChart({ byMediaType, lang, fmtNum, isNormalized = true }) {
  const maxShare = Math.max(...byMediaType.map((m) => m.sharePct), 1);
  const maxSqrtAvg = Math.max(...byMediaType.map((m) => Math.sqrt(m.avgEngagement || 0)), 1);

  return (
    <div
      data-testid="chart-media-format"
      className="glass-psd-panel rounded-3xl p-5 sm:p-6 border border-white/15 flex flex-col justify-between gap-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-unbounded font-bold text-base sm:text-lg text-white">
            {lang === 'vi' ? 'Định dạng Nội dung & Hiệu suất TB' : 'Media Format Share & Avg Engagement'}
          </h3>
          <p className="text-[11px] text-zinc-400 mt-0.5">
            {lang === 'vi'
              ? 'Tỷ trọng bài viết (%) so với Tương tác trung bình / bài'
              : 'Post share (%) paired with average engagement per post'}
          </p>
        </div>
        <div className="flex items-center gap-3 text-[10.5px] text-zinc-300">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-sky-400" />
            {lang === 'vi' ? 'Tỷ trọng (%)' : 'Share (%)'}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-amber-300" />
            {lang === 'vi' ? 'TB/bài' : 'Avg/post'}
          </span>
        </div>
      </div>

      <svg
        viewBox="0 0 460 225"
        className="w-full h-auto"
        role="img"
        aria-label={lang === 'vi' ? 'Biểu đồ phân bổ định dạng nội dung' : 'Media format distribution chart'}
      >
        {byMediaType.map((m, idx) => {
          const rowY = 14 + idx * 41;
          const trackX = 70;
          const trackW = 216;
          const shareW = Math.max(4, (m.sharePct / maxShare) * trackW);
          const avgW = Math.max(6, (Math.sqrt(m.avgEngagement || 0) / maxSqrtAvg) * trackW);

          return (
            <g key={m.mediaType}>
              <text
                x="4"
                y={rowY + 12}
                fill="#FFFFFF"
                fontSize="11.5"
                fontWeight="700"
              >
                {m.mediaType}
              </text>
              <text
                x="4"
                y={rowY + 25}
                fill="#A1A1AA"
                fontSize="9.5"
              >
                {m.posts} {lang === 'vi' ? 'bài' : 'posts'}
              </text>

              {/* Share % bar */}
              <rect
                x={trackX}
                y={rowY + 3}
                width={trackW}
                height="9"
                rx="4.5"
                fill="rgba(255,255,255,0.08)"
              />
              <rect
                x={trackX}
                y={rowY + 3}
                width={shareW}
                height="9"
                rx="4.5"
                fill="#38BDF8"
              />
              <text
                x={trackX + trackW + 8}
                y={rowY + 11}
                fill="#E0F2FE"
                fontSize="10"
                fontWeight="700"
              >
                {m.sharePct}% ({fmtNum(m.engagement)})
              </text>

              {/* Avg engagement bar (sqrt-scaled for outlier readability) */}
              <rect
                x={trackX}
                y={rowY + 17}
                width={trackW}
                height="9"
                rx="4.5"
                fill="rgba(255,255,255,0.08)"
              />
              <rect
                x={trackX}
                y={rowY + 17}
                width={avgW}
                height="9"
                rx="4.5"
                fill={m.mediaType === 'Text' ? '#EB0028' : '#FBBF24'}
              />
              <text
                x={trackX + trackW + 8}
                y={rowY + 25}
                fill="#FDE68A"
                fontSize="10"
                fontWeight="600"
              >
                {fmtNum(m.avgEngagement)}/{lang === 'vi' ? 'bài' : 'post'}
                {m.videoViews != null ? ` • ${fmtNum(m.videoViews)} views` : ''}
              </text>
            </g>
          );
        })}
      </svg>

      <p className="text-[11px] text-zinc-400">
        {isNormalized
          ? lang === 'vi'
            ? '* Thanh TB/bài dùng thang căn bậc hai; toàn bộ thông số tính theo Năm sự kiện và đã loại trừ bài hỗ trợ truyền thông (HTTT) & 2 bài ngoại lệ tương tác đột biến.'
            : '* Avg/post bar uses a square-root scale; all statistics follow Event Seasons and exclude media-support (HTTT) & 2 disproportionate outlier posts.'
          : lang === 'vi'
            ? '* Thanh TB/bài dùng thang căn bậc hai; chế độ Toàn bộ tính cả bài tương tác đột biến & HTTT thuộc hệ sinh thái TEDx (chỉ loại HTTT thương mại bên ngoài).'
            : '* Avg/post bar uses a square-root scale; All-Ecosystem mode includes outlier posts & TEDx-ecosystem HTTT posts (excluding external commercial HTTT).'}
      </p>
    </div>
  );
}

function getInitialInsights() {
  const live = typeof window !== 'undefined' ? window.__TEDX_BOOTSTRAP__?.insights : null;
  return live?.overviewStats && Array.isArray(live?.milestones) && Array.isArray(live?.highlights)
    ? live
    : defaultInsightsData;
}

export default function FanpageInsightsSection() {
  const { lang } = useLanguage();
  const [insightsData, setInsightsData] = useState(getInitialInsights);
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'charts' | 'milestones' | 'highlights'
  const [statsMode, setStatsMode] = useState('normalized'); // 'normalized' | 'allEcosystem'
  const [syncWindowState, setSyncWindowState] = useState(() => getInsightsSyncWindowState());

  useEffect(() => {
    let active = true;
    if (typeof fetch !== 'function') return undefined;

    const loadInsights = () => {
      fetch('/api/fanpage-insights', { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (
            active &&
            data?.overviewStats &&
            Array.isArray(data?.milestones) &&
            Array.isArray(data?.highlights)
          ) {
            setInsightsData(data);
          }
        })
        .catch(() => {});
    };

    let pollTimer = null;
    let windowTriggerTimer = null;

    const scheduleSyncLoop = () => {
      if (!active) return;
      if (pollTimer) clearInterval(pollTimer);
      if (windowTriggerTimer) clearTimeout(windowTriggerTimer);

      const state = getInsightsSyncWindowState();
      setSyncWindowState(state);

      if (state.isPreUpdateWindow) {
        loadInsights();
        // Fast real-time polling every 15s during [T-5m, T+2m]
        pollTimer = setInterval(() => {
          const nextState = getInsightsSyncWindowState();
          setSyncWindowState(nextState);
          loadInsights();
          if (!nextState.isPreUpdateWindow) {
            scheduleSyncLoop();
          }
        }, 15 * 1000);
      } else {
        // Background poll every 5m + exact wake-up at T-5m (03:55 / 11:55 / 19:55 UTC+7)
        pollTimer = setInterval(loadInsights, 5 * 60 * 1000);
        const wakeDelay = Math.min(state.msUntilNextWindow, 24 * 60 * 60 * 1000);
        windowTriggerTimer = setTimeout(scheduleSyncLoop, wakeDelay + 250);
      }
    };

    const handleWake = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      loadInsights();
      scheduleSyncLoop();
    };

    loadInsights();
    scheduleSyncLoop();
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleWake);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', handleWake);
    }

    return () => {
      active = false;
      if (pollTimer) clearInterval(pollTimer);
      if (windowTriggerTimer) clearTimeout(windowTriggerTimer);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleWake);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', handleWake);
      }
    };
  }, []);

  const { metadata, overviewStats, milestones, highlights } = insightsData;
  const statsModes = insightsData?.statsModes || null;
  const activeModePayload =
    statsMode === 'allEcosystem' && statsModes?.allEcosystem
      ? statsModes.allEcosystem
      : statsModes?.normalized || null;
  const activeOverview =
    statsMode === 'allEcosystem' && statsModes?.allEcosystem?.overviewStats
      ? statsModes.allEcosystem.overviewStats
      : overviewStats;
  const activeScopeSummary = activeModePayload?.scopeSummary?.[lang] || metadata.accessSummary[lang];
  const activeDelta = statsMode === 'allEcosystem' ? activeModePayload?.deltaFromNormalized || null : null;

  const fmtNum = (n) => Number(n || 0).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US');
  const fmtSignedDelta = (n, unit = '') => {
    const num = Number(n || 0);
    if (num === 0) return null;
    return `${num > 0 ? '+' : ''}${fmtNum(num)}${unit ? ` ${unit}` : ''}`;
  };

  const kpis = [
    {
      id: 'posts',
      icon: Layers,
      accent: 'text-[#EB0028]',
      label: lang === 'vi' ? 'Tổng bài viết công khai' : 'Total Public Posts',
      value: fmtNum(activeOverview.totalPosts),
      delta: activeDelta ? fmtSignedDelta(activeDelta.posts, lang === 'vi' ? 'bài' : 'posts') : null,
      sub:
        lang === 'vi'
          ? `${metadata.dateRange.earliestDate} → ${metadata.dateRange.latestDate} (${fmtNum(metadata.followersCount)} người theo dõi)`
          : `${metadata.dateRange.earliestDate} → ${metadata.dateRange.latestDate} (${fmtNum(metadata.followersCount)} followers)`,
    },
    {
      id: 'engagement',
      icon: TrendingUp,
      accent: 'text-sky-300',
      label: lang === 'vi' ? 'Tổng tương tác' : 'Total Engagement',
      value: fmtNum(activeOverview.totalEngagement),
      delta: activeDelta ? fmtSignedDelta(activeDelta.engagement) : null,
      sub:
        lang === 'vi'
          ? `TB ${fmtNum(activeOverview.avgEngagementPerPost)} / bài • Trung vị ${fmtNum(activeOverview.medianEngagement)}`
          : `Avg ${fmtNum(activeOverview.avgEngagementPerPost)} / post • Median ${fmtNum(activeOverview.medianEngagement)}`,
    },
    {
      id: 'reactions',
      icon: Heart,
      accent: 'text-rose-400',
      label: lang === 'vi' ? 'Cảm xúc & Thảo luận' : 'Reactions & Discussion',
      value: fmtNum(activeOverview.totalReactions),
      delta: activeDelta ? fmtSignedDelta(activeDelta.reactions) : null,
      sub:
        lang === 'vi'
          ? `${fmtNum(activeOverview.totalComments)} bình luận • ${fmtNum(activeOverview.totalShares)} chia sẻ`
          : `${fmtNum(activeOverview.totalComments)} comments • ${fmtNum(activeOverview.totalShares)} shares`,
    },
    {
      id: 'video',
      icon: PlayCircle,
      accent: 'text-amber-300',
      label: lang === 'vi' ? 'Lượt xem Video & Reels' : 'Video & Reel Views',
      value: fmtNum(activeOverview.totalVideoViews),
      delta: activeDelta ? fmtSignedDelta(activeDelta.videoViews) : null,
      sub:
        lang === 'vi'
          ? `${activeOverview.videoPostCount} video/reels • ${fmtNum(activeOverview.totalPlayCount)} lượt phát`
          : `${activeOverview.videoPostCount} videos/reels • ${fmtNum(activeOverview.totalPlayCount)} plays`,
    },
  ];

  const showCharts = activeTab === 'all' || activeTab === 'charts';
  const showMilestones = activeTab === 'all' || activeTab === 'milestones';
  const showHighlights = activeTab === 'all' || activeTab === 'highlights';

  const spotlightHighlight = highlights[0] || null;
  const compactHighlights = highlights.slice(1, 5);
  const syncedVnLabel = formatVnTimestamp(metadata?.scrapedAtUtc);

  return (
    <section
      id="phan-tich-fanpage"
      data-testid="fanpage-insights-section"
      className="py-12 sm:py-16 px-4 sm:px-8 max-w-7xl mx-auto scroll-mt-28 font-manrope"
    >
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 mb-8 sm:mb-10">
        <div className="space-y-3 max-w-3xl">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/20 text-xs font-unbounded tracking-wider text-amber-300 uppercase">
              <BarChart3 className="w-3.5 h-3.5 text-[#EB0028]" />
              <span>
                {lang === 'vi'
                  ? 'THỐNG KÊ, CỘT MỐC & NỘI DUNG ĐẶC SẮC'
                  : 'ANALYTICS, MILESTONES & HIGHLIGHTS'}
              </span>
            </div>
            <div
              data-testid="insights-sync-schedule"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-400/25 text-[11px] font-semibold text-emerald-200"
            >
              <Clock className={`w-3.5 h-3.5 text-emerald-300 ${syncWindowState.isPreUpdateWindow ? 'animate-pulse' : ''}`} />
              <span>
                {lang === 'vi'
                  ? `Tự động cập nhật 05:30 · 13:30 · 21:30${syncedVnLabel ? ` • Gần nhất: ${syncedVnLabel}` : ''}${syncWindowState.isPreUpdateWindow ? ` • Đang đồng bộ kỳ ${syncWindowState.targetLabel}...` : ''}`
                  : `Auto-sync 05:30 · 13:30 · 21:30 (UTC+7)${syncedVnLabel ? ` • Last: ${syncedVnLabel}` : ''}${syncWindowState.isPreUpdateWindow ? ` • Syncing ${syncWindowState.targetLabel} cycle...` : ''}`}
              </span>
            </div>
          </div>
          <h2 className="font-unbounded font-black text-2xl sm:text-3xl lg:text-4xl text-white tracking-tight leading-tight">
            {lang === 'vi' ? (
              <>
                Toàn cảnh Fanpage <span className="whitespace-nowrap">TEDx NEU</span>{' '}
                <span className="whitespace-nowrap">(2022 – 2026)</span>
              </>
            ) : (
              <>
                <span className="whitespace-nowrap">TEDx NEU</span> Fanpage Overview{' '}
                <span className="whitespace-nowrap">(2022 – 2026)</span>
              </>
            )}
          </h2>
          <p data-testid="insights-scope-summary" className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
            {activeScopeSummary}
          </p>
        </div>

        {/* Mode Switcher + Filter Pills */}
        <div className="flex flex-col items-start lg:items-end gap-2.5 shrink-0">
          {statsModes && (
            <div
              data-testid="insights-stats-mode-switcher"
              role="group"
              aria-label={lang === 'vi' ? 'Chế độ thống kê' : 'Statistics mode'}
              className="inline-flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-white/6 border border-white/15"
            >
              <button
                type="button"
                data-testid="stats-mode-all-ecosystem"
                onClick={() => setStatsMode('allEcosystem')}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-unbounded font-bold transition-all cursor-pointer ${
                  statsMode === 'allEcosystem'
                    ? 'bg-amber-500/25 text-amber-200 border border-amber-400/40 shadow'
                    : 'text-zinc-300 hover:text-white border border-transparent'
                }`}
              >
                {lang === 'vi' ? 'Mode 1 · Toàn bộ TEDx & Hệ sinh thái' : 'Mode 1 · All TEDx & Ecosystem'}
              </button>
              <button
                type="button"
                data-testid="stats-mode-normalized"
                onClick={() => setStatsMode('normalized')}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-unbounded font-bold transition-all cursor-pointer ${
                  statsMode === 'normalized'
                    ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/40 shadow'
                    : 'text-zinc-300 hover:text-white border border-transparent'
                }`}
              >
                {lang === 'vi' ? 'Mode 2 · Chuẩn hóa' : 'Mode 2 · Normalized'}
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'all', vi: 'Tất cả', en: 'All Insights' },
              { id: 'charts', vi: 'Biểu đồ', en: 'Charts' },
              { id: 'milestones', vi: 'Cột mốc lịch sử', en: 'Milestones' },
              { id: 'highlights', vi: 'Nội dung đặc sắc', en: 'Highlights' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-unbounded font-bold transition-all border cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-[#EB0028] text-white border-[#EB0028] shadow-lg'
                    : 'bg-white/8 text-zinc-300 border-white/15 hover:text-white hover:bg-white/15'
                }`}
              >
                {lang === 'vi' ? tab.vi : tab.en}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5 mb-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.id}
              className="glass-psd-panel rounded-2xl p-5 border border-white/15 space-y-2 shadow-xl"
            >
              <div className="flex items-center justify-between gap-2 text-xs font-unbounded text-zinc-300">
                <span>{kpi.label}</span>
                <Icon className={`w-4 h-4 ${kpi.accent} shrink-0`} />
              </div>
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="font-unbounded font-black text-2xl sm:text-3xl text-white">
                  {kpi.value}
                </span>
                {kpi.delta && (
                  <span
                    data-testid={`kpi-delta-${kpi.id}`}
                    className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/30 text-amber-200"
                  >
                    {kpi.delta}
                  </span>
                )}
              </div>
              <p className="text-[11px] sm:text-xs text-zinc-400 leading-snug">{kpi.sub}</p>
            </div>
          );
        })}
      </div>

      {activeDelta && (
        <div
          data-testid="insights-mode1-outlier-note"
          className="mb-8 px-4 py-2.5 rounded-2xl bg-amber-500/10 border border-amber-400/25 text-xs text-amber-100/90 leading-relaxed"
        >
          {lang === 'vi'
            ? `Chênh lệch so với Mode 2: +${fmtNum(activeDelta.posts)} bài (+${fmtNum(activeDelta.engagement)} tương tác, TB ${activeDelta.avgEngagementPerPost >= 0 ? '+' : ''}${fmtNum(activeDelta.avgEngagementPerPost)}/bài). Lưu ý: 2 bài ngoại lệ đẩy mạnh Haha (+${fmtNum(activeDelta.haha)}) và Buồn (+${fmtNum(activeDelta.sad)}).`
            : `Delta vs. Mode 2: +${fmtNum(activeDelta.posts)} posts (+${fmtNum(activeDelta.engagement)} engagements, Avg ${activeDelta.avgEngagementPerPost >= 0 ? '+' : ''}${fmtNum(activeDelta.avgEngagementPerPost)}/post). Note: the 2 outlier posts add +${fmtNum(activeDelta.haha)} Haha and +${fmtNum(activeDelta.sad)} Sad.`}
        </div>
      )}
      {!activeDelta && <div className="mb-4" />}

      {/* 4 Interactive SVG Charts Grid */}
      {showCharts && (
        <div data-testid="fanpage-charts-grid" className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-10">
          <ReactionDonutChart
            breakdown={activeOverview.reactionBreakdown}
            lang={lang}
            fmtNum={fmtNum}
          />
          <YearlyStackedChart
            byEventYear={activeOverview.byEventYear}
            byYear={activeOverview.byYear}
            lang={lang}
            fmtNum={fmtNum}
          />
          <Monthly2026Chart
            monthlySeason5={activeOverview.monthlySeason5}
            monthly2026={activeOverview.monthly2026}
            lang={lang}
            fmtNum={fmtNum}
          />
          <MediaFormatChart byMediaType={activeOverview.byMediaType} lang={lang} fmtNum={fmtNum} isNormalized={statsMode !== 'allEcosystem'} />
        </div>
      )}

      {/* Historical Milestones: Connected Vertical Bullet Timeline Graphic */}
      {showMilestones && (
        <div data-testid="fanpage-milestones-list" className="mb-12 space-y-6">
          <div className="flex items-center gap-2.5">
            <CalendarRange className="w-5 h-5 text-[#EB0028]" />
            <h3 className="font-unbounded font-black text-xl sm:text-2xl text-white">
              {lang === 'vi' ? 'Cột mốc lịch sử đáng chú ý' : 'Key Historical Milestones'}
            </h3>
          </div>

          <div className="relative pl-9 sm:pl-12 space-y-6">
            {/* Continuous vertical timeline spine */}
            <div
              aria-hidden="true"
              className="absolute left-[13px] sm:left-[19px] top-3 bottom-3 w-[2px] rounded-full bg-gradient-to-b from-zinc-500/70 via-[#EB0028] to-amber-300"
            />

            {milestones.map((ms, idx) => {
              const isLatest = idx === milestones.length - 1;
              return (
                <div
                  key={ms.id}
                  data-testid="milestone-bullet-item"
                  data-milestone-id={ms.id}
                  className="relative group"
                >
                  {/* Bullet node pinned on the vertical spine */}
                  <div
                    data-testid="milestone-bullet-node"
                    aria-hidden="true"
                    className={`absolute -left-9 sm:-left-12 top-5 w-7 h-7 sm:w-9 sm:h-9 rounded-full flex items-center justify-center border-2 transition-transform group-hover:scale-110 ${
                      isLatest
                        ? 'bg-[#EB0028] border-amber-300 shadow-[0_0_20px_rgba(235,0,40,0.65)]'
                        : 'bg-[#070d24] border-[#EB0028] shadow-[0_0_12px_rgba(235,0,40,0.35)]'
                    }`}
                  >
                    <span className="font-unbounded font-black text-[10px] sm:text-xs text-white">
                      {idx + 1}
                    </span>
                  </div>

                  {/* Horizontal connector tick */}
                  <div
                    aria-hidden="true"
                    className="hidden sm:block absolute -left-3 top-9 w-3 h-[2px] bg-[#EB0028]/60"
                  />

                  <div className="glass-psd-panel rounded-2xl p-5 sm:p-6 border border-white/20 hover:border-white/35 transition-all flex flex-col gap-3.5 shadow-xl">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`px-3 py-1 rounded-full border font-unbounded font-bold text-[10.5px] ${
                          isLatest
                            ? 'bg-[#EB0028]/25 border-[#EB0028]/60 text-red-100'
                            : 'bg-white/10 border-white/20 text-amber-200'
                        }`}
                      >
                        {ms.dateLabel[lang]}
                      </span>
                      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                        <span className="text-amber-300">
                          {ms.stats.posts} {lang === 'vi' ? 'bài' : 'posts'}
                        </span>
                        <span className="text-zinc-500">•</span>
                        <span className="text-white">
                          {fmtNum(ms.stats.engagement)} {lang === 'vi' ? 'tương tác' : 'eng.'}
                        </span>
                        <span className="text-zinc-400">
                          ({fmtNum(ms.stats.avgEngagement)}/{lang === 'vi' ? 'bài' : 'post'})
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <h4 className="font-unbounded font-bold text-base sm:text-lg text-white leading-snug">
                        {ms.title[lang]}
                      </h4>
                      <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                        {ms.summary[lang]}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-400">
                        <span className="text-zinc-300">
                          {lang === 'vi' ? 'Bài neo:' : 'Anchor:'}{' '}
                          <strong className="text-white">{ms.anchorPost.date}</strong>
                        </span>
                        <span className="inline-flex items-center gap-1 text-rose-300">
                          <Heart className="w-3 h-3" />
                          {fmtNum(ms.anchorPost.reactions)}
                        </span>
                        <span className="inline-flex items-center gap-1 text-sky-300">
                          <MessageSquare className="w-3 h-3" />
                          {fmtNum(ms.anchorPost.comments)}
                        </span>
                        <span className="inline-flex items-center gap-1 text-amber-300">
                          <Share2 className="w-3 h-3" />
                          {fmtNum(ms.anchorPost.shares)}
                        </span>
                      </div>
                      <a
                        href={ms.anchorPost.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-unbounded font-bold text-[#F0DCC0] hover:text-white shrink-0"
                      >
                        <span>{lang === 'vi' ? 'Xem bài viết' : 'View post'}</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Curated Highlights: Spotlight 1 + 4 Layout (Official Phase 26/7/2026 - Present) */}
      {showHighlights && (
        <div data-testid="fanpage-highlights-list" className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Award className="w-5 h-5 text-amber-300 shrink-0" />
              <h3 className="font-unbounded font-black text-lg sm:text-xl lg:text-2xl text-white leading-snug">
                {lang === 'vi' ? (
                  <>
                    Nội dung đặc sắc giai đoạn chính thức{' '}
                    <span className="whitespace-nowrap">(26/7/2026 – nay)</span>
                  </>
                ) : (
                  <>
                    Standout Highlights — Official Phase{' '}
                    <span className="whitespace-nowrap">(Jul 26, 2026 – Present)</span>
                  </>
                )}
              </h3>
            </div>
            <span className="text-xs text-zinc-400 sm:whitespace-nowrap shrink-0">
              {lang === 'vi'
                ? 'Tuyển chọn nội dung sáng tạo APORIA'
                : 'Curated APORIA creative stories'}
            </span>
          </div>

          {/* Flagship Spotlight #1 */}
          {spotlightHighlight && (
            <div
              data-testid="highlight-spotlight-card"
              className="relative overflow-hidden rounded-3xl p-6 sm:p-8 border border-amber-300/35 bg-gradient-to-br from-[#190a14]/95 via-[#0b122b]/95 to-[#050715]/95 shadow-2xl"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-[#EB0028]/20 blur-3xl"
              />
              <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                <div className="lg:col-span-8 space-y-3.5">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EB0028] text-white font-unbounded font-bold uppercase tracking-wider">
                      <Flame className="w-3.5 h-3.5" />
                      <span>{lang === 'vi' ? 'TIÊU ĐIỂM #1' : 'FLAGSHIP #1'}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-400/15 border border-amber-300/35 text-amber-200 font-bold">
                      <Sparkles className="w-3 h-3" />
                      <span>{spotlightHighlight.category[lang]}</span>
                    </span>
                    <span className="text-zinc-300 font-semibold">{spotlightHighlight.date}</span>
                  </div>

                  <h4 className="font-unbounded font-black text-xl sm:text-2xl lg:text-3xl text-white leading-tight">
                    {spotlightHighlight.title[lang]}
                  </h4>

                  <p className="text-xs sm:text-sm text-zinc-200 leading-relaxed">
                    {spotlightHighlight.reason[lang]}
                  </p>

                  {spotlightHighlight.excerpt?.[lang] && (
                    <blockquote className="pl-3.5 border-l-2 border-[#EB0028]/70 text-xs text-zinc-400 italic">
                      “{spotlightHighlight.excerpt[lang]}”
                    </blockquote>
                  )}
                </div>

                <div className="lg:col-span-4 flex flex-col gap-3">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-2xl bg-white/8 border border-white/15 p-3">
                      <div className="text-[10px] font-unbounded text-zinc-400 uppercase">
                        {lang === 'vi' ? 'Tổng tương tác' : 'Total Eng.'}
                      </div>
                      <div className="font-unbounded font-black text-xl text-amber-300 mt-0.5">
                        {fmtNum(spotlightHighlight.metrics.totalEngagement)}
                      </div>
                    </div>
                    <div className="rounded-2xl bg-white/8 border border-white/15 p-3">
                      <div className="text-[10px] font-unbounded text-zinc-400 uppercase">
                        {lang === 'vi' ? 'Cảm xúc' : 'Reactions'}
                      </div>
                      <div className="font-unbounded font-black text-xl text-rose-300 mt-0.5">
                        {fmtNum(spotlightHighlight.metrics.reactions)}
                      </div>
                    </div>
                    <div className="rounded-2xl bg-white/8 border border-white/15 p-3">
                      <div className="text-[10px] font-unbounded text-zinc-400 uppercase">
                        {lang === 'vi' ? 'Bình luận' : 'Comments'}
                      </div>
                      <div className="font-unbounded font-black text-xl text-sky-300 mt-0.5">
                        {fmtNum(spotlightHighlight.metrics.comments)}
                      </div>
                    </div>
                    <div className="rounded-2xl bg-white/8 border border-white/15 p-3">
                      <div className="text-[10px] font-unbounded text-zinc-400 uppercase">
                        {lang === 'vi' ? 'Chia sẻ' : 'Shares'}
                      </div>
                      <div className="font-unbounded font-black text-xl text-white mt-0.5">
                        {fmtNum(spotlightHighlight.metrics.shares)}
                      </div>
                    </div>
                  </div>

                  <a
                    href={spotlightHighlight.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 w-full px-4 py-3 rounded-2xl bg-[#EB0028] hover:bg-[#c80022] text-white font-unbounded font-bold text-xs transition-colors shadow-lg"
                  >
                    <span>{lang === 'vi' ? 'Đọc bài viết tiêu biểu' : 'Open Flagship Post'}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            </div>
          )}

          {/* 4 Compact Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
            {compactHighlights.map((hl) => (
              <div
                key={hl.id}
                data-testid="highlight-compact-card"
                className="glass-psd-panel rounded-2xl p-5 border border-white/20 flex flex-col justify-between gap-4 hover:border-amber-300/45 transition-all"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sky-500/20 border border-sky-400/40 text-sky-200 font-bold">
                      <Sparkles className="w-3 h-3" />
                      <span>{hl.category[lang]}</span>
                    </span>
                    <div className="flex items-center gap-2 text-zinc-400">
                      {hl.mediaType && (
                        <span className="px-2 py-0.5 rounded-md bg-white/8 border border-white/10 text-[10px] font-semibold text-zinc-300">
                          {hl.mediaType}
                        </span>
                      )}
                      <span>{hl.date}</span>
                    </div>
                  </div>
                  <h4 className="font-unbounded font-bold text-sm sm:text-base text-white leading-snug">
                    {hl.title[lang]}
                  </h4>
                  <p className="text-xs text-zinc-300 leading-relaxed">{hl.reason[lang]}</p>
                </div>

                <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-300">
                    <span className="inline-flex items-center gap-1 font-bold text-[#F0DCC0]">
                      <Heart className="w-3 h-3 text-[#EB0028]" />
                      {fmtNum(hl.metrics.totalEngagement)} {lang === 'vi' ? 'tương tác' : 'eng.'}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MessageSquare className="w-3 h-3 text-sky-300" />
                      {fmtNum(hl.metrics.comments)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Share2 className="w-3 h-3 text-amber-300" />
                      {fmtNum(hl.metrics.shares)}
                    </span>
                    {hl.metrics.videoViews != null && (
                      <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                        <PlayCircle className="w-3 h-3" />
                        {fmtNum(hl.metrics.videoViews)} views
                      </span>
                    )}
                  </div>
                  <a
                    href={hl.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-unbounded font-bold text-[#F0DCC0] hover:text-white transition-colors shrink-0"
                  >
                    <span>{lang === 'vi' ? 'Đọc trên Facebook' : 'Open on Facebook'}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
