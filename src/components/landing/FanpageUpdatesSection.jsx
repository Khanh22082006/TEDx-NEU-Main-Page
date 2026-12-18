import React, { useState, useEffect } from 'react';
import { ExternalLink, Newspaper, Calendar, Globe, ChevronLeft, ChevronRight } from 'lucide-react';
import defaultFeed from '../../data/fanpageUpdates.json';
import { useLanguage } from '../../context/LanguageContext';
import { normalizeTedxCase } from '../../utils/formatTedx';

const PAGE_SIZE = 3;

function getInitialFeed() {
  const live = typeof window !== 'undefined' ? window.__TEDX_BOOTSTRAP__?.updates : null;
  return live && Array.isArray(live.posts) && live.posts.length > 0 ? live : defaultFeed;
}

export function getCompactPageItems(currentPage, totalPages) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i);
  }
  const pages = new Set([0, totalPages - 1, currentPage - 1, currentPage, currentPage + 1]);
  const sorted = [...pages].filter((p) => p >= 0 && p < totalPages).sort((a, b) => a - b);
  const items = [];
  for (let i = 0; i < sorted.length; i += 1) {
    if (i > 0 && sorted[i] - sorted[i - 1] > 1) {
      items.push('ellipsis');
    }
    items.push(sorted[i]);
  }
  return items;
}

