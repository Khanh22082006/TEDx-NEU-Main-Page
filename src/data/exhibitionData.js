/**
 * Dữ liệu trung tâm Triển lãm "RẠN" & Sự kiện chính TEDx NEU 2026: APORIA
 */

export const APORIA_EARLY_BIRD_CLOSES_AT = '2026-12-13T12:00:00+07:00';
export const APORIA_EARLY_BIRD_SOLD_OUT = true;

/**
 * Xác định trạng thái mở đơn vé của Sự kiện chính TEDx NEU 2026: APORIA.
 * Ưu tiên dữ liệu live `ticketStatus` cào tự động từ Fanpage:
 * - 'general-open': đã có bài mở đơn vé General với link hợp lệ và chưa quá hạn closesAt
 * - 'general-closed': có bài thông báo đóng đơn General hoặc đã quá hạn closesAt
 * - 'awaiting-general': đã hết vé Early Bird, đang chờ mở đơn General
 * - 'early-bird-open': chỉ khi soldOut=false và trước 12h00 13/12/2026
 */
export function getAporiaRegistrationPhase(
  now = new Date(),
  { soldOut = APORIA_EARLY_BIRD_SOLD_OUT, ticketStatus = null } = {}
) {
  const currentMs = now instanceof Date ? now.getTime() : Date.parse(String(now));

  if (ticketStatus && typeof ticketStatus === 'object') {
    if (ticketStatus.phase === 'general-closed') {
      return 'general-closed';
    }
    if (ticketStatus.phase === 'general-open' && ticketStatus.url) {
      if (ticketStatus.closesAt) {
        const closeMs = Date.parse(String(ticketStatus.closesAt));
        if (!Number.isNaN(closeMs) && !Number.isNaN(currentMs) && currentMs >= closeMs) {
          return 'general-closed';
        }
      }
      return 'general-open';
    }
  }

  if (soldOut) {
    return 'awaiting-general';
  }
  const cutoffMs = Date.parse(APORIA_EARLY_BIRD_CLOSES_AT);
  if (Number.isNaN(currentMs) || Number.isNaN(cutoffMs)) {
    return 'early-bird-open';
  }
  return currentMs < cutoffMs ? 'early-bird-open' : 'awaiting-general';
}

