import React from 'react';
import { EXHIBITION_DATA } from '../../data/exhibitionData';
import { useLanguage } from '../../context/LanguageContext';

export default function PhilosophySection() {
  const { lang } = useLanguage();
  const philosophy =
    lang === 'en' && EXHIBITION_DATA.philosophyEn
      ? EXHIBITION_DATA.philosophyEn
      : EXHIBITION_DATA.philosophy;

  return (
    <section
      id="triet-ly"
      className="py-10 sm:py-14 lg:py-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative overflow-x-clip font-manrope"
    >
      {/* Header */}
      <div className="text-center max-w-3xl mx-auto mb-8 sm:mb-10">
        <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black font-unbounded text-white tracking-tight uppercase">
          {philosophy.title}
        </h2>
      </div>

      {/* Main Content Box */}
      <div className="glass-psd-panel rounded-3xl p-5 sm:p-8 lg:p-10 shadow-2xl relative overflow-hidden">
        <div className="max-w-5xl mx-auto space-y-6 sm:space-y-8">
          {/* Opening */}
          <p className="text-base sm:text-lg md:text-xl text-zinc-100 leading-relaxed text-left">
            {philosophy.opening}
          </p>

          {/* 3 Phases */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6 pt-6 border-t border-white/15">
            {philosophy.phases.map((phase) => (
              <div
                key={phase.title}
                className="p-5 sm:p-6 rounded-2xl bg-[#050715]/75 border border-white/15 flex flex-col gap-3"
              >
                <h3 className="text-[#F0DCC0] font-unbounded text-sm sm:text-base font-bold tracking-tight">
                  {phase.title}
                </h3>
                <p className="text-xs sm:text-sm text-zinc-200 leading-relaxed">
                  {phase.body}
                </p>
              </div>
            ))}
          </div>

          {/* Closing Statement */}
          <div className="p-5 sm:p-6 rounded-2xl bg-gradient-to-r from-[#133058]/60 via-[#0a122e] to-[#050715] border-l-4 border-[#EB0028]">
            <p className="font-manrope font-medium text-sm sm:text-base md:text-lg text-[#F0DCC0] leading-relaxed">
              {philosophy.closing}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
