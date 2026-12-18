import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import App from '@/App';
import EventBanner from '@/components/layout/EventBanner';
import LuckyDrawParticipantPage from '@/components/lucky-draw/LuckyDrawParticipantPage';
import LuckyDrawAdminPage from '@/components/lucky-draw/LuckyDrawAdminPage';
import { normalizeTedxCase, renderTedxSafe } from '@/utils/formatTedx';
import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';
import HeroSection from '@/components/landing/HeroSection';
import PhilosophySection from '@/components/landing/PhilosophySection';
import FanpageUpdatesSection from '@/components/landing/FanpageUpdatesSection';
import RegistrationSection from '@/components/landing/RegistrationSection';
import OnboardingTour from '@/components/landing/OnboardingTour';
import ResilientPicture from '@/components/common/ResilientPicture';
import { ambientPlayer } from '@/utils/ambientAudio';
import Slide02FloorPlan from '@/components/sections/Slide02FloorPlan';
import Slide03Phase1Portal from '@/components/sections/Slide03Phase1Portal';
import Slide04TinhKham from '@/components/sections/Slide04TinhKham';
import NebulaEyeShowcase from '@/components/sections/NebulaEyeShowcase';
import Slide05Phase2Portal from '@/components/sections/Slide05Phase2Portal';
import Slide06GiaoRanh from '@/components/sections/Slide06GiaoRanh';
import Slide07RanSinh from '@/components/sections/Slide07RanSinh';
import Slide08Phase3Portal from '@/components/sections/Slide08Phase3Portal';
import Slide09Phase3Details from '@/components/sections/Slide09Phase3Details';
import { slidesContent } from '@/data/slidesContent';
import fanpageUpdates from '@/data/fanpageUpdates.json';
import serverFanpageUpdates from '../../server/fanpageUpdates.json';
import fanpageInsights from '@/data/fanpageInsights.json';
import FanpageInsightsSection, { getInsightsSyncWindowState } from '@/components/landing/FanpageInsightsSection';
import { LanguageProvider } from '@/context/LanguageContext';
import { VERBATIM_TEXT } from '../fixtures/test-constants';
import { normalizeText } from '../fixtures/test-helpers';

