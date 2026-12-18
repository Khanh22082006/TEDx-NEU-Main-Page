import { describe, it, expect } from 'vitest';
import { VERBATIM_TEXT, VIEWPORTS, COLOR_FILTERS, SECTION_SELECTORS } from '../fixtures/test-constants';
import { normalizeText } from '../fixtures/test-helpers';
import { EXHIBITION_DATA, getAporiaRegistrationPhase } from '@/data/exhibitionData';
import { slidesContent } from '@/data/slidesContent';

describe('Tier 1 / Contract: Content Schema & Verbatim Specification Integrity', () => {
  describe('Slide 01 Hero Data Contract', () => {
    it('contains all required opening metadata with 100% exact Vietnamese copy', () => {
      expect(VERBATIM_TEXT.hero.header).toBe('CHÍNH THỨC MỞ ĐƠN ĐĂNG KÝ');
      expect(VERBATIM_TEXT.hero.category).toBe('TRIỂN LÃM');
      expect(VERBATIM_TEXT.hero.title).toBe('RẠN');
      expect(VERBATIM_TEXT.hero.time).toBe('Thời gian: 17h30 - 20h45, ngày 26/11/2026');
      expect(VERBATIM_TEXT.hero.location).toBe('Địa điểm: Sảnh phía ngoài phòng Hội thảo B101-102, Hầm B1, Đại học Kinh tế Quốc dân');
      expect(VERBATIM_TEXT.hero.benefit).toBe('Quyền lợi: 3 điểm Đoàn');
    });

    it('contains all 4 authoritative partner watermark names', () => {
      expect(VERBATIM_TEXT.hero.partners).toHaveLength(4);
      expect(VERBATIM_TEXT.hero.partners).toContain('TEDx NEU');
      expect(VERBATIM_TEXT.hero.partners).toContain('Đoàn TNCS Hồ Chí Minh');
    });
  });

  describe('Slide 02 Floor Plan Topology Contract', () => {
    it('defines 8 sequential pathway nodes (1..8) and zero legacy nodes 9/10', () => {
      expect(VERBATIM_TEXT.floorPlan.nodes).toHaveLength(8);
      expect(VERBATIM_TEXT.floorPlan.nodes).toEqual(['1', '2', '3', '4', '5', '6', '7', '8']);
      expect(VERBATIM_TEXT.floorPlan.nodes).not.toContain('9');
      expect(VERBATIM_TEXT.floorPlan.nodes).not.toContain('10');
    });

    it('defines all 9 stations and 3 non-station landmarks in the new floor plan', () => {
      const requiredStations = [
        'Check in',
        'Tinh Khảm',
        'Giao Ranh',
        'Rạn Sinh',
        'Lấy kính',
        'Chiếu Tự',
        'Nhãn Rạng',
        'Trả kính',
        'Check out',
      ];
      expect(VERBATIM_TEXT.floorPlan.stations).toEqual(requiredStations);
      expect(VERBATIM_TEXT.floorPlan.landmarks).toEqual(['Line check-in', 'X', 'Hội trường A2']);
      expect(VERBATIM_TEXT.floorPlan.subtitle).toBe(
        'Địa điểm: Sảnh phía ngoài phòng Hội thảo B101-102, Hầm B1, Đại học Kinh tế Quốc dân'
      );
    });

    it('contains 5 synchronized legend items and zero legacy floor plan tokens', () => {
      expect(VERBATIM_TEXT.floorPlan.legendHeader).toBe('BẢNG CHÚ THÍCH');
      expect(VERBATIM_TEXT.floorPlan.legendItems).toEqual([
        'Trạm trải nghiệm',
        'Điểm điều phối',
        'Hàng chờ Line check-in',
        'Lộ trình (1) – (8)',
        'Ranh giới Hội trường A2',
      ]);

      const serialized = JSON.stringify(VERBATIM_TEXT.floorPlan);
      expect(serialized).not.toMatch(/BÀN 1|BÀN 2|KỸ THUẬT|Điều hành|Bàn phát kính|Bàn thu kính/i);
    });

    it('synchronizes src/data/slidesContent.js floorPlan contract with PROJECT.md', () => {
      const fp = slidesContent.floorPlan;
      expect(fp.title).toBe(VERBATIM_TEXT.floorPlan.title);
      expect(fp.subtitle).toBe(VERBATIM_TEXT.floorPlan.subtitle);
      expect(fp.legendHeader).toBe(VERBATIM_TEXT.floorPlan.legendHeader);
      expect(fp.legend.map((item) => item.label)).toEqual(VERBATIM_TEXT.floorPlan.legendItems);

      expect(fp.stations).toHaveLength(9);
      expect(fp.stations.map((s) => s.id)).toEqual(
        VERBATIM_TEXT.floorPlan.stationContracts.map((s) => s.id)
      );
      expect(fp.stations.map((s) => s.name)).toEqual(VERBATIM_TEXT.floorPlan.stations);
      expect(fp.stations.map((s) => s.shape)).toEqual(
        VERBATIM_TEXT.floorPlan.stationContracts.map((s) => s.shape)
      );
      expect(fp.stations.map((s) => s.phase)).toEqual(
        VERBATIM_TEXT.floorPlan.stationContracts.map((s) => s.phase)
      );
      expect(fp.stations.map((s) => s.targetSection)).toEqual(
        VERBATIM_TEXT.floorPlan.stationContracts.map((s) => s.targetSection)
      );

      expect(fp.nodes).toHaveLength(8);
      expect(fp.nodes.map((n) => String(n.id))).toEqual(VERBATIM_TEXT.floorPlan.nodes);
      expect(fp.nodes.map((n) => n.targetSection)).toEqual(
        VERBATIM_TEXT.floorPlan.nodeContracts.map((n) => n.targetSection)
      );

      expect(fp.assets.bgPng).toContain('?v=20261124');
      expect(fp.assets.bgWebp).toContain('?v=20261124');
      expect(JSON.stringify(fp)).not.toMatch(/BÀN 1|BÀN 2|KỸ THUẬT|Điều hành|Bàn phát kính|Bàn thu kính/i);
    });
  });

  describe('Slide 03 & 04 Phase 1 (Khải & Tinh Khảm) Contract', () => {
    it('defines Phase 1 portal titles and activity names', () => {
      expect(VERBATIM_TEXT.phase1.phase).toBe('Phase 1');
      expect(VERBATIM_TEXT.phase1.title).toBe('KHẢI');
      expect(VERBATIM_TEXT.phase1.activity).toBe('HOẠT ĐỘNG “TINH KHẢM”');
      expect(VERBATIM_TEXT.phase1.tinhKhamTitle).toBe('TINH KHẢM');
    });

    it('contains verbatim summary and 2 narrative paragraphs', () => {
      expect(VERBATIM_TEXT.phase1.summary).toMatch(/^Hành trình bắt đầu từ điểm khởi nguyên của nhận thức/);
      expect(VERBATIM_TEXT.phase1.summary).toMatch(/quan sát thực tại\.$/);
      expect(VERBATIM_TEXT.phase1.narrativeP1).toMatch(/^Nhận thức của mỗi người không được hình thành từ một nguồn duy nhất/);
      expect(VERBATIM_TEXT.phase1.narrativeP2).toMatch(/^Những mảnh ấy không tồn tại độc lập/);
    });
  });

  describe('Slide 05, 06, 07 Phase 2 (Ngưỡng, Giao Ranh, Rạn Sinh) Contract', () => {
    it('defines Phase 2 portal titles and activities', () => {
      expect(VERBATIM_TEXT.phase2.phase).toBe('Phase 2');
      expect(VERBATIM_TEXT.phase2.title).toBe('NGƯỠNG');
      expect(VERBATIM_TEXT.phase2.activity).toBe('HOẠT ĐỘNG “GIAO RANH” & “RẠN SINH”');
    });

    it('contains Giao Ranh titles, opening statement, and narrative', () => {
      expect(VERBATIM_TEXT.phase2.giaoRanhTitle).toBe('GIAO RANH');
      expect(VERBATIM_TEXT.phase2.giaoRanhHeaderBadge).toBe('HOẠT ĐỘNG GIAO RANH');
      expect(VERBATIM_TEXT.phase2.giaoRanhOpening).toMatch(/^Bước ra khỏi vùng an toàn bấy lâu nay/);
      expect(VERBATIM_TEXT.phase2.giaoRanhNarrative).toMatch(/^Thông qua hình ảnh một thế giới đảo ngược/);
    });

    it('contains Rạn Sinh title, quote, and 3 stellar evolution sphere descriptions', () => {
      expect(VERBATIM_TEXT.phase2.ranSinhTitle).toBe('RẠN SINH');
      expect(VERBATIM_TEXT.phase2.quote).toBe('“Không phải mọi vết nứt đều dẫn đến đổ vỡ, đôi khi đó mới chính là khởi đầu của một thế giới quan mới.”');
      expect(VERBATIM_TEXT.phase2.overview).toMatch(/^Hoạt động lấy cảm hứng từ quá trình tiến hóa của một ngôi sao/);
      expect(VERBATIM_TEXT.phase2.spheres.closed).toMatch(/Quả cầu 1 – CLOSED/);
      expect(VERBATIM_TEXT.phase2.spheres.collapse).toMatch(/Quả cầu 2 – COLLAPSE/);
      expect(VERBATIM_TEXT.phase2.spheres.star).toMatch(/Quả cầu 3 – STAR/);
    });
  });

  describe('Slide 08 & 09 Phase 3 (Rạng, Chiếu Tự, Nhãn Rạng) Contract', () => {
    it('defines Phase 3 portal and Chiếu Tự texts', () => {
      expect(VERBATIM_TEXT.phase3.phase).toBe('Phase 3');
      expect(VERBATIM_TEXT.phase3.title).toBe('RẠNG');
      expect(VERBATIM_TEXT.phase3.activity).toBe('HOẠT ĐỘNG “CHIẾU TỰ” & “NHÃN RẠNG”');
      expect(VERBATIM_TEXT.phase3.chieuTuTitle).toBe('CHIẾU TỰ');
      expect(VERBATIM_TEXT.phase3.chieuTuQuote).toBe('“Khác biệt không phải là khoảng cách ngăn cách con người, mà là những mảnh ghép đang chờ được thấu hiểu để cùng nhau tỏa sáng.”');
      expect(VERBATIM_TEXT.phase3.chieuTuP1).toMatch(/^Chiếu Tự là điểm hội tụ của toàn bộ hành trình nhận thức/);
      expect(VERBATIM_TEXT.phase3.chieuTuP2).toMatch(/^Khi ánh sáng xuyên qua khối đồ vật/);
      expect(VERBATIM_TEXT.phase3.chieuTuP3).toMatch(/^Tên gọi RẠNG là sự kết hợp giữa “Rạn”/);
    });

    it('defines Shadow Artwork RẠN + G symbolism', () => {
      expect(VERBATIM_TEXT.phase3.shadowArt.physical).toBe('RẠN');
      expect(VERBATIM_TEXT.phase3.shadowArt.shadow).toBe('G');
      expect(VERBATIM_TEXT.phase3.shadowArt.combined).toBe('RẠN G');
    });

    it('contains exactly 3 Anaglyph cards with distinct streams and verified colors', () => {
      const cards = VERBATIM_TEXT.phase3.anaglyphCards;
      expect(cards).toHaveLength(3);

      // Card 1
      expect(cards[0].id).toBe(1);
      expect(cards[0].streamA.color).toBe('#DF342D'); // Red
      expect(cards[0].streamB.color).toBe('#066835'); // Green
      expect(cards[0].streamA.text).toMatch(/Đừng để cuộc sống trở thành một bàn cờ/);
      expect(cards[0].streamB.text).toMatch(/Đừng cố trở thành quân bài mạnh nhất/);

      // Card 2
      expect(cards[1].id).toBe(2);
      expect(cards[1].streamA.color).toBe('#D95D10'); // Orange
      expect(cards[1].streamB.color).toBe('#373B9D'); // Cobalt Blue
      expect(cards[1].streamA.text).toMatch(/Hãy đủ can đảm để nhấn nút dừng/);
      expect(cards[1].streamB.text).toMatch(/Sự hoàn thiện không đến từ một trang giấy/);

      // Card 3
      expect(cards[2].id).toBe(3);
      expect(cards[2].streamA.color).toBe('#373B9D'); // Cobalt Blue
      expect(cards[2].streamB.color).toBe('#DDE14D'); // Yellow
      expect(cards[2].streamA.text).toMatch(/Sự hoàn thiện không đến từ một trang giấy/);
      expect(cards[2].streamB.text).toMatch(/Đừng để một khiếm khuyết nhỏ/);
    });

    it('contains Nhãn Rạng title, quote, and 3 narrative paragraphs', () => {
      expect(VERBATIM_TEXT.phase3.nhanRangTitle).toBe('NHÃN RẠNG');
      expect(VERBATIM_TEXT.phase3.nhanRangQuote).toBe('“Mỗi người đều nhìn thế giới qua một lăng kính riêng. Chỉ khi dám bước ra khỏi những niềm tin quen thuộc và thay đổi góc nhìn, ta mới có thể nhận ra những điều từng bị định kiến che khuất.”');
      expect(VERBATIM_TEXT.phase3.nhanRangP1).toMatch(/^Những cụm chữ chồng chéo với các cặp màu đối lập/);
      expect(VERBATIM_TEXT.phase3.nhanRangP2).toMatch(/^Thông qua việc sử dụng lăng kính màu để giải mã thông điệp/);
      expect(VERBATIM_TEXT.phase3.nhanRangP3).toMatch(/^Qua đó, Nhãn Rạng truyền tải rằng không có lăng kính nào phản ánh toàn bộ thực tại/);
    });
  });

  describe('Viewports & Filter Dimensions Contract', () => {
    it('defines 9 authoritative viewports covering minimum mobile to 4K', () => {
      expect(VIEWPORTS.length).toBeGreaterThanOrEqual(9);
      const minVp = VIEWPORTS.find((v) => v.width === 320);
      const maxVp = VIEWPORTS.find((v) => v.width === 3840);
      expect(minVp).toBeDefined();
      expect(maxVp).toBeDefined();
    });

    it('defines 5 color filter states (none, red, green, blue, yellow)', () => {
      expect(COLOR_FILTERS).toHaveLength(5);
      const filterIds = COLOR_FILTERS.map((f) => f.id);
      expect(filterIds).toEqual(['none', 'red', 'green', 'blue', 'yellow']);
    });

    it('defines all 9 sequential section selectors', () => {
      expect(SECTION_SELECTORS).toHaveLength(9);
      expect(SECTION_SELECTORS.map((s) => s.id)).toEqual([
        'slide-01',
        'slide-02',
        'slide-03',
        'slide-04',
        'slide-05',
        'slide-06',
        'slide-07',
        'slide-08',
        'slide-09',
      ]);
    });
  });

  describe('Text Normalization Utility', () => {
    it('normalizes carriage returns and multiple spaces without altering diacritics', () => {
      const raw = '  CHÍNH THỨC \r\n  MỞ ĐƠN   ĐĂNG KÝ \r  ';
      expect(normalizeText(raw)).toBe('CHÍNH THỨC MỞ ĐƠN ĐĂNG KÝ');
    });

    it('normalizes curly quotes to standard quotes', () => {
      const quoted = '“RẠN” và ‘Grace’';
      expect(normalizeText(quoted)).toBe('"RẠN" và \'Grace\'');
    });
  });

  describe('R5 Registration & TEDx NEU 2026: APORIA Content Contract', () => {
    it('defines Triển lãm RẠN card data with official 26/11/2026 schedule and official Quickom registration link', () => {
      const exhibition = EXHIBITION_DATA.events[0];
      expect(exhibition.id).toBe('exhibition');
      expect(exhibition.date).toBe('26/11/2026');
      expect(exhibition.time).toBe('17h30 - 20h45, ngày 26/11/2026');
      expect(exhibition.venue).toContain('Sảnh phía ngoài phòng Hội thảo B101-102, Hầm B1, Đại học Kinh tế Quốc dân');
      expect(exhibition.benefit).toContain('3 điểm Đoàn');
      expect(exhibition.registrationUrl).toBe(VERBATIM_TEXT.registration.quickomUrl);
      expect(exhibition.shortUrl).toBe(VERBATIM_TEXT.registration.shortUrl);
      expect(exhibition.linkStatus).toMatch(/chính thức|quickom|mở cổng/i);
    });

    it('defines TEDx NEU 2026: APORIA card data with official Dec 18, 2026 schedule, A2 Hall venue, and Early Bird auto-cutoff', () => {
      expect(EXHIBITION_DATA.meta.eventTitle).toBe('Triển lãm: RẠN & TEDx NEU 2026: APORIA');

      const aporia = EXHIBITION_DATA.events[1];
      expect(aporia.id).toBe('aporia');
      expect(aporia.name).toBe('Sự kiện chính: TEDx NEU 2026: APORIA');
      expect(aporia.subtitle).toBe('GRACE AMIDST RIFT');
      expect(aporia.date).toBe('18/12/2026');
      expect(aporia.time).toBe('17h30 - 21h30, Thứ Sáu, ngày 18/12/2026');
      expect(aporia.venue).toBe('Hội trường A2, Tòa A2, Đại học Kinh tế Quốc dân');
      expect(aporia.price).toBe('Miễn phí');
      expect(aporia.languages).toBe('Tiếng Anh, Tiếng Việt');
      expect(aporia.benefit).toContain('03 điểm Đoàn');
      expect(aporia.earlyBird.url).toBe('https://tinyurl.com/showcasetedxneu26-earlybird');
      expect(aporia.bannerImg).toBe('/assets/aporia/aporia-banner.jpg');
      expect(aporia.avatarImg).toBe('/assets/aporia/aporia-avatar.jpg');
      expect(aporia.highlights.length).toBeGreaterThanOrEqual(2);
      expect(aporia.highlights.join(' ')).not.toContain('Bộ ấn phẩm lưu niệm độc quyền');

      const serialized = JSON.stringify(aporia);
      expect(serialized).not.toContain('Aporia');
      expect(aporia.earlyBird.isSoldOut).toBe(true);
      expect(getAporiaRegistrationPhase(new Date('2026-12-10T20:00:00+07:00'))).toBe('awaiting-general');
      expect(
        getAporiaRegistrationPhase(new Date('2026-12-10T20:00:00+07:00'), { soldOut: false })
      ).toBe('early-bird-open');
      expect(
        getAporiaRegistrationPhase(new Date('2026-12-13T12:00:00+07:00'), { soldOut: false })
      ).toBe('awaiting-general');
      expect(
        getAporiaRegistrationPhase(new Date('2026-12-13T20:10:00+07:00'), {
          ticketStatus: {
            phase: 'general-open',
            url: 'https://tinyurl.com/showcasetedxneu26-general',
            closesAt: '2026-12-17T12:00:00+07:00',
          },
        })
      ).toBe('general-open');
      expect(
        getAporiaRegistrationPhase(new Date('2026-12-17T12:05:00+07:00'), {
          ticketStatus: {
            phase: 'general-open',
            url: 'https://tinyurl.com/showcasetedxneu26-general',
            closesAt: '2026-12-17T12:00:00+07:00',
          },
        })
      ).toBe('general-closed');
      expect(
        getAporiaRegistrationPhase(new Date('2026-12-14T10:00:00+07:00'), {
          ticketStatus: { phase: 'general-closed', url: '' },
        })
      ).toBe('general-closed');
    });

    it('contains zero legacy dates/venues or forbidden demo/Talk wording across EXHIBITION_DATA and slidesContent', () => {
      const serialized = JSON.stringify(EXHIBITION_DATA);
      expect(serialized).not.toMatch(/25\/12|9h\s*-\s*20h30|Tòa nhà Thế Kỷ/i);
      expect(serialized).not.toMatch(/TEDx\s+(?:NEU\s+)?Talk/i);
      expect(serialized).not.toMatch(/\bdemo\b|thử nghiệm|mô phỏng|xem trước|Pre-production/i);

      const serializedSlides = JSON.stringify(slidesContent);
      expect(serializedSlides).not.toMatch(/18\/12|25\/12|9h\s*-\s*20h30|Tòa nhà Thế Kỷ/i);
      expect(serializedSlides).not.toMatch(/TEDx\s+(?:NEU\s+)?Talk/i);
      expect(serializedSlides).not.toMatch(/\bdemo\b|thử nghiệm|mô phỏng|xem trước|Pre-production/i);

      expect(slidesContent.opening.info.time).toBe(VERBATIM_TEXT.hero.time);
      expect(slidesContent.opening.info.location).toBe(VERBATIM_TEXT.hero.location);
      expect(slidesContent.opening.info.benefit).toBe(VERBATIM_TEXT.hero.benefit);
    });
  });
});
