import React, { useState } from 'react';
import { HelpCircle, ChevronDown } from 'lucide-react';
import { EXHIBITION_DATA } from '../../data/exhibitionData';
import { useLanguage } from '../../context/LanguageContext';

export default function FaqSection() {
  const { lang } = useLanguage();
  const [openIdx, setOpenIdx] = useState(0);

  const toggle = (idx) => {
    setOpenIdx(openIdx === idx ? -1 : idx);
  };

  return (
    <section
      id="faq"
      className="py-20 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 relative overflow-x-clip font-manrope"
    >
      {/* Header */}
      <div className="text-center mb-14">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/20 text-[#F0DCC0] text-xs font-unbounded font-semibold uppercase tracking-widest mb-4">
          <HelpCircle className="w-3.5 h-3.5 text-[#EB0028]" />
          <span>{lang === 'vi' ? 'Giải đáp thắc mắc' : 'Frequently Asked Questions'}</span>
        </div>
        <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black font-unbounded text-white tracking-tight">
          {lang === 'vi' ? 'Câu hỏi thường gặp' : 'Common Questions'}
        </h2>
        <p className="mt-3 text-sm sm:text-base text-zinc-300">
          {lang === 'vi'
            ? 'Những thông tin cần biết về Triển lãm "RẠN" và Sự kiện chính TEDx NEU: Aporia.'
            : 'Essential information about the “RẠN” Exhibition and the TEDx NEU 2026: APORIA Main Event.'}
        </p>
      </div>

      {/* Accordion */}
      <div className="space-y-4">
        {EXHIBITION_DATA.faq.map((item, idx) => {
          const isOpen = openIdx === idx;
          return (
            <div
              key={idx}
              className={`rounded-2xl border transition-all duration-300 overflow-hidden ${
                isOpen
                  ? 'glass-psd-panel border-[#EB0028]/50 shadow-xl'
                  : 'bg-[#0a122e]/60 border-white/15 hover:border-white/30'
              }`}
            >
              <button
                type="button"
                onClick={() => toggle(idx)}
                className="w-full min-h-[48px] p-5 sm:p-6 text-left flex items-center justify-between gap-4 font-unbounded font-bold text-xs sm:text-sm md:text-base text-white cursor-pointer"
              >
                <span>{lang === 'en' && item.qEn ? item.qEn : item.q}</span>
                <ChevronDown
                  className={`w-5 h-5 text-[#F0DCC0] shrink-0 transition-transform duration-300 ${
                    isOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {isOpen && (
                <div className="px-5 pb-5 sm:px-6 sm:pb-6 text-xs sm:text-sm text-zinc-200 leading-relaxed border-t border-white/15 pt-4 font-manrope">
                  {lang === 'en' && item.aEn ? item.aEn : item.a}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
