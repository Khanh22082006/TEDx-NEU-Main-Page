import React, { useState, useEffect } from 'react';
import { ExternalLink, MapPin, Sparkles, CheckCircle2, Calendar, Ticket, Globe, Award } from 'lucide-react';
import defaultFeed from '../../data/fanpageUpdates.json';
import { EXHIBITION_DATA, getAporiaRegistrationPhase } from '../../data/exhibitionData';
import { useLanguage } from '../../context/LanguageContext';

function getInitialTicketStatus() {
  const live = typeof window !== 'undefined' ? window.__TEDX_BOOTSTRAP__?.updates?.ticketStatus : null;
  return live || defaultFeed?.ticketStatus || null;
}

export default function AporiaShowcaseSection() {
  const { lang } = useLanguage();
  const aporia = EXHIBITION_DATA.events[1];
  const [ticketStatus, setTicketStatus] = useState(getInitialTicketStatus);

  useEffect(() => {
    let active = true;
    if (typeof fetch !== 'function') return undefined;
    const loadStatus = () => {
      fetch('/api/fanpage-updates', { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (active && data?.ticketStatus) {
            setTicketStatus(data.ticketStatus);
          }
        })
        .catch(() => {});
    };
    loadStatus();
    const timer = setInterval(loadStatus, 5 * 60 * 1000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const regPhase = getAporiaRegistrationPhase(new Date(), { ticketStatus });
  const isEarlyBirdOpen = regPhase === 'early-bird-open';
  const isGeneralOpen = regPhase === 'general-open';
  const isGeneralClosed = regPhase === 'general-closed';

  return (
    <section
      id="su-kien-chinh"
      data-testid="aporia-showcase-section"
      className="py-12 sm:py-20 px-4 sm:px-8 max-w-7xl mx-auto scroll-mt-32"
    >
      <div className="glass-psd-panel rounded-3xl overflow-hidden border border-[#EB0028]/35 shadow-2xl grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-6 relative min-h-[240px] sm:min-h-[320px] bg-[#080d24]">
          <img
            src="/assets/images/aporia-banner.jpg?v=20261127"
            alt="TEDx NEU 2026: APORIA — Grace Amidst Rift"
            loading="eager"
            decoding="sync"
            className="w-full h-full object-cover object-center"
          />
        </div>

        <div className="lg:col-span-6 p-6 sm:p-8 lg:p-10 flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#EB0028]/20 border border-[#EB0028]/45 text-red-200 text-[11px] font-unbounded font-bold tracking-wider">
              <Sparkles className="w-3.5 h-3.5 text-[#EB0028]" />
              <span>{lang === 'vi' ? 'SỰ KIỆN CHÍNH • MAIN EVENT' : 'MAIN EVENT • TEDx NEU 2026'}</span>
            </div>

            <h2 className="font-unbounded font-black text-2xl sm:text-3xl lg:text-4xl text-white leading-tight">
              TEDx NEU 2026: APORIA
            </h2>

            <div className="p-4 rounded-2xl bg-[#050715]/80 border border-white/15 space-y-2 text-xs sm:text-sm font-manrope">
              <div className="flex items-start gap-2.5 text-white font-semibold">
                <Calendar className="w-4 h-4 text-[#EB0028] shrink-0 mt-0.5" />
                <span>{lang === 'vi' ? aporia.time : aporia.timeEn}</span>
              </div>
              <div className="flex items-start gap-2.5 text-sky-200 font-semibold">
                <MapPin className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                <span>{lang === 'vi' ? aporia.venue : aporia.venueEn}</span>
              </div>
              <div className="flex items-start gap-2.5 text-emerald-300 font-semibold">
                <Ticket className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  {lang === 'vi'
                    ? `Giá vé: ${aporia.price} • Ngôn ngữ: ${aporia.languages}`
                    : `Admission: ${aporia.priceEn} • Languages: ${aporia.languagesEn}`}
                </span>
              </div>
              <div className="flex items-start gap-2.5 text-[#F0DCC0] font-bold">
                <Award className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>{lang === 'vi' ? aporia.benefit : aporia.benefitEn}</span>
              </div>
            </div>

            <ul className="space-y-2 text-xs sm:text-sm font-manrope text-zinc-300">
              {(lang === 'vi' ? aporia.highlights : aporia.highlightsEn).map((item, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#EB0028] shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-2">
            {isGeneralOpen ? (
              <>
                <a
                  href={ticketStatus.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="aporia-general-cta"
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-[#EB0028] to-[#9E1B2D] hover:brightness-110 text-white font-unbounded font-bold text-xs sm:text-sm shadow-xl transition-all"
                >
                  <Ticket className="w-4 h-4 shrink-0" />
                  <span>
                    {lang === 'vi'
                      ? 'ĐĂNG KÝ VÉ GENERAL • TEDx NEU 2026: APORIA'
                      : 'REGISTER FOR GENERAL TICKETS • TEDx NEU 2026'}
                  </span>
                  <ExternalLink className="w-4 h-4 shrink-0" />
                </a>
                {ticketStatus?.windowText && (
                  <p className="text-[11px] font-manrope text-emerald-200/90 flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {lang === 'vi'
                        ? `Mở đơn General: ${ticketStatus.windowText}`
                        : `General registration: ${ticketStatus.windowText}`}
                    </span>
                  </p>
                )}
              </>
            ) : isEarlyBirdOpen ? (
              <>
                <a
                  href={aporia.earlyBird.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-[#EB0028] to-[#9E1B2D] hover:brightness-110 text-white font-unbounded font-bold text-xs sm:text-sm shadow-xl transition-all"
                >
                  <Ticket className="w-4 h-4 shrink-0" />
                  <span>
                    {lang === 'vi'
                      ? 'ĐĂNG KÝ VÉ EARLY BIRD • TEDx NEU 2026: APORIA'
                      : 'REGISTER FOR EARLY BIRD TICKETS • TEDx NEU 2026'}
                  </span>
                  <ExternalLink className="w-4 h-4 shrink-0" />
                </a>
                <p className="text-[11px] font-manrope text-amber-200/90 flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {lang === 'vi'
                      ? `Mở đơn Early Bird: ${aporia.earlyBird.windowVi} (có thể đóng sớm khi hết vé)`
                      : `Early Bird window: ${aporia.earlyBird.windowEn} (closes automatically once filled)`}
                  </span>
                </p>
              </>
            ) : (
              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-zinc-800/80 text-zinc-400 font-unbounded font-bold text-xs sm:text-sm border border-white/15 opacity-60 cursor-not-allowed select-none"
                >
                  <Ticket className="w-4 h-4 shrink-0" />
                  <span>
                    {isGeneralClosed
                      ? lang === 'vi'
                        ? 'ĐÃ ĐÓNG ĐƠN VÉ GENERAL • TEDx NEU 2026: APORIA'
                        : 'GENERAL REGISTRATION CLOSED • TEDx NEU 2026: APORIA'
                      : lang === 'vi'
                        ? 'ĐÃ HẾT VÉ EARLY BIRD • TEDx NEU 2026: APORIA'
                        : 'EARLY BIRD SOLD OUT • TEDx NEU 2026: APORIA'}
                  </span>
                </button>
                <div>
                  <a
                    href="https://www.facebook.com/tedxneu"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/25 text-white font-unbounded font-bold text-xs sm:text-sm transition-all"
                  >
                    <span>
                      {lang === 'vi'
                        ? 'THEO DÕI ĐỢT VÉ GENERAL TRÊN FANPAGE TEDx NEU'
                        : 'FOLLOW GENERAL TICKET LAUNCH ON TEDx NEU FANPAGE'}
                    </span>
                    <ExternalLink className="w-4 h-4 shrink-0" />
                  </a>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
