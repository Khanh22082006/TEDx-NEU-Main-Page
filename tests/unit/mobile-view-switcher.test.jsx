import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import MobileViewSwitcher from '@/components/layout/MobileViewSwitcher';

describe('MobileViewSwitcher Component', () => {
  beforeEach(() => {
    // Mock mobile viewport width
    vi.stubGlobal('innerWidth', 390);
    vi.stubGlobal('innerHeight', 844);

    // Mock matchMedia
    window.matchMedia = vi.fn().mockImplementation((query) => ({
      matches: false, // default portrait
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.documentElement.classList.remove('panoramic-pc-mode', 'immersive-card-mode');
    document.body.classList.remove('panoramic-pc-mode', 'immersive-card-mode');
  });

  it('renders the floating switcher button on mobile screens', () => {
    render(<MobileViewSwitcher />);
    const button = screen.getByRole('button', { name: /bấm để chuyển giữa chế độ/i });
    expect(button).toBeInTheDocument();
  });

  it('toggles mode from immersive default to panoramic when clicked and updates viewport meta', () => {
    render(<MobileViewSwitcher />);
    const button = screen.getByRole('button', { name: /bấm để chuyển giữa chế độ/i });

    // Initial state on mobile: responsive immersive mode (zero startup viewport jump)
    expect(button.textContent).toContain('Dạng Thẻ');
    expect(document.documentElement.classList.contains('immersive-card-mode')).toBe(true);
    expect(document.documentElement.classList.contains('panoramic-pc-mode')).toBe(false);

    // Click to toggle to panoramic (1280px PC Thu Nhỏ)
    fireEvent.click(button);
    expect(button.textContent).toContain('PC Thu Nhỏ');
    expect(document.documentElement.classList.contains('panoramic-pc-mode')).toBe(true);
    expect(document.documentElement.classList.contains('immersive-card-mode')).toBe(false);

    // Click again to toggle back to immersive
    fireEvent.click(button);
    expect(button.textContent).toContain('Dạng Thẻ');
    expect(document.documentElement.classList.contains('immersive-card-mode')).toBe(true);
  });

  it('updates the viewport meta tag accordingly', () => {
    render(<MobileViewSwitcher />);
    const meta = document.querySelector('meta[name="viewport"]');
    expect(meta).not.toBeNull();
    expect(meta.getAttribute('content')).toContain('width=device-width');

    const button = screen.getByRole('button', { name: /bấm để chuyển giữa chế độ/i });
    fireEvent.click(button);
    expect(meta.getAttribute('content')).toContain('width=1280');
  });
});
