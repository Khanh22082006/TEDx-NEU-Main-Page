import React from 'react';
import { EXHIBITION_DATA } from '../../data/exhibitionData';
import { Mail, MapPin, Globe, Sparkles, ExternalLink, Phone, Play, Camera, Music2 } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

export default function Footer() {
  const { lang } = useLanguage();
  return (
    <footer className="bg-[#030510] border-t border-white/15 text-zinc-300 pt-16 pb-12 mt-16 relative overflow-x-clip font-manrope">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-12 border-b border-white/15">
          {/* Col 1: Official Logo Brand & Disclaimer */}
          <div className="md:col-span-5 space-y-4">
            <img
              src="/assets/images/LOGO%20TEDx%20NEU%20(TR%E1%BA%AENG).png"
              alt="TEDx NEU Logo"
              className="h-7 sm:h-8 w-auto block mb-2"
            />

            <p className="font-unbounded text-xs sm:text-sm text-[#F0DCC0] font-bold tracking-wide">
              {lang === 'vi'
                ? EXHIBITION_DATA.meta.eventTitle
                : 'Exhibition: RẠN & TEDx NEU 2026: APORIA'}
            </p>

            <p className="text-xs text-zinc-300 leading-relaxed max-w-sm">
              {lang === 'vi'
                ? 'Triển lãm nghệ thuật tương tác RẠN và sự kiện chính TEDx NEU 2026: APORIA — Grace Amidst Rift: Hành trình khai mở nhận thức theo học thuyết Bounded Rationality.'
                : 'Interactive Art Exhibition RẠN and Main Event TEDx NEU 2026: APORIA — Grace Amidst Rift: An awareness journey inspired by Bounded Rationality.'}
            </p>

            <div className="p-3.5 rounded-xl bg-[#0a122e]/60 border border-white/15 text-[11px] text-zinc-300">
              <p className="font-semibold text-white mb-1">TEDx License Disclaimer:</p>
              <p className="leading-normal">
                {lang === 'vi'
                  ? 'This independent TEDx event is operated under license from TED. Mọi quyền tác phẩm và thông điệp thuộc về Ban Tổ Chức TEDx NEU.'
                  : 'This independent TEDx event is operated under license from TED. All creative works and messages belong to the TEDx NEU Organizing Committee.'}
              </p>
            </div>
          </div>

          {/* Col 2: Hai sự kiện TEDx NEU 2026 */}
          <div className="md:col-span-4 space-y-3">
            <div className="text-xs font-unbounded tracking-wider text-white font-bold">
              {lang === 'vi' ? 'SỰ KIỆN TEDx NEU 2026' : 'TEDx NEU 2026 EVENTS'}
            </div>
            <div className="space-y-3 text-xs">
              <div className="p-3.5 rounded-xl bg-[#0a122e]/60 border border-white/15 space-y-1.5">
                <div className="font-bold text-[#F0DCC0] font-unbounded text-xs">
                  {lang === 'vi' ? '1. Triển lãm nghệ thuật: RẠN' : '1. Interactive Art Exhibition: RẠN'}
                </div>
                <div className="text-zinc-200">
                  {lang === 'vi'
                    ? 'Thời gian: 17h30 - 20h45, 26/11/2026'
                    : 'Time: 17:30 – 20:45, Nov 26, 2026'}
                </div>
                <div className="text-zinc-300">
                  {lang === 'vi'
                    ? 'Địa điểm: Sảnh phía ngoài phòng Hội thảo B101-102, Hầm B1, NEU'
                    : 'Venue: Foyer outside Seminar Rooms B101–102, Basement B1, NEU'}
                </div>
                <div className="text-[11px] text-amber-300">
                  {lang === 'vi' ? 'Quyền lợi: 3 điểm Đoàn' : 'Benefit: 3 Youth Union points'}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-[#0a122e]/60 border border-[#EB0028]/35 space-y-1.5">
                <div className="font-bold text-red-400 font-unbounded text-xs">
                  {lang === 'vi' ? '2. Sự kiện chính: TEDx NEU 2026: APORIA' : '2. Main Event: TEDx NEU 2026: APORIA'}
                </div>
                <div className="text-zinc-200">
                  {lang === 'vi'
                    ? 'Thời gian: 17h30 - 21h30, Thứ Sáu, 18/12/2026'
                    : 'Time: 17:30 – 21:30, Friday, Dec 18, 2026'}
                </div>
                <div className="text-zinc-300">
                  {lang === 'vi'
                    ? 'Địa điểm: Hội trường A2, Tòa A2, Đại học Kinh tế Quốc dân (NEU)'
                    : 'Venue: A2 Hall, Building A2, National Economics University (NEU)'}
                </div>
                <div className="text-[11px] text-amber-300">
                  {lang === 'vi'
                    ? 'Giá vé: Miễn phí • 03 điểm Đoàn (SV NEU) & quà tặng'
                    : 'Admission: Free • 03 Youth Union points (NEU) & gifts'}
                </div>
              </div>
            </div>
          </div>

          {/* Col 3: Địa điểm & liên hệ */}
          <div className="md:col-span-3 space-y-3 text-xs">
            <div className="text-xs font-unbounded uppercase tracking-wider text-white font-bold">
              {lang === 'vi' ? 'Địa điểm & liên hệ' : 'Venue & Contact'}
            </div>
            <div className="space-y-2.5 text-zinc-300">
              <div className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-[#EB0028] shrink-0 mt-0.5" />
                <span>
                  {lang === 'vi'
                    ? 'Hội trường A2, Tòa A2, Đại học Kinh tế Quốc dân (NEU), 207 Giải Phóng, Hà Nội'
                    : 'A2 Hall, Building A2, National Economics University (NEU), 207 Giai Phong, Hanoi'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#EB0028] shrink-0" />
                <a
                  href="mailto:tedxneu.event@gmail.com"
                  className="hover:text-white transition-colors"
                >
                  tedxneu.event@gmail.com
                </a>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-[#EB0028] shrink-0" />
                <a
                  href={EXHIBITION_DATA.contact.phoneHref}
                  className="hover:text-white transition-colors"
                >
                  {EXHIBITION_DATA.contact.phoneDisplay}
                </a>
              </div>
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-[#EB0028] shrink-0" />
                <a
                  href={EXHIBITION_DATA.contact.fanpageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-white transition-colors flex items-center gap-1"
                >
                  <span>fb.com/tedxneu</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-1 text-[11px]">
                <a
                  href={EXHIBITION_DATA.contact.youtubeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:text-white transition-colors"
                >
                  <Play className="w-3.5 h-3.5 text-[#EB0028]" />
                  <span>YouTube</span>
                </a>
                <a
                  href={EXHIBITION_DATA.contact.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:text-white transition-colors"
                >
                  <Camera className="w-3.5 h-3.5 text-[#EB0028]" />
                  <span>{EXHIBITION_DATA.contact.instagramHandle}</span>
                </a>
                <a
                  href={EXHIBITION_DATA.contact.tiktokUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:text-white transition-colors"
                >
                  <Music2 className="w-3.5 h-3.5 text-[#EB0028]" />
                  <span>TikTok</span>
                </a>
              </div>
            </div>

            <div className="pt-2 text-[11px] text-[#F0DCC0] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#EB0028]" />
              <span>TEDx NEU 2026: APORIA — Grace Amidst Rift</span>
            </div>
          </div>
        </div>

        {/* Bottom copyright */}
        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between text-xs text-zinc-400 gap-4">
          <div>
            © {EXHIBITION_DATA.meta.year} TEDx NEU. All rights reserved.
          </div>
          <div className="text-center sm:text-right text-[11px]">
            {lang === 'vi'
              ? 'Triển lãm "RẠN" & TEDx NEU 2026: APORIA – Grace Amidst Rift'
              : 'RẠN Exhibition & TEDx NEU 2026: APORIA – Grace Amidst Rift'}
          </div>
        </div>
      </div>
    </footer>
  );
}
