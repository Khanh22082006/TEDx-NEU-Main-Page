import React, { useState } from 'react';
import { ArrowRight, MapPin, Navigation } from 'lucide-react';
import { slidesContent } from '../../data/slidesContent';
import { ambientPlayer } from '../../utils/ambientAudio';
import { useSlideEntrance } from '../../hooks/useSlideEntrance';
import ResilientPicture from '../common/ResilientPicture';
import { useLanguage } from '../../context/LanguageContext';

function renderStationSvgShape(st, isHighlighted) {
  const stroke = isHighlighted ? '#FFF9F1' : 'rgba(255, 255, 255, 0.78)';
  const strokeWidth = isHighlighted ? 4 : 2.5;

  if (st.shape === 'circle') {
    const { cx, cy, r } = st.svg;
    return (
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="url(#station-grad-radial)"
        stroke={stroke}
        strokeWidth={strokeWidth}
        filter="url(#station-shadow)"
      />
    );
  }

  if (st.shape === 'oval-vertical' || st.shape === 'oval-horizontal') {
    const { cx, cy, rx, ry } = st.svg;
    const fill = st.shape === 'oval-vertical' ? 'url(#station-grad-v)' : 'url(#station-grad-h)';
    return (
      <ellipse
        cx={cx}
        cy={cy}
        rx={rx}
        ry={ry}
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
        filter="url(#station-shadow)"
      />
    );
  }

  const { x, y, width, height, rx } = st.svg;
  return (
    <rect
      x={x}
      y={y}
      width={width}
      height={height}
      rx={rx}
      fill="url(#station-grad-h)"
      stroke={stroke}
      strokeWidth={strokeWidth}
      filter="url(#station-shadow)"
    />
  );
}

function renderStationSvgLabel(st) {
  const textStyle = {
    textShadow: '0 1px 2px rgba(253, 225, 225, 0.65)',
  };

  if (st.id === 'check-in') {
    return (
      <text
        x={st.svg.cx}
        y={st.svg.cy}
        fill="#8A0810"
        fontSize="16"
        textAnchor="middle"
        dominantBaseline="central"
        className="font-unbounded font-extrabold"
        style={textStyle}
      >
        <tspan x={st.svg.cx} dy="-0.6em">Check</tspan>
        <tspan x={st.svg.cx} dy="1.2em">in</tspan>
      </text>
    );
  }

  if (st.id === 'lay-kinh') {
    return (
      <text
        x={st.svg.cx}
        y={st.svg.cy}
        fill="#8A0810"
        fontSize="15"
        textAnchor="middle"
        dominantBaseline="central"
        className="font-unbounded font-extrabold"
        style={textStyle}
      >
        <tspan x={st.svg.cx} dy="-0.6em">Lấy</tspan>
        <tspan x={st.svg.cx} dy="1.2em">kính</tspan>
      </text>
    );
  }

  if (st.id === 'check-out') {
    return (
      <text
        x={st.svg.cx}
        y={st.svg.cy}
        fill="#8A0810"
        fontSize="17"
        textAnchor="middle"
        dominantBaseline="central"
        className="font-unbounded font-extrabold"
        style={textStyle}
      >
        <tspan x={st.svg.cx} dy="-0.6em">Check</tspan>
        <tspan x={st.svg.cx} dy="1.2em">out</tspan>
      </text>
    );
  }

  if (st.id === 'ran-sinh') {
    return (
      <text
        x={st.svg.cx}
        y={st.svg.cy}
        fill="#8A0810"
        fontSize="20"
        textAnchor="middle"
        dominantBaseline="central"
        className="font-unbounded font-extrabold"
        style={textStyle}
      >
        <tspan x={st.svg.cx} dy="-0.6em">Rạn</tspan>
        <tspan x={st.svg.cx} dy="1.2em">Sinh</tspan>
      </text>
    );
  }

  if (st.id === 'giao-ranh') {
    const cx = st.svg.x + st.svg.width / 2;
    const cy = st.svg.y + st.svg.height / 2;
    return (
      <text
        x={cx}
        y={cy}
        fill="#8A0810"
        fontSize="19"
        textAnchor="middle"
        dominantBaseline="central"
        transform={`rotate(-90 ${cx} ${cy})`}
        className="font-unbounded font-extrabold tracking-wide"
        style={textStyle}
      >
        {st.name}
      </text>
    );
  }

  const cx = st.svg.cx !== undefined ? st.svg.cx : st.svg.x + st.svg.width / 2;
  const cy = st.svg.cy !== undefined ? st.svg.cy : st.svg.y + st.svg.height / 2;
  const fontSize = st.id === 'tinh-kham' ? 21 : st.id === 'tra-kinh' ? 15 : 18;

  return (
    <text
      x={cx}
      y={cy}
      fill="#8A0810"
      fontSize={fontSize}
      textAnchor="middle"
      dominantBaseline="central"
      className="font-unbounded font-extrabold"
      style={textStyle}
    >
      {st.name}
    </text>
  );
}

