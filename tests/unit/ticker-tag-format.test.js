import { describe, it, expect } from 'vitest';
import { normalizeTedx, formatTickerTag } from '../../src/components/layout/EventBanner.jsx';

describe('Ticker red-box tag casing', () => {
  it('keeps "TEDx " with lowercase x and a space, accepting spaced and unspaced input', () => {
    expect(formatTickerTag('TEDx NEU')).toBe('TEDx NEU');
    expect(formatTickerTag('tedxneu')).toBe('TEDx NEU');
    expect(formatTickerTag('TEDX NEU 2026')).toBe('TEDx NEU 2026');
    expect(formatTickerTag('TED x Hanoi')).toBe('TEDx HANOI');
    expect(formatTickerTag('triển lãm')).toBe('TRIỂN LÃM');
  });

  it('normalizes TEDx in ticker body text without breaking emails or URLs', () => {
    expect(normalizeTedx('TEDxNEU 2026 || INTRO')).toBe('TEDx NEU 2026 || INTRO');
    expect(normalizeTedx('TEDX is here')).toBe('TEDx is here');
    expect(normalizeTedx('Email: tedxftuhanoi.event@gmail.com')).toBe('Email: tedxftuhanoi.event@gmail.com');
    expect(normalizeTedx('https://www.facebook.com/tedxneu')).toBe('https://www.facebook.com/tedxneu');
  });

  it('preserves lowercase x + space on extended news labels', () => {
    expect(formatTickerTag('TEDx RMIT')).toBe('TEDx RMIT');
    expect(formatTickerTag('TED BLOG')).toBe('TED BLOG');
  });
});