export default function FanpageUpdatesSection() {
  const { lang } = useLanguage();
  const [feed, setFeed] = useState(getInitialFeed);
  const [currentPage, setCurrentPage] = useState(0);

  useEffect(() => {
    let active = true;
    if (typeof fetch !== 'function') return undefined;

    const loadUpdates = () => {
      fetch('/api/fanpage-updates', { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (active && Array.isArray(data?.posts) && data.posts.length > 0) {
            setFeed(data);
          }
        })
        .catch(() => {});
    };

    loadUpdates();
    let lastFetchAt = Date.now();
    const refreshIfStale = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastFetchAt > 60_000) {
        lastFetchAt = Date.now();
        loadUpdates();
      }
    };
    const refreshTimer = setInterval(() => {
      lastFetchAt = Date.now();
      loadUpdates();
    }, 15 * 60 * 1000);
    document.addEventListener('visibilitychange', refreshIfStale);
    window.addEventListener('focus', refreshIfStale);
    return () => {
      active = false;
      clearInterval(refreshTimer);
      document.removeEventListener('visibilitychange', refreshIfStale);
      window.removeEventListener('focus', refreshIfStale);
    };
  }, []);

  const allPosts = (feed.posts || []).filter(
    (p) => p && p.kind !== 'extended' && (!p.url || p.url.includes('facebook.com'))
  );
  const totalPages = Math.max(1, Math.ceil(allPosts.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages - 1);
  const posts = allPosts.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);
  const pageItems = getCompactPageItems(safePage, totalPages);
  const extendedPosts = Array.isArray(feed.extendedPosts) ? feed.extendedPosts : [];
  const ecosystemLinks = Array.isArray(feed.ecosystemLinks) ? feed.ecosystemLinks : [];

  const handlePrevPage = () => setCurrentPage((p) => Math.max(0, p - 1));
  const handleNextPage = () => setCurrentPage((p) => Math.min(totalPages - 1, p + 1));

  return (
    <section
      id="cap-nhat-fanpage"
      data-testid="fanpage-updates-section"
      className="py-16 sm:py-24 px-4 sm:px-8 max-w-7xl mx-auto scroll-mt-32"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
        <div className="space-y-3">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/20 text-xs font-unbounded tracking-wider text-sky-300 uppercase">
            <Newspaper className="w-3.5 h-3.5 text-[#EB0028]" />
            <span>{lang === 'vi' ? 'TIN TỨC & CẬP NHẬT' : 'NEWS & UPDATES'}</span>
          </div>
          <h2 className="font-unbounded font-black text-2xl sm:text-4xl lg:text-5xl text-white tracking-tight">
            {lang === 'vi' ? 'Cập nhật từ Fanpage TEDx NEU' : 'Latest from TEDx NEU Fanpage'}
          </h2>
        </div>

        <a
          href={feed.pageUrl || 'https://www.facebook.com/tedxneu'}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="fanpage-follow-btn"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/25 text-xs sm:text-sm font-unbounded font-bold text-white transition-all shrink-0 self-start sm:self-auto"
        >
          <span>{lang === 'vi' ? 'THEO DÕI FANPAGE' : 'FOLLOW FANPAGE'}</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
        {posts.map((post) => (
          <article
            key={post.id}
            className="glass-psd-panel rounded-3xl overflow-hidden flex flex-col md:h-[536px] border border-white/20 hover:border-white/40 transition-all shadow-xl"
          >
            {post.image && (
              <div className="aspect-[5/3] w-full shrink-0 overflow-hidden bg-[#050715]">
                <img
                  src={post.image}
                  alt={lang === 'en' && post.titleEn ? post.titleEn : post.title}
                  loading="eager"
                  decoding="sync"
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = '/assets/slides/slide-01/bg.webp?v=20261123';
                  }}
                  className="w-full h-full object-contain object-center"
                />
              </div>
            )}
            <div className="flex-1 min-h-0 p-5 sm:p-6 pb-2 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2 text-[11px] font-manrope shrink-0">
                <span className="px-2.5 py-0.5 rounded-full bg-[#EB0028]/20 border border-[#EB0028]/40 text-red-200 font-bold">
                  {normalizeTedxCase(lang === 'en' && post.tagEn ? post.tagEn : post.tag)}
                </span>
                {post.publishedAt && (
                  <span className="inline-flex items-center gap-1 text-zinc-400">
                    <Calendar className="w-3 h-3" />
                    <span>{post.publishedAt}</span>
                  </span>
                )}
              </div>
              <h3 className="font-unbounded font-bold text-sm sm:text-base text-white leading-snug min-h-[3.5rem] shrink-0">
                {normalizeTedxCase(lang === 'en' && post.titleEn ? post.titleEn : post.title)}
              </h3>
              <p className="font-manrope text-xs sm:text-sm text-zinc-300 leading-relaxed overflow-hidden">
                {normalizeTedxCase(lang === 'en' && post.summaryEn ? post.summaryEn : post.summary)}
              </p>
            </div>

            <div className="shrink-0 mt-auto px-5 sm:px-6 pb-5 pt-2">
              <a
                href={post.url || 'https://www.facebook.com/tedxneu'}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-unbounded font-bold text-amber-300 hover:text-white transition-colors"
              >
                <span>
                  {post.kind === 'extended' || (post.url && !post.url.includes('facebook.com'))
                    ? (lang === 'vi' ? 'Đọc bài gốc' : 'Read original article')
                    : (lang === 'vi' ? 'Đọc trên Fanpage' : 'Read on Facebook')}
                </span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </article>
        ))}
      </div>

      {totalPages > 1 && (
        <div
          data-testid="news-pagination-bar"
          className="mt-8 flex items-center justify-center gap-2"
        >
          <button
            type="button"
            data-testid="news-prev-bottom"
            onClick={handlePrevPage}
            disabled={safePage === 0}
            aria-label={lang === 'vi' ? '3 tin trước' : 'Previous 3'}
            className="w-9 h-9 rounded-xl bg-white/8 border border-white/20 flex items-center justify-center text-white hover:bg-white/15 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          {pageItems.map((item, idx) =>
            item === 'ellipsis' ? (
              <span
                key={`ellipsis-${idx}`}
                className="px-1.5 text-xs font-unbounded text-zinc-400 select-none"
              >
                …
              </span>
            ) : (
              <button
                key={item}
                type="button"
                data-testid={`news-page-btn-${item + 1}`}
                onClick={() => setCurrentPage(item)}
                className={`min-w-[36px] h-9 px-2.5 rounded-xl font-unbounded font-bold text-xs border transition-all cursor-pointer ${
                  safePage === item
                    ? 'bg-[#EB0028] border-[#EB0028] text-white shadow-lg'
                    : 'bg-white/8 border-white/15 text-zinc-300 hover:bg-white/15 hover:text-white'
                }`}
              >
                {item + 1}
              </button>
            )
          )}
          <button
            type="button"
            data-testid="news-next-bottom"
            onClick={handleNextPage}
            disabled={safePage >= totalPages - 1}
            aria-label={lang === 'vi' ? '3 tin sau' : 'Next 3'}
            className="w-9 h-9 rounded-xl bg-white/8 border border-white/20 flex items-center justify-center text-white hover:bg-white/15 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Temporarily hidden: Related news ("Tin liên quan:") strip */}
      {false && extendedPosts.length > 0 && (
        <div
          data-testid="extended-news-strip"
          className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 px-3.5 py-2.5 rounded-xl bg-white/[0.03] border border-white/10 text-[11px] text-zinc-400"
        >
          <span className="font-unbounded font-bold uppercase tracking-wider text-zinc-300 shrink-0">
            {lang === 'vi' ? 'Tin liên quan:' : 'Related news:'}
          </span>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
            {extendedPosts.slice(0, 4).map((ext) => (
              <a
                key={ext.id}
                href={ext.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 hover:text-amber-300 transition-colors truncate max-w-[260px]"
              >
                <span className="text-[10px] font-bold text-zinc-300 shrink-0">
                  [{lang === 'en' && ext.tagEn ? ext.tagEn : ext.tag}]
                </span>
                <span className="truncate">
                  {lang === 'en' && ext.titleEn ? ext.titleEn : ext.title}
                </span>
              </a>
            ))}
          </div>
        </div>
      )}

      {ecosystemLinks.length > 0 && (
        <div
          data-testid="ecosystem-links-strip"
          className="mt-10 pt-8 border-t border-white/15 space-y-4"
        >
          <div className="flex items-center gap-2 text-xs font-unbounded font-bold uppercase tracking-wider text-zinc-300">
            <Globe className="w-4 h-4 text-[#EB0028]" />
            <span>
              {lang === 'vi'
                ? 'Mạng lưới & Hệ sinh thái liên kết'
                : 'Connected Ecosystem & Chapters'}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {ecosystemLinks.map((eco) => (
              <a
                key={eco.id}
                href={eco.url}
                target="_blank"
                rel="noopener noreferrer"
                className="glass-psd-panel rounded-2xl p-3.5 border border-white/15 hover:border-[#EB0028]/50 transition-all flex flex-col justify-between gap-2 group"
              >
                <div>
                  <span className="inline-block px-2 py-0.5 rounded-full bg-white/10 text-[10px] font-unbounded font-bold text-amber-200 mb-1.5">
                    {eco.tag?.[lang] || eco.tag?.vi}
                  </span>
                  <p className="font-unbounded font-bold text-xs text-white group-hover:text-amber-200 transition-colors leading-snug">
                    {eco.name?.[lang] || eco.name?.vi}
                  </p>
                  <p className="text-[11px] text-zinc-400 mt-0.5">
                    {eco.role?.[lang] || eco.role?.vi}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-300 group-hover:text-white">
                  <span>{lang === 'vi' ? 'Truy cập' : 'Visit'}</span>
                  <ExternalLink className="w-3 h-3" />
                </span>
              </a>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