describe('Tier 1 / Tier 4: 100% DOM Text Separation, R1-R5 Launch Compliance & Verbatim Accuracy', () => {
  beforeEach(() => {
    try {
      window.history.replaceState(null, '', '/');
    } catch {}
  });
  describe('Full Application Text Separation & Semantic Structure', () => {
    it('renders the application with real DOM text elements instead of canvas or rasterized text', () => {
      const { container } = render(<App />);
      expect(container.querySelector('main')).toBeInTheDocument();

      const headings = container.querySelectorAll('h1, h2, h3, h4');
      expect(headings.length).toBeGreaterThanOrEqual(3);

      headings.forEach((heading) => {
        expect(heading.textContent.trim().length).toBeGreaterThan(0);
        expect(heading.tagName.toLowerCase()).not.toBe('img');
      });
    });

    it('guarantees key titles are selectable DOM text (not inside image src or canvas)', () => {
      const { container } = render(<App />);
      const h1 = container.querySelector('h1');
      expect(h1).toBeInTheDocument();
      expect(h1.textContent).toContain('RẠN');
      expect(h1.querySelector('img')).toBeNull();
    });

    it('verifies that images have alt attributes and are not used as text replacements', () => {
      const { container } = render(<App />);
      const images = container.querySelectorAll('img');
      images.forEach((img) => {
        expect(img).toHaveAttribute('alt');
      });
    });
  });

  describe('Section 1 (Hero / Opening) Text Separation & Official Schedule (R5)', () => {
    it('renders Hero Section with accessible title RẠN', () => {
      render(<HeroSection />);
      const heading = screen.getByRole('heading', { level: 1 });
      expect(heading).toBeInTheDocument();
      expect(normalizeText(heading.textContent)).toContain('RẠN');
    });

    it('renders official exhibition schedule (17h30 - 20h45, 26/11/2026) as selectable DOM text', () => {
      const { container } = render(<HeroSection />);
      expect(container.textContent).toMatch(/17h30\s*-\s*20h45/);
      expect(container.textContent).toContain('26/11/2026');
      expect(container.textContent).toMatch(/B101-102,\s*Hầm B1/);
      expect(container.textContent).not.toContain('9h - 20h30');
    });

    it('ensures partner logos are rendered cleanly once with proper descriptive alt text', () => {
      const { container } = render(<HeroSection />);
      const logos = container.querySelectorAll('img');
      logos.forEach((logo) => {
        expect(logo).toHaveAttribute('alt');
        expect(logo.getAttribute('alt').length).toBeGreaterThan(0);
      });
    });
  });

  describe('Section 2 (Floor Plan / Sơ đồ triển lãm) Text Separation', () => {
    it('renders Slide 02 Floor Plan title, official venue subtitle, and 5-item synchronized legend', () => {
      const { container } = render(<Slide02FloorPlan />);
      expect(container.textContent).toContain('SƠ ĐỒ TRIỂN LÃM');

      const subtitle = container.querySelector('[data-testid="floorplan-venue-subtitle"]');
      expect(subtitle).toBeInTheDocument();
      expect(normalizeText(subtitle.textContent)).toBe(VERBATIM_TEXT.floorPlan.subtitle);

      const legend = container.querySelector('[data-testid="floorplan-legend"]');
      expect(legend).toBeInTheDocument();
      expect(legend.textContent).toContain(VERBATIM_TEXT.floorPlan.legendHeader);
      VERBATIM_TEXT.floorPlan.legendItems.forEach((item) => {
        expect(legend.textContent).toContain(item);
      });
    });

    it('renders all 9 station pins, 8 pathway nodes, and 4 architectural landmarks with zero legacy tokens', () => {
      const { container } = render(<Slide02FloorPlan />);

      const stationPins = container.querySelectorAll('[data-station-pin]');
      expect(stationPins.length).toBe(9);
      expect(Array.from(stationPins).map((el) => el.getAttribute('data-station-pin'))).toEqual(
        VERBATIM_TEXT.floorPlan.stationContracts.map((s) => s.id)
      );

      VERBATIM_TEXT.floorPlan.stations.forEach((st) => {
        expect(container.textContent).toContain(st);
      });

      expect(container.querySelectorAll('[data-testid="station-touch-control"]').length).toBe(9);

      const nodes = container.querySelectorAll('[data-node]');
      expect(nodes.length).toBe(8);
      expect(Array.from(nodes).map((el) => el.getAttribute('data-node'))).toEqual(
        VERBATIM_TEXT.floorPlan.nodes
      );
      expect(container.querySelector('[data-node="9"]')).toBeNull();
      expect(container.querySelector('[data-node="10"]')).toBeNull();
      expect(container.querySelectorAll('[data-node-shortcut]').length).toBe(8);

      const queueLine = container.querySelector('[data-testid="floorplan-queue-line"]');
      expect(queueLine).toBeInTheDocument();
      expect(queueLine.textContent).toContain('Line check-in');
      expect(queueLine.textContent).toContain('X');

      expect(container.querySelector('[data-testid="floorplan-walls"]')).toBeInTheDocument();
      expect(container.querySelector('[data-testid="floorplan-a2-divider"]')).toBeInTheDocument();

      const hallA2 = container.querySelector('[data-testid="floorplan-hall-a2"]');
      expect(hallA2).toBeInTheDocument();
      expect(hallA2.textContent).toContain('Hội trường A2');

      expect(container.textContent).not.toMatch(/BÀN 1|BÀN 2|KỸ THUẬT|Điều hành|Bàn phát kính|Bàn thu kính/i);
    });
  });

  describe('Sections 3 & 4 (Phase 1 Khải, Tinh Khảm & Standalone Nebula Eye)', () => {
    it('renders Slide 03 Phase 1 (Khải) with selectable title and activity', () => {
      const { container } = render(<Slide03Phase1Portal />);
      expect(container.textContent).toContain('Phase 1');
      expect(container.textContent).toContain('KHẢI');
      expect(container.textContent).toContain('HOẠT ĐỘNG “TINH KHẢM”');
    });

    it('renders Slide 04 Tinh Khảm with verbatim summary and narrative paragraphs (without legacy puzzle widget)', () => {
      const { container } = render(<Slide04TinhKham />);
      expect(container.textContent).toContain('TINH KHẢM');
      expect(container.textContent).toContain(slidesContent.tinhKham.summary);
      expect(container.textContent).not.toContain('Mảnh ghép đã gom');
    });

    it('renders Integrated Living Nebula Eye showcase inside Slide 04', () => {
      const { container } = render(<NebulaEyeShowcase />);
      expect(container.querySelector('[data-testid="slide04-nebula-eye"]')).toBeInTheDocument();
      expect(container.querySelector('[data-eye-layer="iris-core"]')).toBeInTheDocument();
    });
  });

  describe('Sections 5, 6, 7 (Phase 2 Ngưỡng, Giao Ranh, Rạn Sinh) Text Separation', () => {
    it('renders Slide 05 Phase 2 (Ngưỡng) with selectable text', () => {
      const { container } = render(<Slide05Phase2Portal />);
      expect(container.textContent).toContain('Phase 2');
      expect(container.textContent).toContain('NGƯỠNG');
    });

    it('renders Slide 06 Giao Ranh with verbatim opening and ocean narrative (without legacy Agamograph slider)', () => {
      const { container } = render(<Slide06GiaoRanh />);
      expect(container.textContent).toContain('GIAO RANH');
      expect(container.textContent).toContain(slidesContent.giaoRanh.opening);
      expect(container.textContent).not.toContain('Sunshine View');
    });

    it('renders Slide 07 Rạn Sinh with CLOSED, COLLAPSE, STAR descriptions (without legacy sphere simulator)', () => {
      const { container } = render(<Slide07RanSinh />);
      expect(container.textContent).toContain('RẠN SINH');
      expect(container.textContent).toContain('CLOSED');
      expect(container.textContent).toContain('COLLAPSE');
      expect(container.textContent).toContain('STAR');
      expect(container.textContent).not.toContain('BƯỚC 01');
    });
  });

  describe('Sections 8 & 9 (Phase 3 Rạng, Chiếu Tự, Nhãn Rạng) Text Separation', () => {
    it('renders Slide 08 Phase 3 (Rạng) with selectable text', () => {
      const { container } = render(<Slide08Phase3Portal />);
      expect(container.textContent).toContain('Phase 3');
      expect(container.textContent).toContain('RẠNG');
    });

    it('renders Slide 09 Chiếu Tự & Nhãn Rạng with SOI CHỮ Anaglyph cards and RẠN G pedestal', () => {
      const { container } = render(<Slide09Phase3Details />);
      expect(container.textContent).toContain('CHIẾU TỰ');
      expect(container.textContent).toContain('NHÃN RẠNG');
      expect(container.textContent).toContain('RẠN + G = RẠNG');
      expect(container.querySelectorAll('[data-testid="anaglyph-card"]').length).toBe(3);
      expect(container.textContent).toMatch(/Đừng để cuộc sống trở thành một bàn cờ/);
    });

    it('assigns Card 1 Red (#EB0028) and Green (#34D399) interleaved phrases per Master PSD contract', () => {
      const { container } = render(<Slide09Phase3Details />);
      const card1 = container.querySelector('[data-testid="anaglyph-card"][data-card="1"]');
      expect(card1).toBeInTheDocument();

      const { redColorClass, greenColorClass, redPhrases, greenPhrases } = VERBATIM_TEXT.phase3.card1ColorSpans;
      const redText = normalizeText(
        Array.from(card1.querySelectorAll(`span[class*="${redColorClass}"]`))
          .map((el) => el.textContent)
          .join(' ')
      );
      const greenText = normalizeText(
        Array.from(card1.querySelectorAll(`span[class*="${greenColorClass}"]`))
          .map((el) => el.textContent)
          .join(' ')
      );

      redPhrases.forEach((phrase) => {
        expect(redText).toContain(phrase);
      });
      greenPhrases.forEach((phrase) => {
        expect(greenText).toContain(phrase);
      });

      expect(redText).not.toContain('TRỞ THÀNH QUÂN BÀI');
      expect(redText).not.toContain('MẠNH NHẤT TRONG MỌI CUỘC CHƠI');
      expect(greenText).not.toContain('TRỞ THÀNH MỘT BÀN CỜ');
      expect(greenText).not.toContain('CHỈ CÓ THẮNG VÀ THUA');
    });
  });

  describe('Registration, TEDx NEU 2026: APORIA Naming & UI Copy Rules (R1-R5)', () => {
    it('renders VTV EventBanner Ticker (fixed category shape, zero APORIA left pill) and Navbar with grouped Triển lãm dropdown + tabs', () => {
      const { container: bannerContainer } = render(<EventBanner />);
      expect(bannerContainer.querySelector('[data-testid="event-banner-ticker"]')).toBeInTheDocument();
      const catBox = bannerContainer.querySelector('[data-testid="vtv-ticker-category"]');
      expect(catBox).toBeInTheDocument();
      expect(catBox.className).toContain('w-[82px]');
      expect(catBox.className).toContain('sm:w-[138px]');
      expect(catBox.textContent).not.toContain('TEDx NEU 2026: APORIA');
      expect(bannerContainer.textContent).not.toContain('17h30 - 20h45');

      const { container: navContainer } = render(<Navbar />);
      const navLogo = navContainer.querySelector('img[alt="TEDx NEU Logo"]');
      expect(navLogo).toBeInTheDocument();
      expect(navContainer.textContent).toContain('Triển lãm');
      expect(navContainer.textContent).toContain('Sự kiện chính');
      expect(navContainer.textContent).toContain('Tin tức');
      expect(navContainer.textContent).toContain('Vé & thông tin');
      expect(navContainer.textContent).not.toMatch(/TEDX|TEDxNEU|Aporia/);

      // Hovering / clicking Triển lãm reveals individual Phases
      const exTrigger = navContainer.querySelector('[data-testid="nav-exhibition-trigger"]');
      fireEvent.click(exTrigger);
      const exMenu = navContainer.querySelector('[data-testid="nav-exhibition-menu"]');
      expect(exMenu).toBeInTheDocument();
      expect(exMenu.textContent).toContain('Phase 1: Khải');
      expect(exMenu.textContent).toContain('Phase 2: Ngưỡng');
      expect(exMenu.textContent).toContain('Phase 3: Rạng');
      expect(exMenu.textContent).toContain('Sơ đồ triển lãm');

      const { container: feedContainer } = render(<FanpageUpdatesSection />);
      expect(feedContainer.textContent).toContain('Cập nhật từ Fanpage TEDx NEU');
      expect(feedContainer.textContent).not.toMatch(/TEDX|TEDxNEU|Aporia/);
    });

    it('renders Triển lãm (17h30 - 20h45, 26/11/2026, closed registration) and updated TEDx NEU 2026: APORIA Card 2 without bottom waiting box', () => {
      const { container } = render(<RegistrationSection />);
      expect(container.textContent).toMatch(/17h30\s*-\s*20h45/);
      expect(container.textContent).toContain('26/11/2026');
      expect(container.textContent).toContain('hiện đã đóng');
      expect(container.querySelector('[data-testid="exhibition-register-button"]')).toBeNull();
      expect(container.textContent).toContain('Sự kiện chính: TEDx NEU 2026: APORIA');
      expect(container.textContent).toContain('Buổi diễn thuyết TEDx NEU 2026: APORIA - Grace Amidst Rift');
      expect(container.textContent).toContain('sự nhân từ');

      expect(container.textContent).not.toContain(
        'Hai dấu ấn nghệ thuật và học thuật chính thức trong hành trình TEDx NEU.'
      );
      expect(container.textContent).not.toContain('Bộ ấn phẩm lưu niệm độc quyền');
      expect(container.textContent).not.toContain('Cổng đăng ký Sự kiện chính Aporia sẽ sớm mở');
      expect(container.textContent).not.toContain('lòng bao dung');
      expect(container.querySelector('#aporia-notify-panel')).toBeNull();
      expect(container.textContent).not.toMatch(/TEDX|TEDxNEU|Aporia/);
      expect(container.textContent).not.toMatch(/TEDx\s+(?:NEU\s+)?Talk/i);
      expect(container.textContent).not.toMatch(/demo|thử nghiệm|mô phỏng|xem trước/i);

      const subheadingSpan = Array.from(container.querySelectorAll('span')).find((el) =>
        el.textContent.includes('Buổi diễn thuyết TEDx NEU 2026: APORIA - Grace Amidst Rift')
      );
      expect(subheadingSpan).toBeDefined();
      expect(subheadingSpan.parentElement.className).not.toContain('uppercase');

      const aporiaCta = container.querySelector('[data-testid="aporia-notify-cta"]');
      expect(aporiaCta).toBeInTheDocument();
      expect(aporiaCta.tagName.toLowerCase()).toBe('a');
      expect([
        'https://tinyurl.com/showcasetedxneu26-earlybird',
        'https://www.facebook.com/tedxneu',
      ]).toContain(aporiaCta.getAttribute('href'));
      expect(aporiaCta).toHaveAttribute('target', '_blank');
      expect(aporiaCta).toHaveAttribute('rel', 'noopener noreferrer');
      expect(aporiaCta.textContent).toContain('TEDx NEU');
      expect(aporiaCta.className).not.toContain('uppercase');
      expect(container.textContent).toContain('18/12/2026');
      expect(container.textContent).toContain('Hội trường A2');
    });

    it('renders Footer with updated TEDx NEU 2026: APORIA copy and zero CSS uppercase on TEDx', () => {
      const { container } = render(<Footer />);
      expect(container.textContent).toContain('Triển lãm: RẠN & TEDx NEU 2026: APORIA');
      expect(container.textContent).toContain('SỰ KIỆN TEDx NEU 2026');
      expect(container.textContent).toContain('2. Sự kiện chính: TEDx NEU 2026: APORIA');
      expect(container.textContent).toContain('TEDx NEU 2026: APORIA — Grace Amidst Rift');
      expect(container.textContent).not.toContain('HỆ SINH THÁI');
      expect(container.textContent).not.toContain('Hệ sinh thái');
      expect(container.textContent).not.toMatch(/TEDX|TEDxNEU|Aporia/);

      const middleHeader = Array.from(container.querySelectorAll('div')).find(
        (el) => el.textContent.trim() === 'SỰ KIỆN TEDx NEU 2026'
      );
      expect(middleHeader).toBeDefined();
      expect(middleHeader.className).not.toContain('uppercase');
    });

    it('renders Exhibition Meaning section with exact verbatim content and removes legacy labels & Q&A section', () => {
      const { container: pContainer } = render(<PhilosophySection />);
      expect(pContainer.textContent).toContain('Ý nghĩa của Triển lãm');
      expect(pContainer.textContent).toContain('Bounded Rationality');
      expect(pContainer.textContent).toContain('Phase 01 – Khải');
      expect(pContainer.textContent).toContain('Phase 02 – Ngưỡng');
      expect(pContainer.textContent).toContain('Phase 03 – Rạng');
      expect(pContainer.textContent).toContain('thấu cảm');
      expect(pContainer.textContent).toContain('bao dung');
      expect(pContainer.textContent).not.toContain('Curator Team');
      expect(pContainer.textContent).not.toContain('Triết lý chủ đạo');

      const { container: appContainer } = render(<App />);
      expect(appContainer.querySelector('#faq')).toBeNull();
      expect(appContainer.textContent).not.toContain('Câu hỏi thường gặp');
    });

    it('removes Quickom exhibition ticket registration links from full <App /> DOM', () => {
      const { container } = render(<App />);
      expect(container.querySelector(`a[href="${VERBATIM_TEXT.registration.shortUrl}"]`)).toBeNull();
      expect(container.querySelector(`a[href="${VERBATIM_TEXT.registration.quickomUrl}"]`)).toBeNull();
    });

    it('renders OnboardingTour covering site interactions without ticket-registration guidance and keeps audio off by default', () => {
      expect(ambientPlayer.isPlaying).toBe(false);
      expect(ambientPlayer.play()).toBe(true);
      ambientPlayer.setPhaseMode('phase-2');
      ambientPlayer.playChime(659.25);
      expect(ambientPlayer.stop()).toBe(false);

      const onClose = () => {};
      const { container } = render(
        <OnboardingTour isOpen={true} onClose={onClose} isAudioOn={false} onToggleAudio={() => {}} />
      );
      expect(screen.getByTestId('onboarding-tour')).toBeInTheDocument();

      // Walk through all 5 steps and ensure zero ticket-registration instructions appear
      const collectedText = [];
      for (let i = 0; i < 5; i++) {
        collectedText.push(container.textContent);
        if (i < 4) {
          fireEvent.click(screen.getByTestId('tour-next-button'));
        }
      }
      const joined = collectedText.join('\n');
      expect(joined).toContain('Lo-Fi Chill');
      expect(joined).toContain('Sơ đồ mặt bằng tương tác');
      expect(joined).toContain('Mắt Tinh Vân');
      expect(joined).toContain('PC Thu Nhỏ / Dạng Thẻ');
      expect(joined).not.toMatch(/đăng ký vé|quickom/i);
    });

    it('preserves Hero RẠN 3D typography DOM text and loops Slide 02 dashed lines smoothly', () => {
      const { container: heroContainer } = render(<HeroSection />);
      const h1 = heroContainer.querySelector('h1.hero-ran-3d');
      expect(h1).toBeInTheDocument();
      expect(h1.textContent.trim()).toBe('RẠN');
      expect(h1.getAttribute('data-text')).toBe('RẠN');

      const { container: mapContainer } = render(<Slide02FloorPlan />);
      expect(mapContainer.querySelector('[data-testid="floorplan-a2-divider"] line.animate-boundary-dash')).toBeInTheDocument();
      expect(mapContainer.querySelector('[data-testid="floorplan-queue-line"] path.animate-flow-dash')).toBeInTheDocument();
      expect(mapContainer.querySelectorAll('path.animate-route-dash').length).toBeGreaterThanOrEqual(8);
    });

    it('falls back to PNG cleanly in ResilientPicture and renders critical visuals with eager sync defaults', () => {
      const { container } = render(
        <ResilientPicture
          webpSrc="/assets/slides/slide-06/crane-top.webp"
          pngSrc="/assets/slides/slide-06/crane-top.png"
          alt="Crane test"
        />
      );
      const img = container.querySelector('img');
      expect(img).toBeInTheDocument();
      expect(img.getAttribute('loading')).toBe('eager');
      expect(img.getAttribute('decoding')).toBe('sync');
      expect(container.querySelector('source[type="image/webp"]')).toBeInTheDocument();

      // Simulate WebP decode failure -> switches directly to PNG without source override
      fireEvent.error(img);
      expect(container.querySelector('source[type="image/webp"]')).toBeNull();
      expect(img.getAttribute('src')).toBe('/assets/slides/slide-06/crane-top.png');
    });

    it('attaches direct Facebook post/reel URLs to every current-year TEDx NEU news item and expanded ecosystem ticker items', () => {
      const directUrlPattern = /^https:\/\/www\.facebook\.com\/(tedxneu\/posts\/(pfbid|\d+)|reel\/\d+)/;
      const safeExternalUrl = /^https?:\/\/(www\.)?(facebook\.com|ted\.com|blog\.ted\.com|vnexpress\.net|tuoitre\.vn|dantri\.com\.vn|thanhnien\.vn)\//;
      const currentYearStart = `${new Date().getFullYear()}-01-01`;
      expect(fanpageUpdates).toEqual(serverFanpageUpdates);
      expect(fanpageUpdates.posts.length).toBeGreaterThanOrEqual(45);
      expect(fanpageUpdates.ticker.length).toBeGreaterThanOrEqual(7);

      const sourceIds = new Set(fanpageUpdates.ticker.map((t) => t.sourceId));
      expect(sourceIds.has('tedx-neu')).toBe(true);
      expect(sourceIds.has('eec-neu')).toBe(true);
      expect(sourceIds.has('hsv-neu')).toBe(true);
      expect(sourceIds.has('tedx-global')).toBe(true);

      fanpageUpdates.posts.forEach((post) => {
        expect(post.kind).not.toBe('extended');
        expect(post.publishedAt >= currentYearStart).toBe(true);
        expect(post.url).toMatch(directUrlPattern);
        expect(post.title).not.toMatch(/\.\.\.$/);
        expect(post.summary).not.toMatch(/\.\.\.$/);
      });
      fanpageUpdates.ticker.forEach((item) => {
        expect(item.href).toMatch(safeExternalUrl);
        expect(item.text).not.toMatch(/\.\.\.$/);
        expect(item.text).not.toMatch(/english\s+caption|____/i);
        expect(`${item.tag} ${item.text}`).not.toMatch(/\b(?:TEDX|TEDxNEU|Aporia)\b/);
      });

      const { container } = render(
        <LanguageProvider>
          <FanpageUpdatesSection />
        </LanguageProvider>
      );
      const followBtn = screen.getByTestId('fanpage-follow-btn');
      expect(followBtn.textContent.trim()).toBe('THEO DÕI FANPAGE');
      expect(container.textContent).not.toContain('THEO DÕI FANPAGE TEDx NEU');
      expect(screen.getByTestId('ecosystem-links-strip')).toBeInTheDocument();
      expect(screen.queryByTestId('news-page-indicator')).toBeNull();
      expect(screen.getByTestId('news-pagination-bar')).toBeInTheDocument();

      const postLinks = Array.from(container.querySelectorAll('article a[href]')).map((a) =>
        a.getAttribute('href')
      );
      expect(postLinks.length).toBe(3);

      // Clicking > switches to Page 2 (next 3 posts), < switches back to Page 1
      fireEvent.click(screen.getByTestId('news-next-bottom'));
      expect(container.querySelectorAll('article').length).toBe(3);
      expect(container.querySelector('article h3').textContent).toBe(fanpageUpdates.posts[3].title);
      fireEvent.click(screen.getByTestId('news-prev-bottom'));
      expect(container.querySelector('article h3').textContent).toBe(fanpageUpdates.posts[0].title);
      postLinks.forEach((href) => {
        expect(href).toMatch(directUrlPattern);
      });
    });

    it('keeps exhibition tour button hidden on home tab and opens tour only on manual click in exhibition tab', () => {
      render(<App />);
      expect(screen.queryByTestId('nav-tour-toggle')).toBeNull();
      expect(screen.queryByTestId('onboarding-tour')).toBeNull();

      fireEvent.click(screen.getByTestId('nav-exhibition-trigger'));
      const exhibitionMenu = screen.getByTestId('nav-exhibition-menu');
      fireEvent.click(exhibitionMenu.querySelector('[role="menuitem"]'));
      const tourBtn = screen.getByTestId('nav-tour-toggle');
      expect(tourBtn).toBeInTheDocument();
      expect(screen.queryByTestId('onboarding-tour')).toBeNull();

      fireEvent.click(tourBtn);
      expect(screen.getByTestId('onboarding-tour')).toBeInTheDocument();
    });

    it('streamlines MainHubSection with dedicated sub-pages for all 5 tabs and renders mobile marquee ticker', () => {
      const { container } = render(<App />);
      expect(screen.getByTestId('hub-open-exhibition')).toBeInTheDocument();
      expect(screen.getByTestId('hub-open-aporia')).toBeInTheDocument();
      expect(screen.getByTestId('hub-open-news')).toBeInTheDocument();
      expect(screen.getByTestId('hub-open-insights')).toBeInTheDocument();
      expect(screen.getByTestId('hub-open-tickets')).toBeInTheDocument();
      expect(container.querySelectorAll('[data-testid="aporia-showcase-section"]').length).toBe(0);
      expect(container.querySelector('#dang-ky-ve')).toBeNull();
      expect(screen.getByTestId('vtv-ticker-mobile-marquee')).toBeInTheDocument();

      // Main Event sub-page renders only Main Event
      fireEvent.click(screen.getByTestId('nav-tab-main-event'));
      expect(screen.getByTestId('subpage-main-event')).toBeInTheDocument();
      expect(screen.getByTestId('aporia-showcase-section')).toBeInTheDocument();
      expect(screen.queryByTestId('fanpage-insights-section')).toBeNull();

      // Tickets sub-page renders only Tickets & Info
      fireEvent.click(screen.getByTestId('nav-tab-tickets'));
      expect(screen.getByTestId('subpage-tickets')).toBeInTheDocument();
      expect(container.querySelector('#dang-ky-ve')).toBeInTheDocument();
      expect(screen.queryByTestId('subpage-main-event')).toBeNull();
    });

    it('routes News and Insights to dedicated sub-pages instead of crowding Home, with 4 SVG charts, bullet timeline, Spotlight 1+4, and VI/EN toggle', () => {
      render(<App />);
      // Streamlined Home: neither Insights nor News is dumped directly onto Home
      expect(screen.queryByTestId('fanpage-insights-section')).toBeNull();
      expect(screen.queryByTestId('fanpage-updates-section')).toBeNull();
      expect(screen.getByTestId('hub-open-news')).toBeInTheDocument();
      expect(screen.getByTestId('hub-open-insights')).toBeInTheDocument();

      // Open News sub-page and verify follow button EN toggle
      fireEvent.click(screen.getByTestId('nav-tab-news'));
      expect(screen.getByTestId('subpage-news')).toBeInTheDocument();
      expect(screen.getByTestId('fanpage-updates-section')).toBeInTheDocument();
      const followBtn = screen.getByTestId('fanpage-follow-btn');
      expect(followBtn.textContent.trim()).toBe('THEO DÕI FANPAGE');

      const langBtn = screen.getByTestId('nav-lang-toggle');
      expect(langBtn.textContent).toContain('VI');
      fireEvent.click(langBtn);
      expect(langBtn.textContent).toContain('EN');
      expect(followBtn.textContent.trim()).toBe('FOLLOW FANPAGE');
      fireEvent.click(langBtn);

      // Navigate to dedicated Insights sub-page
      fireEvent.click(screen.getByTestId('nav-tab-insights'));
      expect(screen.getByTestId('subpage-insights')).toBeInTheDocument();
      const insights = screen.getByTestId('fanpage-insights-section');
      expect(insights).toBeInTheDocument();
      expect(insights.textContent).toContain(String(fanpageInsights.overviewStats.totalPosts));
      const engFormattedDots = fanpageInsights.overviewStats.totalEngagement.toLocaleString('vi-VN');
      expect(insights.textContent).toContain(engFormattedDots);
      expect(insights.textContent).toContain('MetamorphiX');
      expect(insights.textContent).toContain('APORIA');
      expect(insights.textContent).not.toContain('không gồm bài thông báo');
      expect(insights.textContent).not.toContain('excluding notices');
      expect(insights.textContent).not.toMatch(/TEDX|TEDxNEU|Aporia/);

      // Milestones: no "(Đối chiếu mốc 10/5 – 25/6 – 26/7/2026)" & bullet timeline rendered
      expect(insights.textContent).toContain('Cột mốc lịch sử đáng chú ý');
      expect(insights.textContent).not.toContain('Đối chiếu mốc 10/5 – 25/6 – 26/7/2026');
      expect(insights.querySelectorAll('[data-testid="milestone-bullet-item"]').length).toBe(
        fanpageInsights.milestones.length
      );
      expect(insights.querySelectorAll('[data-testid="milestone-bullet-node"]').length).toBe(
        fanpageInsights.milestones.length
      );
      const firstMilestone = insights.querySelector('[data-milestone-id="ms-pre-2026-05-10"]');
      const expectedPrePosts = fanpageInsights.milestones.find((m) => m.id === 'ms-pre-2026-05-10').stats.posts;
      expect(firstMilestone.textContent).toMatch(new RegExp(`${expectedPrePosts}\\s*bài`, 'i'));
      const firstMilestoneSummaryVi = firstMilestone.querySelector('p')?.textContent || '';
      expect(firstMilestoneSummaryVi).not.toMatch(/\b\d+\s*bài(?:\s+viết)?\b/i);
      expect(firstMilestoneSummaryVi).not.toMatch(/tương tác/i);
      expect(firstMilestoneSummaryVi).toMatch(/bản sắc/i);
      expect(firstMilestoneSummaryVi).toMatch(/dấu ấn/i);
      expect(firstMilestoneSummaryVi).toMatch(/bộ nhận diện/i);
      expect(firstMilestoneSummaryVi).toMatch(/ấn tượng/i);
      expect(firstMilestoneSummaryVi).toContain('VANG');
      expect(firstMilestoneSummaryVi).toContain('RESONANCE');
      expect(firstMilestoneSummaryVi).toContain('Zooming In The Z');
      expect(firstMilestoneSummaryVi).toContain('Speaker Revealed');

      // 4 SVG Charts rendered
      const chartsGrid = screen.getByTestId('fanpage-charts-grid');
      expect(chartsGrid.querySelector('[data-testid="chart-reaction-donut"] svg')).toBeInTheDocument();
      expect(chartsGrid.querySelector('[data-testid="chart-yearly-stacked"] svg')).toBeInTheDocument();
      expect(chartsGrid.querySelector('[data-testid="chart-monthly-2026"] svg')).toBeInTheDocument();
      expect(chartsGrid.querySelector('[data-testid="chart-media-format"] svg')).toBeInTheDocument();

      // Highlights: Spotlight 1 + 4 layout strictly from 26/7/2026 - present (no old posts/announcements/tributes)
      expect(insights.querySelectorAll('[data-testid="highlight-spotlight-card"]').length).toBe(1);
      expect(insights.querySelectorAll('[data-testid="highlight-compact-card"]').length).toBe(4);
      const highlightsList = screen.getByTestId('fanpage-highlights-list');
      expect(highlightsList.textContent).toContain('APORIA');
      expect(highlightsList.textContent).toContain('Ariadne Thread');
      expect(highlightsList.textContent).not.toContain('Hoàng Nam Tiến');
      expect(highlightsList.textContent).not.toContain('Zooming In The Z');
      expect(highlightsList.textContent).not.toContain('Thông báo thay đổi');

      // Insights EN toggle check
      const langBtn2 = screen.getByTestId('nav-lang-toggle');
      expect(langBtn2.textContent).toContain('VI');
      fireEvent.click(langBtn2);
      expect(langBtn2.textContent).toContain('EN');
      expect(insights.textContent).toContain('Total Public Posts');
      expect(insights.textContent).toContain('Key Historical Milestones');
      expect(insights.textContent).not.toContain('Mapped to May 10');
      const firstMilestoneEn = insights.querySelector('[data-milestone-id="ms-pre-2026-05-10"]');
      expect(firstMilestoneEn.textContent).toMatch(new RegExp(`${expectedPrePosts}\\s*posts`, 'i'));
      const firstMilestoneSummaryEn = firstMilestoneEn.querySelector('p')?.textContent || '';
      expect(firstMilestoneSummaryEn).not.toMatch(/\b\d+\s*posts?\b/i);
      expect(firstMilestoneSummaryEn).not.toMatch(/engagements?/i);
      expect(firstMilestoneSummaryEn).toMatch(/identity/i);
      expect(firstMilestoneSummaryEn).toMatch(/visual branding/i);
      expect(firstMilestoneSummaryEn).toMatch(/impressions/i);
      expect(firstMilestoneSummaryEn).toContain('VANG');
      expect(firstMilestoneSummaryEn).toContain('RESONANCE');
      expect(firstMilestoneSummaryEn).toContain('Zooming In The Z');
      expect(firstMilestoneSummaryEn).toContain('Speaker Revealed');
      expect(insights.textContent).toContain('Standout Highlights — Official Phase');
      expect(insights.textContent).not.toMatch(/TEDX|TEDxNEU|Aporia/);

      // Restore VI default in localStorage for subsequent tests
      fireEvent.click(langBtn2);
    });

    it('hydrates FanpageInsightsSection live from /api/fanpage-insights without requiring a rebuild', async () => {
      const updatedPayload = structuredClone(fanpageInsights);
      updatedPayload.overviewStats.totalPosts = 349;
      updatedPayload.overviewStats.totalEngagement = 91234;
      updatedPayload.metadata.followersCount = 15100;

      const originalFetch = globalThis.fetch;
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => updatedPayload,
      });
      globalThis.fetch = fetchMock;

      try {
        render(
          <LanguageProvider>
            <FanpageInsightsSection />
          </LanguageProvider>
        );

        await waitFor(() => {
          const insights = screen.getByTestId('fanpage-insights-section');
          expect(insights.textContent).toContain('349');
          expect(insights.textContent).toMatch(/91[.,]234/);
          expect(insights.textContent).toMatch(/15[.,]100/);
        });
        expect(fetchMock).toHaveBeenCalledWith('/api/fanpage-insights', { cache: 'no-store' });
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it('activates real-time sync window exactly 5 minutes before 05:30, 13:30, and 21:30 UTC+7', () => {
      // 21:24:59 UTC+7 == 14:24:59Z
      const beforeWin = getInsightsSyncWindowState(Date.parse('2026-11-27T14:24:59.000Z'));
      expect(beforeWin.isPreUpdateWindow).toBe(false);
      expect(beforeWin.msUntilNextWindow).toBe(1000);

      // 21:25:00 UTC+7 == 14:25:00Z
      const atStart = getInsightsSyncWindowState(Date.parse('2026-11-27T14:25:00.000Z'));
      expect(atStart.isPreUpdateWindow).toBe(true);
      expect(atStart.targetLabel).toBe('21:30');

      // 21:31:30 UTC+7 == 14:31:30Z
      const duringGrace = getInsightsSyncWindowState(Date.parse('2026-11-27T14:31:30.000Z'));
      expect(duringGrace.isPreUpdateWindow).toBe(true);
      expect(duringGrace.targetLabel).toBe('21:30');

      // 21:32:01 UTC+7 == 14:32:01Z
      const afterWin = getInsightsSyncWindowState(Date.parse('2026-11-27T14:32:01.000Z'));
      expect(afterWin.isPreUpdateWindow).toBe(false);
    });

    it('switches cleanly between Mode 2 (Normalized) and Mode 1 (All TEDx NEU & Ecosystem) with KPI deltas', () => {
      render(
        <LanguageProvider>
          <FanpageInsightsSection />
        </LanguageProvider>
      );

      const mode2Btn = screen.getByTestId('stats-mode-normalized');
      const mode1Btn = screen.getByTestId('stats-mode-all-ecosystem');
      expect(screen.queryByTestId('insights-mode1-outlier-note')).toBeNull();

      fireEvent.click(mode1Btn);
      expect(screen.getByTestId('insights-mode1-outlier-note')).toBeInTheDocument();
      expect(screen.getByTestId('kpi-delta-posts').textContent).toContain('+');
      expect(screen.getByTestId('insights-scope-summary').textContent).toContain('hệ sinh thái TEDx');

      fireEvent.click(mode2Btn);
      expect(screen.queryByTestId('insights-mode1-outlier-note')).toBeNull();
    });

    it('synchronizes VI and EN copy across Navbar, Hero, Philosophy, Registration, Exhibition, News cards, and Footer', () => {
      const { container } = render(
        <LanguageProvider initialLang="en">
          <Navbar />
          <HeroSection />
          <PhilosophySection />
          <RegistrationSection viewMode="tickets" />
          <Slide02FloorPlan />
          <FanpageUpdatesSection />
          <Footer />
        </LanguageProvider>
      );

      const navText = container.querySelector('nav')?.textContent || '';
      const footerText = container.querySelector('footer')?.textContent || '';
      expect(navText).toContain('Audio: Off');
      expect(navText).not.toContain('Âm thanh: Tắt');
      expect(document.body.textContent).toContain('REGISTRATION OFFICIALLY OPEN');
      expect(document.body.textContent).toContain('Exhibition Philosophy');
      expect(document.body.textContent).toContain('Tickets & Registration');
      expect(document.body.textContent).toContain('EXHIBITION FLOOR PLAN');
      expect(document.body.textContent).toContain('Read on Facebook');
      expect(footerText).toContain('All creative works and messages belong to the TEDx NEU Organizing Committee.');
      expect(footerText).toContain('A2 Hall, Building A2, National Economics University (NEU)');
      expect(footerText).toContain('RẠN Exhibition & TEDx NEU 2026: APORIA – Grace Amidst Rift');
      expect(footerText).not.toContain('Mọi quyền tác phẩm');
      expect(footerText).not.toContain('1. Triển lãm nghệ thuật: RẠN');
      expect(footerText).not.toContain('2. Sự kiện chính: TEDx NEU 2026: APORIA');
      expect(footerText).not.toContain('Đại học Kinh tế Quốc dân');
    });

    it('renders window.__TEDX_BOOTSTRAP__ on first paint without flashing stale build-time data', () => {
      const bootFeed = structuredClone(fanpageUpdates);
      bootFeed.posts[0].title = 'BOOTSTRAP LIVE POST TITLE';
      bootFeed.ticker[0].text = 'BOOTSTRAP LIVE TICKER';
      const bootInsights = structuredClone(fanpageInsights);
      bootInsights.overviewStats.totalPosts = 777;

      window.__TEDX_BOOTSTRAP__ = { updates: bootFeed, insights: bootInsights };
      const originalFetch = globalThis.fetch;
      globalThis.fetch = vi.fn(() => new Promise(() => {}));

      try {
        render(
          <LanguageProvider>
            <EventBanner />
            <FanpageUpdatesSection />
            <FanpageInsightsSection />
          </LanguageProvider>
        );
        expect(screen.getByTestId('fanpage-updates-section').textContent).toContain('BOOTSTRAP LIVE POST TITLE');
        expect(screen.getByTestId('fanpage-insights-section').textContent).toContain('777');
        expect(document.body.textContent).toContain('BOOTSTRAP LIVE TICKER');
      } finally {
        delete window.__TEDX_BOOTSTRAP__;
        globalThis.fetch = originalFetch;
      }
    });

    it('never renders uppercase CSS on any TEDx badge across Registration and Lucky Draw pages', () => {
      expect(normalizeTedxCase('TEDX NEU 2026 · TedX · 𝐓𝐄𝐃𝐗')).toBe('TEDx NEU 2026 · TEDx · TEDx');

      const { container: prizeBox } = render(
        <div className="uppercase">{renderTedxSafe('Giải TEDX NEU')}</div>
      );
      const safeSpan = prizeBox.querySelector('span.normal-case');
      expect(safeSpan).not.toBeNull();
      expect(safeSpan.textContent).toBe('TEDx');

      const originalFetch = globalThis.fetch;
      globalThis.fetch = vi.fn(() => new Promise(() => {}));
      try {
        window.localStorage?.setItem('tedxneu_lang', 'en');
        const { container: regEn } = render(
          <LanguageProvider>
            <RegistrationSection />
          </LanguageProvider>
        );
        const { container: ldPart } = render(<LuckyDrawParticipantPage />);
        const { container: ldAdmin } = render(<LuckyDrawAdminPage />);

        for (const root of [regEn, ldPart, ldAdmin]) {
          expect(root.textContent).not.toMatch(/\bTEDX\b/);
          const allEls = root.querySelectorAll('*');
          for (const el of allEls) {
            if (typeof el.className === 'string' && /\buppercase\b/.test(el.className)) {
              const clone = el.cloneNode(true);
              clone.querySelectorAll('.normal-case').forEach((n) => n.remove());
              expect(clone.textContent).not.toMatch(/\bTEDx\b/i);
            }
          }
        }
      } finally {
        window.localStorage?.removeItem('tedxneu_lang');
        globalThis.fetch = originalFetch;
      }
    });
  });
});
