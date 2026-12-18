import React from 'react';

const TEDX_UPPER_X_RE = /\b[Tt][Ee][Dd]X/g;
const TEDX_SPLIT_RE = /(\b[Tt][Ee][Dd][Xx])/g;

/**
 * Normalize any variant with an uppercase X ("TEDX", "TedX", "tedX", math-bold "𝐓𝐄𝐃𝐗")
 * to canonical "TEDx" with lowercase x.
 */
export function normalizeTedxCase(text) {
  if (typeof text !== 'string' || !text) return text;
  return text
    .replace(/𝐓𝐄𝐃𝐗|𝗧𝗘𝗗𝗫|𝑻𝑬𝑫𝑿|𝙏𝙀𝘿𝙓/g, 'TEDx')
    .replace(TEDX_UPPER_X_RE, 'TEDx');
}

/**
 * Render text so that "TEDx" always keeps a lowercase "x",
 * even when placed inside a parent container with CSS `uppercase`.
 */
export function renderTedxSafe(text) {
  if (typeof text !== 'string' || !text) return text;
  const normalized = normalizeTedxCase(text);
  if (!/\b[Tt][Ee][Dd][Xx]/.test(normalized)) return normalized;
  const parts = normalized.split(TEDX_SPLIT_RE);
  return parts.map((part, idx) =>
    /^[Tt][Ee][Dd][Xx]$/.test(part) ? (
      <span key={idx} className="normal-case">
        TEDx
      </span>
    ) : (
      part
    )
  );
}