export const EXHIBITION_DATA = {
  meta: {
    eventTitle: 'Triển lãm: RẠN & TEDx NEU 2026: APORIA',
    organization: 'TEDx NEU',
    year: '2026',
    statusNote: 'Hành trình khai mở nhận thức từ Triển lãm RẠN đến Sự kiện chính TEDx NEU 2026: APORIA — Grace Amidst Rift.',
    statusNoteEn: 'An awareness journey from the RẠN Exhibition to the TEDx NEU 2026: APORIA — Grace Amidst Rift Main Event.',
    tagline:
      'Liệu điều ta tin là đúng có phải là toàn bộ sự thật, hay chỉ là điều hợp lý nhất trong giới hạn nhận thức của chính mình?',
    taglineEn:
      'Is what we believe to be right the whole truth, or merely the most reasonable conclusion within the limits of our own perception?',
  },

  contact: {
    email: 'tedxneu.event@gmail.com',
    fanpageUrl: 'https://www.facebook.com/tedxneu/',
    youtubeUrl: 'https://www.youtube.com/@TEDxNEUsince2022',
    instagramHandle: '@tedxneu',
    instagramUrl: 'https://www.instagram.com/tedxneu/',
    tiktokHandle: '@tedxneu',
    tiktokUrl: 'https://www.tiktok.com/@tedxneu',
    phoneDisplay: '(+84) 971 470 106 (Ms. Thao Ly)',
    phoneHref: 'tel:+84971470106',
  },

  events: [
    {
      id: 'exhibition',
      code: 'TEDx-RAN',
      name: "Triển lãm nghệ thuật tương tác: 'RẠN'",
      time: '17h30 - 20h45, ngày 26/11/2026',
      date: '26/11/2026',
      venue: 'Sảnh phía ngoài phòng Hội thảo B101-102, Hầm B1, Đại học Kinh tế Quốc dân',
      building: 'Đại học Kinh tế Quốc dân (NEU)',
      address: '207 Giải Phóng, Đồng Tâm, Hai Bà Trưng, Hà Nội',
      benefit: 'Quyền lợi: 3 điểm Đoàn',
      registrationUrl:
        'https://www.quickom.net/event/tedx-neu-2026-dang-ki-tham-gia-trien-lam-ran-7257',
      shortUrl: 'https://tinyurl.com/tedxneu-trien-lam-ran',
      linkStatus:
        'Đã chính thức mở cổng đăng ký tham gia trên Quickom (https://www.quickom.net/event/tedx-neu-2026-dang-ki-tham-gia-trien-lam-ran-7257)',
      highlights: [
        'Trải nghiệm trọn vẹn 3 giai đoạn nhận thức: Khải (Tinh Khảm), Ngưỡng (Giao Ranh & Rạn Sinh), Rạng (Chiếu Tự & Nhãn Rạng)',
        'Tương tác trực tiếp cùng hệ thống lăng kính màu Anaglyph và mô hình ánh sáng Chiếu Tự',
        'Quyền lợi ghi nhận 3 điểm Đoàn dành cho sinh viên tham dự',
      ],
    },
    {
      id: 'aporia',
      code: 'TEDx-APORIA',
      name: 'Sự kiện chính: TEDx NEU 2026: APORIA',
      subtitle: 'GRACE AMIDST RIFT',
      time: '17h30 - 21h30, Thứ Sáu, ngày 18/12/2026',
      timeEn: '17:30 – 21:30, Friday, December 18, 2026',
      date: '18/12/2026',
      venue: 'Hội trường A2, Tòa A2, Đại học Kinh tế Quốc dân',
      venueEn: 'A2 Hall, Building A2, National Economics University (NEU)',
      building: 'Tòa A2, Đại học Kinh tế Quốc dân (NEU)',
      address: '207 Giải Phóng, Đồng Tâm, Hai Bà Trưng, Hà Nội',
      price: 'Miễn phí',
      priceEn: 'Free',
      languages: 'Tiếng Anh, Tiếng Việt',
      languagesEn: 'English, Vietnamese',
      benefit: '03 điểm Đoàn (dành cho sinh viên NEU) và nhiều phần quà hấp dẫn khác dành cho người tham gia',
      benefitEn: '03 Youth Union points (for NEU students) and exciting gifts for attendees',
      ticketType: 'Miễn phí (Early Bird & General)',
      earlyBird: {
        url: 'https://tinyurl.com/showcasetedxneu26-earlybird',
        isSoldOut: APORIA_EARLY_BIRD_SOLD_OUT,
        windowVi: '10/12/2026 - 12h00 13/12/2026',
        windowEn: 'Dec 10, 2026 – 12:00 Dec 13, 2026',
        closesAt: APORIA_EARLY_BIRD_CLOSES_AT,
        noteVi:
          'Hạng vé Early Bird hiện đã hết vé và đơn đăng ký đã đóng. Đợt mở đơn vé General sẽ được Ban Tổ chức công bố sớm trên Fanpage TEDx NEU.',
        noteEn:
          'Early Bird tickets are now sold out and registration has closed. General ticket registration will be announced soon on the TEDx NEU Fanpage.',
      },
      bannerImg: '/assets/aporia/aporia-banner.jpg',
      avatarImg: '/assets/aporia/aporia-avatar.jpg',
      highlights: [
        'Chủ đề chính thức: APORIA — GRACE AMIDST RIFT',
        'Dàn diễn giả truyền cảm hứng đa lĩnh vực trên sân khấu Hội trường A2, Đại học Kinh tế Quốc dân',
        'Giá vé miễn phí • Ngôn ngữ song ngữ Tiếng Anh & Tiếng Việt • 03 điểm Đoàn (sinh viên NEU) cùng nhiều phần quà hấp dẫn',
      ],
      highlightsEn: [
        'Official Theme: APORIA — GRACE AMIDST RIFT',
        'Inspiring multidisciplinary speaker lineup on the A2 Hall main stage, National Economics University',
        'Free admission • Bilingual (English & Vietnamese) • 03 Youth Union points (NEU students) & attendee gifts',
      ],
    },
  ],

  registrationConfig: {
    isOpen: false,
    statusMessage: 'Vé Early Bird TEDx NEU 2026: APORIA đã hết vé!',
    statusMessageEn: 'Early Bird tickets for TEDx NEU 2026: APORIA are sold out!',
    subMessage:
      'Hạng vé Early Bird hiện đã hết chỗ và cổng đăng ký đã đóng. Theo dõi Fanpage TEDx NEU để cập nhật đợt mở đơn vé General sớm nhất.',
    subMessageEn:
      'Early Bird tickets are sold out and registration is now closed. Follow the TEDx NEU Fanpage for General ticket launch updates.',
    registrationUrl: 'https://www.facebook.com/tedxneu',
    shortUrl: 'https://www.facebook.com/tedxneu',
  },

  philosophy: {
    title: 'Ý nghĩa của Triển lãm',
    opening:
      'Triển lãm “RẠN” dẫn dắt người xem qua hành trình khám phá sự hình thành, giới hạn và khai mở của nhận thức. Lấy cảm hứng từ học thuyết Bounded Rationality (Tính hợp lý có giới hạn), triển lãm đặt ra câu hỏi: Liệu điều ta tin là đúng có phải là toàn bộ sự thật, hay chỉ là điều hợp lý nhất trong giới hạn nhận thức của chính mình?',
    phases: [
      {
        title: 'Phase 01 – Khải',
        body: 'Hành trình bắt đầu từ điểm khởi nguyên của nhận thức. Thông qua những trải nghiệm, giáo dục, văn hóa và các mối quan hệ, mỗi con người dần hình thành hệ giá trị, niềm tin và cách lý giải thế giới. Đây là giai đoạn nhận thức được kiến tạo, tạo nên lăng kính riêng để mỗi người quan sát thực tại.',
      },
      {
        title: 'Phase 02 – Ngưỡng',
        body: 'Khi những lăng kính ấy đối diện với vô vàn luồng thông tin và các góc nhìn khác biệt, con người dần hình thành những "bong bóng thông tin" và hệ quy chiếu khép kín. Sự khác biệt trong nhận thức dẫn đến mâu thuẫn, định kiến và bế tắc, đưa con người đến trạng thái APORIA – khoảnh khắc nhận ra giới hạn của chính mình nhưng vẫn chưa tìm thấy một lời giải mới.',
      },
      {
        title: 'Phase 03 – Rạng',
        body: 'Từ chính những giới hạn ấy, con người bắt đầu mở lòng trước các góc nhìn khác nhau. Những vết rạn không còn chỉ là dấu hiệu của chia cắt mà trở thành nơi ánh sáng của sự thấu cảm, lòng bao dung và kết nối có thể đi qua. Đây không phải là hành trình tìm ra một chân lý tuyệt đối, mà là hành trình học cách chấp nhận rằng mỗi góc nhìn đều chỉ phản ánh một phần của thực tại.',
      },
    ],
    closing:
      'Khép lại hành trình, “RẠN” không mong người xem bước ra với một đáp án duy nhất, mà với một cách nhìn cởi mở hơn về thế giới. Bởi đôi khi, điều giúp con người đến gần nhau không phải là cùng chia sẻ một niềm tin, mà là đủ khiêm nhường để nhận ra giới hạn trong chính nhận thức của mình và đủ bao dung để lắng nghe những góc nhìn khác biệt.',
  },

  philosophyEn: {
    title: 'Exhibition Philosophy',
    opening:
      'The “RẠN” Exhibition guides visitors through the formation, boundaries, and awakening of human perception. Inspired by Bounded Rationality, it asks: Is what we believe to be right the whole truth, or merely what seems most reasonable within the limits of our own mind?',
    phases: [
      {
        title: 'Phase 01 – Khải (Awakening)',
        body: 'The journey begins at the origin of perception. Through lived experiences, education, culture, and relationships, each person constructs a system of values and beliefs — a personal lens through which reality is interpreted.',
      },
      {
        title: 'Phase 02 – Ngưỡng (Threshold)',
        body: 'When those lenses collide with endless streams of information and conflicting viewpoints, people form echo chambers and closed frames of reference. Friction and prejudice lead to APORIA — realizing our own limits before a new answer is found.',
      },
      {
        title: 'Phase 03 – Rạng (Dawn)',
        body: 'Out of those very boundaries, we begin opening up to different perspectives. Cracks are no longer signs of division, but pathways where empathy, grace, and human connection shine through — accepting that every viewpoint reflects part of reality.',
      },
    ],
    closing:
      'At the end of the journey, “RẠN” does not ask visitors to leave with a single answer, but with a more open way of seeing the world — humble enough to recognize our own cognitive limits and gracious enough to listen.',
  },

  faq: [
    {
      q: "Triển lãm 'RẠN' và sự kiện chính TEDx NEU 2026: APORIA có mối liên hệ như thế nào?",
      qEn: "How are the 'RẠN' Exhibition and the TEDx NEU 2026: APORIA Main Event connected?",
      a: "Triển lãm 'RẠN' (đã diễn ra từ 17h30 - 20h45, ngày 26/11/2026 tại Sảnh phía ngoài phòng Hội thảo B101-102, Hầm B1, Đại học Kinh tế Quốc dân) là không gian triển lãm nghệ thuật tương tác dẫn dắt người tham quan qua 3 giai đoạn Khải – Ngưỡng – Rạng. Sự kiện chính TEDx NEU 2026: APORIA (Grace Amidst Rift) là chương trình diễn thuyết chính thức vào 17h30 - 21h30, Thứ Sáu, ngày 18/12/2026 tại Hội trường A2, Tòa A2, Đại học Kinh tế Quốc dân.",
      aEn: "The 'RẠN' Exhibition (held 17:30 – 20:45 on Nov 26, 2026 at the Foyer outside Seminar Rooms B101–102, Basement B1, NEU) guided visitors through 3 stages: Khải – Ngưỡng – Rạng. The Main Event TEDx NEU 2026: APORIA (Grace Amidst Rift) is the flagship speaker conference taking place 17:30 – 21:30, Friday, December 18, 2026 at A2 Hall, Building A2, National Economics University.",
    },
    {
      q: 'Thời gian, địa điểm, giá vé và quyền lợi khi tham gia TEDx NEU 2026: APORIA là gì?',
      qEn: 'What are the time, venue, ticket price, and benefits of TEDx NEU 2026: APORIA?',
      a: 'Chương trình diễn thuyết TEDx NEU 2026: APORIA diễn ra từ 17h30 - 21h30, Thứ Sáu, ngày 18/12/2026 tại Hội trường A2, Tòa A2, Đại học Kinh tế Quốc dân. Giá vé miễn phí, sử dụng ngôn ngữ Tiếng Anh & Tiếng Việt; người tham gia nhận 03 điểm Đoàn (dành cho sinh viên NEU) cùng nhiều phần quà hấp dẫn khác.',
      aEn: 'TEDx NEU 2026: APORIA takes place from 17:30 to 21:30 on Friday, December 18, 2026 at A2 Hall, Building A2, National Economics University. Admission is free, conducted in English and Vietnamese, with 03 Youth Union points (for NEU students) and exciting attendee gifts.',
    },
    {
      q: 'Làm thế nào để đăng ký nhận vé tham dự TEDx NEU 2026: APORIA?',
      qEn: 'How can I register for TEDx NEU 2026: APORIA tickets?',
      a: 'Đợt vé Early Bird hiện đã hết vé và đóng đơn đăng ký. Đợt mở đơn vé General sẽ được Ban Tổ chức công bố chính thức trên Fanpage TEDx NEU trong thời gian sớm nhất.',
      aEn: 'Early Bird tickets are now sold out and registration has closed. General ticket registration will be officially announced soon on the TEDx NEU Fanpage.',
    },
    {
      q: 'Lộ trình trải nghiệm tại không gian Triển lãm RẠN gồm những hoạt động nào?',
      qEn: 'What activities are included in the RẠN Exhibition experience route?',
      a: 'Khách tham quan di chuyển theo lộ trình 10 chặng qua 3 Phase: Phase 1 – Khải (Hoạt động Tinh Khảm), Phase 2 – Ngưỡng (Hoạt động Giao Ranh & Rạn Sinh), và Phase 3 – Rạng (nhận kính lọc màu tại Bàn 1 để trải nghiệm Chiếu Tự & Nhãn Rạng trước khi hoàn kính tại Bàn 2).',
      aEn: 'Visitors follow a 10-station route across 3 Phases: Phase 1 – Khải (Tinh Khảm), Phase 2 – Ngưỡng (Giao Ranh & Rạn Sinh), and Phase 3 – Rạng (pick up Anaglyph glasses at Desk 1 to experience Chiếu Tự & Nhãn Rạng before returning them at Desk 2).',
    },
  ],
};