function renderLegendSwatch(type) {
  switch (type) {
    case 'station':
      return (
        <svg viewBox="0 0 56 28" className="w-10 h-5 shrink-0" aria-hidden="true">
          <rect x="3" y="3" width="50" height="22" rx="7" fill="url(#mobile-station-swatch)" stroke="rgba(255,255,255,0.75)" strokeWidth="2" />
        </svg>
      );
    case 'checkpoint':
      return (
        <svg viewBox="0 0 56 28" className="w-10 h-5 shrink-0" aria-hidden="true">
          <ellipse cx="28" cy="14" rx="24" ry="11" fill="url(#mobile-station-swatch)" stroke="rgba(255,255,255,0.75)" strokeWidth="2" />
        </svg>
      );
    case 'queue':
      return (
        <svg viewBox="0 0 56 28" className="w-10 h-5 shrink-0" aria-hidden="true">
          <line x1="8" y1="14" x2="48" y2="14" stroke="#FACC15" strokeWidth="12" strokeLinecap="round" />
          <text x="12" y="14" fill="#18181B" fontSize="10" fontWeight="900" dominantBaseline="central">X</text>
          <path d="M 22 14 L 42 14 M 37 10 L 43 14 L 37 18" fill="none" stroke="#18181B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'route':
      return (
        <svg viewBox="0 0 56 28" className="w-10 h-5 shrink-0" aria-hidden="true">
          <circle cx="13" cy="14" r="9" fill="#FFE4DB" stroke="#FFF9F1" strokeWidth="1.5" />
          <text x="13" y="14" fill="#8A0810" fontSize="10" fontWeight="800" textAnchor="middle" dominantBaseline="central">1</text>
          <path d="M 26 14 L 48 14 M 41 9 L 49 14 L 41 19" fill="none" stroke="#FFA372" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'boundary':
    default:
      return (
        <svg viewBox="0 0 56 28" className="w-10 h-5 shrink-0" aria-hidden="true">
          <line x1="6" y1="14" x2="50" y2="14" stroke="#38BDF8" strokeWidth="3.5" strokeDasharray="8 5" strokeLinecap="round" />
        </svg>
      );
  }
}

export default function Slide02FloorPlan() {
  const { lang } = useLanguage();
  const { floorPlan } = slidesContent;
  const routes = floorPlan.routes || floorPlan.nodes || [];
  const [activeTargetId, setActiveTargetId] = useState(null);
  const { ref: sectionRef, isInView, shouldAnimate } = useSlideEntrance({
    threshold: 0.14,
  });

  const revealUp = (delayClass = '') =>
    shouldAnimate ? `slide-reveal-up ${delayClass}` : isInView ? '' : 'slide-reveal-idle';
  const revealScale = (delayClass = '') =>
    shouldAnimate ? `slide-reveal-scale ${delayClass}` : isInView ? '' : 'slide-reveal-idle';

  const handleScrollTo = (targetSection) => {
    if (!targetSection) return;
    const targetEl = document.querySelector(targetSection);
    if (!targetEl) return;
    const header = document.querySelector('header');
    const headerHeight = header ? header.getBoundingClientRect().height : 0;
    const targetY = targetEl.getBoundingClientRect().top + window.scrollY - (headerHeight + 12);
    window.scrollTo({ top: Math.max(0, targetY), behavior: 'instant' });
    if (window.location.hash !== targetSection) {
      window.history.replaceState(null, '', targetSection);
    }
  };

  return (
    <section
      ref={sectionRef}
      id="slide-02"
      data-section="slide-02"
      data-testid="exhibition-map"
      style={{ containerType: 'inline-size' }}
      className="relative w-full h-auto psd-slide-frame psd-slide-16-9 scroll-mt-32 lg:scroll-mt-32 overflow-x-clip overflow-y-visible lg:overflow-hidden bg-[#21100D] p-0"
    >
      {/* RESPONSIVE TITLE & OFFICIAL VENUE SUBTITLE (Stacked above canvas on <1024px, positioned cleanly above glass frame on >=1024px) */}
      <div className={`relative z-20 px-3 pt-4 pb-2 bg-transparent lg:bg-none lg:p-0 lg:absolute lg:inset-x-0 lg:top-[2.2%] flex flex-col items-center gap-1 lg:gap-[0.2cqw] lg:pointer-events-none select-text ${revealUp('reveal-delay-1')}`}>
        <h2 className="font-unbounded font-black text-3d-red uppercase tracking-tight text-center leading-none text-[22px] sm:text-3xl lg:text-[length:clamp(28px,3.15cqw,60px)]">
          {lang === 'en' && floorPlan.titleEn ? floorPlan.titleEn : floorPlan.title}
        </h2>
        <p
          data-testid="floorplan-venue-subtitle"
          className="font-manrope font-bold text-white text-center tracking-normal leading-snug drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)] text-xs sm:text-sm lg:text-[length:clamp(10px,1.08cqw,20px)] max-w-[92%]"
        >
          {lang === 'en' && floorPlan.venueSubtitleEn
            ? floorPlan.venueSubtitleEn
            : floorPlan.venueSubtitle || floorPlan.subtitle}
        </p>
      </div>

      {/* 16:9 ARCHITECTURAL FLOOR PLAN CANVAS (1920:1080 across desktop & mobile) */}
      <div
        data-testid="floorplan-map-canvas"
        style={{ containerType: 'inline-size' }}
        className={`relative w-full aspect-[1920/1080] overflow-hidden ${revealScale('reveal-delay-2')}`}
      >
        {/* Layer 0: Pure Cosmic Background */}
        <ResilientPicture
          webpSrc={floorPlan.assets.bgWebp}
          pngSrc={floorPlan.assets.bgPng}
          alt="Sơ đồ triển lãm RẠN"
          pictureClassName="absolute inset-0 w-full h-full pointer-events-none select-none z-0 block"
          className="w-full h-full object-fill pointer-events-none select-none"
        />

        {/* Layer 1: Authentic Master PSD Frosted Glass Frame */}
        <div
          aria-hidden="true"
          className="glass-psd-panel pointer-events-none absolute z-[5]"
          style={{
            left: '3.33%',
            top: '18.15%',
            width: '93.33%',
            height: '78.52%',
            borderRadius: '3.44cqw',
            borderWidth: 'max(1.5px, 0.14cqw)',
          }}
        />

        {/* Layer 2: Crisp 1920x1080 Vector Architectural Floor Plan, Stations, Arrows & Legend */}
        <svg
          viewBox="0 0 1920 1080"
          className="absolute inset-0 w-full h-full z-10 pointer-events-none"
          role="img"
          aria-label="Sơ đồ mặt bằng triển lãm RẠN gồm 9 điểm chạm và 8 lộ trình tham quan"
        >
          <defs>
            <linearGradient id="station-grad-h" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#9E000F" />
              <stop offset="25.85%" stopColor="#E48983" />
              <stop offset="50%" stopColor="#FDE1E1" />
              <stop offset="71.9%" stopColor="#E48983" />
              <stop offset="100%" stopColor="#A41616" />
            </linearGradient>

            <linearGradient id="station-grad-v" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#9E000F" />
              <stop offset="18%" stopColor="#E48983" />
              <stop offset="32%" stopColor="#FDE1E1" />
              <stop offset="68%" stopColor="#FDE1E1" />
              <stop offset="82%" stopColor="#E48983" />
              <stop offset="100%" stopColor="#A41616" />
            </linearGradient>

            <radialGradient id="station-grad-radial" cx="50%" cy="46%" r="54%">
              <stop offset="0%" stopColor="#FDE1E1" />
              <stop offset="58%" stopColor="#E48983" />
              <stop offset="100%" stopColor="#A41616" />
            </radialGradient>

            <radialGradient id="badge-grad" cx="40%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#FFF9F5" />
              <stop offset="60%" stopColor="#FFE4DB" />
              <stop offset="100%" stopColor="#F4B9AE" />
            </radialGradient>

            <filter id="station-shadow" x="-15%" y="-15%" width="130%" height="140%">
              <feDropShadow dx="0" dy="3" stdDeviation="4" floodColor="#8C343F" floodOpacity="0.47" />
            </filter>

            <filter id="arrow-glow" filterUnits="userSpaceOnUse" x="0" y="0" width="1920" height="1080">
              <feDropShadow dx="0" dy="0" stdDeviation="3.5" floodColor="#FFA372" floodOpacity="0.72" />
            </filter>

            <filter id="queue-glow" filterUnits="userSpaceOnUse" x="0" y="0" width="1920" height="1080">
              <feDropShadow dx="0" dy="0" stdDeviation="5" floodColor="#FACC15" floodOpacity="0.45" />
            </filter>

            {routes.map((route) => (
              <linearGradient
                key={`grad-${route.id}`}
                id={`arrow-grad-${route.id}`}
                gradientUnits="userSpaceOnUse"
                x1={route.gradCoords.x1}
                y1={route.gradCoords.y1}
                x2={route.gradCoords.x2}
                y2={route.gradCoords.y2}
              >
                <stop offset="0%" stopColor="#FF5620" />
                <stop offset="52%" stopColor="#FFA372" />
                <stop offset="100%" stopColor="#FFF9F1" />
              </linearGradient>
            ))}

            <marker
              id="floorplan-arrow-head"
              viewBox="0 0 20 18"
              refX="15"
              refY="9"
              markerWidth="17"
              markerHeight="15"
              orient="auto"
              markerUnits="userSpaceOnUse"
            >
              <path
                d="M 3 2.5 L 16 9 L 3 15.5"
                fill="none"
                stroke="#FFF9F1"
                strokeWidth="4.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </marker>
          </defs>

          {/* Architectural Walls (Bottom, Left, Top-Left & Top-Center Exit Corridor) */}
          <g data-testid="floorplan-walls">
            <path
              d="M 136 446 L 136 976 L 1760 976"
              fill="none"
              stroke="#C47870"
              strokeWidth="15"
              strokeLinecap="square"
              strokeLinejoin="miter"
            />
            <path
              d="M 136 446 L 770 446 L 770 246"
              fill="none"
              stroke="#C47870"
              strokeWidth="15"
              strokeLinecap="square"
              strokeLinejoin="miter"
            />
            <path
              d="M 136 446 L 136 976 L 1760 976"
              fill="none"
              stroke="#E8B4AE"
              strokeWidth="1.5"
              strokeLinecap="square"
              strokeLinejoin="miter"
              opacity="0.45"
            />
            <path
              d="M 136 446 L 770 446 L 770 246"
              fill="none"
              stroke="#E8B4AE"
              strokeWidth="1.5"
              strokeLinecap="square"
              strokeLinejoin="miter"
              opacity="0.45"
            />
          </g>

          {/* Yellow S-shaped Line check-in starting at X */}
          <g data-testid="floorplan-queue-line">
            <path
              d="M 1034 902 L 1712 902 Q 1732 902 1732 882 L 1732 802 Q 1732 782 1712 782 L 1168 782 Q 1148 782 1148 762 L 1148 682 Q 1148 662 1168 662 L 1732 662"
              fill="none"
              stroke="#FACC15"
              strokeWidth="44"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.94"
              filter="url(#queue-glow)"
            />
            {/* Living Energy Flow Along Queue Line */}
            <path
              d="M 1034 902 L 1712 902 Q 1732 902 1732 882 L 1732 802 Q 1732 782 1712 782 L 1168 782 Q 1148 782 1148 762 L 1148 682 Q 1148 662 1168 662 L 1732 662"
              fill="none"
              stroke="#FFFBEB"
              strokeWidth="6"
              strokeDasharray="28 20"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.8"
              className="animate-flow-dash pointer-events-none"
            />
            <line
              x1="1064"
              y1="902"
              x2="1592"
              y2="902"
              stroke="#18181B"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <path
              d="M 1576 892 L 1594 902 L 1576 912"
              fill="none"
              stroke="#18181B"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <text
              x="1034"
              y="902"
              fill="#18181B"
              fontSize="26"
              textAnchor="middle"
              dominantBaseline="central"
              className="font-unbounded font-black"
            >
              X
            </text>
            <text
              x="1440"
              y="782"
              fill="#18181B"
              fontSize="21"
              textAnchor="middle"
              dominantBaseline="central"
              className="font-manrope font-extrabold"
            >
              Line check-in
            </text>
          </g>

          {/* Blue Dashed Hội trường A2 Divider */}
          <g data-testid="floorplan-a2-divider">
            <line
              x1="1170"
              y1="246"
              x2="1170"
              y2="620"
              stroke="#38BDF8"
              strokeWidth="4"
              strokeDasharray="12 10"
              strokeLinecap="round"
              className="animate-boundary-dash pointer-events-none"
            />
            {/* Non-zero width hit box ensuring Playwright computes non-zero bounding box */}
            <rect
              x="1166"
              y="246"
              width="8"
              height="374"
              fill="none"
              stroke="none"
              pointerEvents="none"
            />
          </g>

          {/* Hội trường A2 Label */}
          <g data-testid="floorplan-hall-a2">
            <rect
              x="1368"
              y="554"
              width="280"
              height="52"
              rx="16"
              fill="rgba(56, 189, 248, 0.14)"
              stroke="rgba(125, 211, 252, 0.55)"
              strokeWidth="2"
            />
            <text
              x="1508"
              y="580"
              fill="#E0F2FE"
              fontSize="22"
              textAnchor="middle"
              dominantBaseline="central"
              className="font-unbounded font-bold"
              style={{ filter: 'drop-shadow(0 0 8px rgba(56,189,248,0.45))' }}
            >
              {lang === 'en' ? 'Hall A2' : 'Hội trường A2'}
            </text>
          </g>

          {/* Synchronized BẢNG CHÚ THÍCH in Open Upper-Right Space (Strictly 1 element with data-testid="floorplan-legend") */}
          <g data-testid="floorplan-legend">
            <rect
              x="1216"
              y="240"
              width="584"
              height="280"
              rx="24"
              fill="rgba(255, 255, 255, 0.08)"
              stroke="rgba(255, 255, 255, 0.45)"
              strokeWidth="2"
            />
            <text
              x="1508"
              y="274"
              fill="#FDE68A"
              fontSize="18"
              textAnchor="middle"
              dominantBaseline="central"
              className="font-unbounded font-extrabold tracking-wide"
            >
              {lang === 'en' && floorPlan.legendHeaderEn ? floorPlan.legendHeaderEn : floorPlan.legendHeader}
            </text>

            {floorPlan.legend.map((item, idx) => {
              const rowY = 319 + idx * 42;
              return (
                <g key={item.id}>
                  {item.type === 'station' && (
                    <rect
                      x="1248"
                      y={rowY - 11}
                      width="48"
                      height="22"
                      rx="6"
                      fill="url(#station-grad-h)"
                      stroke="rgba(255, 255, 255, 0.72)"
                      strokeWidth="1.5"
                    />
                  )}
                  {item.type === 'checkpoint' && (
                    <ellipse
                      cx="1272"
                      cy={rowY}
                      rx="24"
                      ry="11"
                      fill="url(#station-grad-h)"
                      stroke="rgba(255, 255, 255, 0.72)"
                      strokeWidth="1.5"
                    />
                  )}
                  {item.type === 'queue' && (
                    <g>
                      <line
                        x1="1250"
                        y1={rowY}
                        x2="1294"
                        y2={rowY}
                        stroke="#FACC15"
                        strokeWidth="14"
                        strokeLinecap="round"
                      />
                      <text
                        x="1254"
                        y={rowY}
                        fill="#18181B"
                        fontSize="10"
                        dominantBaseline="central"
                        className="font-unbounded font-black"
                      >
                        X
                      </text>
                      <path
                        d={`M 1265 ${rowY} L 1289 ${rowY} M 1283 ${rowY - 4} L 1290 ${rowY} L 1283 ${rowY + 4}`}
                        fill="none"
                        stroke="#18181B"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </g>
                  )}
                  {item.type === 'route' && (
                    <g>
                      <circle
                        cx="1257"
                        cy={rowY}
                        r="9"
                        fill="url(#badge-grad)"
                        stroke="#FFF9F1"
                        strokeWidth="1.5"
                      />
                      <text
                        x="1257"
                        y={rowY}
                        fill="#8A0810"
                        fontSize="10"
                        textAnchor="middle"
                        dominantBaseline="central"
                        className="font-unbounded font-extrabold"
                      >
                        1
                      </text>
                      <path
                        d={`M 1271 ${rowY} L 1294 ${rowY} M 1287 ${rowY - 4.5} L 1295 ${rowY} L 1287 ${rowY + 4.5}`}
                        fill="none"
                        stroke="#FFA372"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </g>
                  )}
                  {item.type === 'boundary' && (
                    <line
                      x1="1248"
                      y1={rowY}
                      x2="1296"
                      y2={rowY}
                      stroke="#38BDF8"
                      strokeWidth="4"
                      strokeDasharray="8 6"
                      strokeLinecap="round"
                    />
                  )}
                  <text
                    x="1316"
                    y={rowY}
                    fill="#F8FAFC"
                    fontSize="17"
                    dominantBaseline="central"
                    className="font-manrope font-semibold"
                  >
                    {lang === 'en' && item.labelEn ? item.labelEn : item.label}
                  </text>
                </g>
              );
            })}
          </g>

          {/* 9 Coral/Ruby Metallic Stations */}
          <g>
            {floorPlan.stations.map((st) => {
              const cx = st.svg.cx !== undefined ? st.svg.cx : st.svg.x + st.svg.width / 2;
              const cy = st.svg.cy !== undefined ? st.svg.cy : st.svg.y + st.svg.height / 2;
              return (
                <g key={st.id}>
                  {/* Subtle Radar Pulse Beacon Ring */}
                  <circle
                    cx={cx}
                    cy={cy}
                    r="40"
                    fill="none"
                    stroke="#FFA372"
                    strokeWidth="1.5"
                    opacity="0.45"
                    className="animate-beacon-ring pointer-events-none"
                  />
                  {renderStationSvgShape(st, activeTargetId === st.id)}
                  {renderStationSvgLabel(st)}
                </g>
              );
            })}
          </g>

          {/* 8 Glowing Orange-Cream Pathway Arrows & Numbered Badges (1)-(8) with Flowing Light Dashes */}
          <g filter="url(#arrow-glow)">
            {routes.map((route) => {
              const isNodeActive = activeTargetId === `node-${route.id}`;
              return (
                <g key={route.id}>
                  <path
                    d={route.path}
                    fill="none"
                    stroke={`url(#arrow-grad-${route.id})`}
                    strokeWidth={isNodeActive ? '6' : '5'}
                    strokeLinecap="round"
                    markerEnd="url(#floorplan-arrow-head)"
                  />
                  {/* Living Directional Pulse Dash Along Route Path */}
                  <path
                    d={route.path}
                    fill="none"
                    stroke="#FFF9F1"
                    strokeWidth="2.5"
                    strokeDasharray="14 18"
                    strokeLinecap="round"
                    opacity="0.8"
                    className="animate-route-dash pointer-events-none"
                  />
                  <circle
                    cx={route.cx}
                    cy={route.cy}
                    r={isNodeActive ? '18' : '16'}
                    fill="url(#badge-grad)"
                    stroke="#FFF9F1"
                    strokeWidth={isNodeActive ? '3' : '2'}
                  />
                  <text
                    x={route.cx}
                    y={route.cy}
                    fill="#8A0810"
                    fontSize="15"
                    textAnchor="middle"
                    dominantBaseline="central"
                    className="font-unbounded font-extrabold"
                  >
                    {route.label}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>

        {/* Layer 3: Interactive HTML Link Overlays (Aligned 1:1 with SVG Stations & Badges) */}
        <div
          className="absolute inset-0 z-20 pointer-events-auto"
          aria-label="Khu vực tương tác sơ đồ triển lãm"
        >
          {floorPlan.stations.map((st) => {
            const radiusClass =
              st.shape === 'circle' || st.shape === 'oval-vertical' || st.shape === 'oval-horizontal'
                ? 'rounded-full'
                : 'rounded-2xl';
            return (
              <a
                key={st.id}
                href={st.targetSection}
                data-station-pin={st.id}
                data-testid="station-button"
                aria-label={`${st.name} - ${st.phase}: ${st.description}`}
                title={`${st.name} (${st.phase}) - Nhấp để chuyển đến khu vực này`}
                onMouseEnter={() => setActiveTargetId(st.id)}
                onMouseLeave={() => setActiveTargetId(null)}
                onFocus={() => setActiveTargetId(st.id)}
                onBlur={() => setActiveTargetId(null)}
                onClick={(e) => {
                  e.preventDefault();
                  ambientPlayer.playChime(520);
                  handleScrollTo(st.targetSection);
                }}
                style={{
                  left: st.bounds.left,
                  top: st.bounds.top,
                  width: st.bounds.width,
                  height: st.bounds.height,
                }}
                className={`absolute ${radiusClass} cursor-pointer transition-all border border-transparent hover:border-[#FFF9F1]/75 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFF9F1]`}
              />
            );
          })}

          {routes.map((route) => (
            <a
              key={route.id}
              href={route.targetSection}
              data-node={route.id}
              aria-label={`Lộ trình (${route.label}): ${route.title}`}
              title={`Lộ trình (${route.label}): ${route.title}`}
              onMouseEnter={() => setActiveTargetId(`node-${route.id}`)}
              onMouseLeave={() => setActiveTargetId(null)}
              onFocus={() => setActiveTargetId(`node-${route.id}`)}
              onBlur={() => setActiveTargetId(null)}
              onClick={(e) => {
                e.preventDefault();
                handleScrollTo(route.targetSection);
              }}
              style={{
                left: route.left,
                top: route.top,
              }}
              className="absolute w-[2.0%] h-[3.5%] -translate-x-1/2 -translate-y-1/2 rounded-full cursor-pointer transition-all border border-transparent hover:border-[#FFF9F1]/80 hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFF9F1]"
            />
          ))}
        </div>
      </div>

      {/* MOBILE RESPONSIVE TOUCH CONTROLS (<1024px viewports for >=44px touch targets & readable legend) */}
      <div className="lg:hidden relative z-20 w-full px-2.5 sm:px-4 py-3">
        <div className="glass-psd-panel !rounded-2xl sm:!rounded-3xl p-3 sm:p-4 space-y-4 border-2 border-white/45">
          {/* Hidden SVG defs for crisp mobile legend swatches */}
          <svg width="0" height="0" className="absolute" aria-hidden="true">
            <defs>
              <linearGradient id="mobile-station-swatch" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#9E000F" />
                <stop offset="25.85%" stopColor="#E48983" />
                <stop offset="50%" stopColor="#FDE1E1" />
                <stop offset="71.9%" stopColor="#E48983" />
                <stop offset="100%" stopColor="#A41616" />
              </linearGradient>
            </defs>
          </svg>

          <div className="space-y-2">
            <div className="text-xs font-manrope font-semibold text-zinc-200 uppercase tracking-wider">
              {lang === 'en' ? '9 touchpoints & experience stations:' : '9 điểm chạm & trạm trải nghiệm:'}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {floorPlan.stations.map((station, idx) => (
                <button
                  key={station.id}
                  type="button"
                  data-testid="station-touch-control"
                  onClick={() => handleScrollTo(station.targetSection)}
                  aria-label={`${station.name} - ${station.phase}: ${station.description}`}
                  title={`${station.name} (${station.phase})`}
                  className={`min-h-[44px] min-w-0 px-2.5 py-2 rounded-xl border border-white/25 bg-white/10 text-zinc-100 hover:border-white/60 hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFF9F1] active:scale-[0.98] transition-all flex items-center justify-between gap-1.5 cursor-pointer ${
                    idx === floorPlan.stations.length - 1 ? 'col-span-2 sm:col-span-1' : ''
                  }`}
                >
                  <div className="flex flex-col text-left min-w-0">
                    <span className="font-unbounded font-bold text-xs truncate">
                      {station.name}
                    </span>
                    <span className="text-[10px] text-zinc-300 truncate">
                      {station.phase}
                    </span>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-[#F0DCC0] shrink-0" />
                </button>
              ))}
            </div>
          </div>

          {/* 8 Route Step Quick-Jump Buttons */}
          <div className="space-y-2 pt-2 border-t border-white/15">
            <div className="text-xs font-manrope font-semibold text-zinc-200 uppercase tracking-wider flex items-center gap-1.5">
              <Navigation className="w-3.5 h-3.5 text-[#F0DCC0] shrink-0" />
              <span>{lang === 'en' ? 'Route (1) – (8):' : 'Lộ trình (1) – (8):'}</span>
            </div>
            <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
              {routes.map((route) => (
                <button
                  key={route.id}
                  type="button"
                  data-node-shortcut={route.id}
                  onClick={() => handleScrollTo(route.targetSection)}
                  aria-label={`Lộ trình (${route.label}): ${route.title}`}
                  title={`Lộ trình (${route.label}): ${route.title}`}
                  className="min-w-[44px] min-h-[44px] px-2 rounded-lg font-unbounded font-bold text-xs flex items-center justify-center transition-all cursor-pointer border bg-white/10 text-zinc-100 border-white/25 hover:border-[#F0DCC0] hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFF9F1] active:scale-95"
                >
                  {route.label}
                </button>
              ))}
            </div>
          </div>

          {/* Readable Mobile Legend & Landmarks Summary (Unique data-testid="floorplan-mobile-legend") */}
          <div
            data-testid="floorplan-mobile-legend"
            className="space-y-2 pt-2 border-t border-white/15"
          >
            <div className="text-xs font-unbounded font-bold text-[#FDE68A] uppercase tracking-wider">
              {lang === 'en' && floorPlan.legendHeaderEn ? floorPlan.legendHeaderEn : floorPlan.legendHeader}
            </div>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs font-manrope text-zinc-100">
              {floorPlan.legend.map((item) => (
                <li key={item.id} className="flex items-center gap-2">
                  {renderLegendSwatch(item.type)}
                  <span>{lang === 'en' && item.labelEn ? item.labelEn : item.label}</span>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-[11px] font-manrope text-zinc-200">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block w-2.5 h-2.5 rounded-full bg-[#FACC15]" />
                <span>
                  {lang === 'en' ? (
                    <>
                      <strong>Check-in line:</strong> Start point X → Check in
                    </>
                  ) : (
                    <>
                      <strong>Line check-in:</strong> Điểm xuất phát X → Check in
                    </>
                  )}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
                <span>
                  {lang === 'en' ? (
                    <>
                      <strong>Hall A2:</strong> Right of the blue dashed boundary
                    </>
                  ) : (
                    <>
                      <strong>Hội trường A2:</strong> Bên phải ranh giới nét đứt xanh dương
                    </>
                  )}
                </span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
