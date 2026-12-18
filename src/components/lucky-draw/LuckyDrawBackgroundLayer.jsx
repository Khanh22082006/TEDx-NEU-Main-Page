import React from 'react';

export const TEDX_BG_PRESETS = [
  {
    id: 'tedx-crimson',
    name: 'TEDx Crimson',
    cssBackground:
      'radial-gradient(circle at 50% 15%, rgba(230,43,30,0.52), transparent 58%), radial-gradient(circle at 85% 85%, rgba(240,220,192,0.2), transparent 50%), linear-gradient(160deg, #090608 0%, #24080d 55%, #07060a 100%)',
  },
  {
    id: 'aporia-gold',
    name: 'APORIA Gold',
    cssBackground:
      'radial-gradient(circle at 50% 10%, rgba(245,158,11,0.45), transparent 55%), radial-gradient(circle at 15% 85%, rgba(230,43,30,0.28), transparent 50%), linear-gradient(155deg, #0d0a05 0%, #261a08 55%, #090705 100%)',
  },
  {
    id: 'ran-nebula',
    name: 'RẠN Nebula',
    cssBackground:
      'radial-gradient(circle at 25% 20%, rgba(124,58,237,0.45), transparent 52%), radial-gradient(circle at 80% 80%, rgba(230,43,30,0.35), transparent 55%), linear-gradient(145deg, #07081a 0%, #170e2e 55%, #060714 100%)',
  },
  {
    id: 'midnight-cyber',
    name: 'Midnight Cyber',
    cssBackground:
      'radial-gradient(circle at 20% 25%, rgba(14,165,233,0.45), transparent 50%), radial-gradient(circle at 80% 80%, rgba(16,185,129,0.28), transparent 55%), linear-gradient(150deg, #03101a 0%, #082034 55%, #020a12 100%)',
  },
  {
    id: 'obsidian-minimal',
    name: 'Obsidian Minimal',
    cssBackground:
      'radial-gradient(circle at 50% 0%, rgba(255,255,255,0.14), transparent 60%), linear-gradient(180deg, #090a0f 0%, #12141f 60%, #06070b 100%)',
  },
  {
    id: 'velvet-rose',
    name: 'Velvet Rose',
    cssBackground:
      'radial-gradient(circle at 30% 15%, rgba(219,39,119,0.45), transparent 52%), radial-gradient(circle at 75% 85%, rgba(230,43,30,0.38), transparent 55%), linear-gradient(140deg, #140610 0%, #2b0b1d 55%, #0c050c 100%)',
  },
];

export default function LuckyDrawBackgroundLayer({
  background,
  isParticipant = false,
  disableVideo = false,
  positionClass = 'fixed inset-0',
}) {
  if (!background || background.type === 'default') return null;
  if (isParticipant && !background.applyToPlayers) return null;

  const overlayAlpha = Math.max(0, Math.min(85, Number(background.overlayOpacity ?? 10))) / 100;
  // Pure transparent when overlayOpacity === 0; otherwise only a light tint so image/video stays vivid
  const scrimStyle = (flatFactor) => ({
    backgroundColor: `rgba(5, 6, 12, ${(overlayAlpha * flatFactor).toFixed(3)})`,
  });

  if (background.type === 'preset') {
    const preset = TEDX_BG_PRESETS.find((p) => p.id === background.presetId);
    if (!preset) return null;
    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none ${positionClass} z-0 overflow-hidden`}
        style={{ background: preset.cssBackground }}
      >
        {overlayAlpha > 0 && <div className="absolute inset-0" style={scrimStyle(0.2)} />}
      </div>
    );
  }

  if (background.type === 'video' && background.url) {
    // Protect auditorium Wi-Fi & Admin preview GPU: never stream heavy MP4 on phones or preview iframe
    if (isParticipant || disableVideo) {
      return (
        <div
          aria-hidden="true"
          className={`pointer-events-none ${positionClass} z-0 overflow-hidden`}
          style={{ background: TEDX_BG_PRESETS[0].cssBackground }}
        />
      );
    }
    return (
      <div aria-hidden="true" className={`pointer-events-none ${positionClass} z-0 overflow-hidden bg-black`}>
        <video
          key={background.url}
          src={background.url}
          autoPlay
          loop
          muted
          playsInline
          className="w-full h-full object-cover"
        />
        {overlayAlpha > 0 && <div className="absolute inset-0" style={scrimStyle(0.55)} />}
      </div>
    );
  }

  if (background.type === 'image' && background.url) {
    return (
      <div aria-hidden="true" className={`pointer-events-none ${positionClass} z-0 overflow-hidden bg-black`}>
        <img src={background.url} alt="" className="w-full h-full object-cover select-none" />
        {overlayAlpha > 0 && <div className="absolute inset-0" style={scrimStyle(0.55)} />}
      </div>
    );
  }

  return null;
}
