import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
import {
  AppWindow,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Code2,
  Cpu,
  Gamepad2,
  Globe,
  Layers,
  MessageCircle,
  Music,
  Palette,
  Sparkles,
  Wrench,
  Briefcase,
} from 'lucide-react';
import {
  hideCurrentWindow,
  InstalledApp,
  isTauriRuntime,
  launchApp,
  listInstalledApps,
} from '../lib/tauriBridge';

interface AppFanProps {
  onClose?: () => void;
}

interface CategoryVisual {
  label: string;
  gradient: string;
  accent: string;
  Icon: React.FC<{ className?: string }>;
}

const CATEGORY_ORDER = [
  'All',
  'Browsers',
  'Communication',
  'Productivity',
  'Developer',
  'Creative',
  'Media',
  'Games',
  'System',
  'Utilities',
];

const CATEGORY_VISUALS: Record<string, CategoryVisual> = {
  All: {
    label: 'All Apps',
    gradient: 'linear-gradient(145deg, #0a84ff, #6366f1)',
    accent: '#0a84ff',
    Icon: Layers,
  },
  Browsers: {
    label: 'Browsers',
    gradient: 'linear-gradient(145deg, #38bdf8, #2563eb)',
    accent: '#38bdf8',
    Icon: Globe,
  },
  Communication: {
    label: 'Communication',
    gradient: 'linear-gradient(145deg, #34d399, #10b981)',
    accent: '#30d158',
    Icon: MessageCircle,
  },
  Productivity: {
    label: 'Productivity',
    gradient: 'linear-gradient(145deg, #fbbf24, #f59e0b)',
    accent: '#f59e0b',
    Icon: Briefcase,
  },
  Developer: {
    label: 'Developer',
    gradient: 'linear-gradient(145deg, #818cf8, #4f46e5)',
    accent: '#818cf8',
    Icon: Code2,
  },
  Creative: {
    label: 'Creative',
    gradient: 'linear-gradient(145deg, #f472b6, #db2777)',
    accent: '#ec4899',
    Icon: Palette,
  },
  Media: {
    label: 'Media',
    gradient: 'linear-gradient(145deg, #fb7185, #e11d48)',
    accent: '#f43f5e',
    Icon: Music,
  },
  Games: {
    label: 'Games',
    gradient: 'linear-gradient(145deg, #a855f7, #7c3aed)',
    accent: '#a855f7',
    Icon: Gamepad2,
  },
  System: {
    label: 'System',
    gradient: 'linear-gradient(145deg, #64748b, #334155)',
    accent: '#94a3b8',
    Icon: Cpu,
  },
  Utilities: {
    label: 'Utilities',
    gradient: 'linear-gradient(145deg, #2dd4bf, #0d9488)',
    accent: '#14b8a6',
    Icon: Wrench,
  },
};

function getCategoryVisual(cat: string): CategoryVisual {
  return (
    CATEGORY_VISUALS[cat] || {
      label: cat,
      gradient: 'linear-gradient(145deg, #6366f1, #0ea5e9)',
      accent: '#0a84ff',
      Icon: AppWindow,
    }
  );
}

const FAN_SLOTS = 7;

export const AppFan: React.FC<AppFanProps> = ({ onClose }) => {
  const [apps, setApps] = useState<InstalledApp[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'apps' | 'categories'>('apps');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [scrollOffset, setScrollOffset] = useState(0);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [unfurled, setUnfurled] = useState(false);
  const categoryRailRef = useRef<HTMLDivElement>(null);

  const dismiss = useCallback(() => {
    setUnfurled(false);
    if (onClose) onClose();
    else void hideCurrentWindow();
  }, [onClose]);

  const loadApps = useCallback(() => {
    listInstalledApps()
      .then((list) => {
        setApps(list);
        setLoading(false);
      })
      .catch(() => {
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    loadApps();
    const t = window.setTimeout(() => setUnfurled(true), 24);
    return () => window.clearTimeout(t);
  }, [loadApps]);

  // Replay crisp unfurl animation every time the user opens the Dock Stack
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let active = true;
    let unlisten: (() => void) | null = null;
    listen<boolean>('app-fan-opened', () => {
      if (!active) return;
      setUnfurled(false);
      setHoveredIdx(null);
      loadApps();
      window.setTimeout(() => {
        if (active) setUnfurled(true);
      }, 28);
    })
      .then((fn) => {
        if (active) unlisten = fn;
        else fn();
      })
      .catch(() => {});
    return () => {
      active = false;
      if (unlisten) unlisten();
    };
  }, [loadApps]);

  // Build ordered category list with live counts from actual system apps
  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const app of apps) {
      const cat = app.category || 'Utilities';
      counts.set(cat, (counts.get(cat) || 0) + 1);
    }
    const ordered: { id: string; label: string; count: number }[] = [
      { id: 'All', label: 'All Apps', count: apps.length },
    ];
    for (const cat of CATEGORY_ORDER) {
      if (cat === 'All') continue;
      const count = counts.get(cat) || 0;
      if (count > 0) {
        ordered.push({ id: cat, label: getCategoryVisual(cat).label, count });
        counts.delete(cat);
      }
    }
    for (const [cat, count] of counts.entries()) {
      if (count > 0) {
        ordered.push({ id: cat, label: cat, count });
      }
    }
    return ordered;
  }, [apps]);

  // Keep selectedCategory valid if counts change
  useEffect(() => {
    if (
      selectedCategory !== 'All' &&
      !categories.some((c) => c.id === selectedCategory)
    ) {
      setSelectedCategory('All');
      setScrollOffset(0);
    }
  }, [categories, selectedCategory]);

  const filteredApps = useMemo(() => {
    if (selectedCategory === 'All') return apps;
    return apps.filter((a) => (a.category || 'Utilities') === selectedCategory);
  }, [apps, selectedCategory]);

  // Categories shown when user flips into Categories Fan mode (excludes "All")
  const fanCategories = useMemo(
    () => categories.filter((c) => c.id !== 'All'),
    [categories]
  );

  const activeListLength =
    viewMode === 'categories' ? fanCategories.length : filteredApps.length;
  const maxOffset = Math.max(0, activeListLength - FAN_SLOTS);
  const clampedOffset = Math.min(scrollOffset, maxOffset);

  const selectCategory = useCallback((catId: string) => {
    setSelectedCategory(catId);
    setViewMode('apps');
    setScrollOffset(0);
    setHoveredIdx(null);
    setUnfurled(false);
    window.setTimeout(() => setUnfurled(true), 20);
  }, []);

  const stepCategory = useCallback(
    (delta: number) => {
      if (categories.length <= 1) return;
      const idx = categories.findIndex((c) => c.id === selectedCategory);
      const nextIdx = (idx + delta + categories.length) % categories.length;
      selectCategory(categories[nextIdx].id);
    },
    [categories, selectedCategory, selectCategory]
  );

  const stepArc = useCallback(
    (delta: number) => {
      if (maxOffset <= 0) return;
      setScrollOffset((prev) => Math.max(0, Math.min(maxOffset, prev + delta)));
    },
    [maxOffset]
  );

  // Smooth wheel scrolling & arrow-key navigation along apps and categories
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        dismiss();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        stepArc(1);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        stepArc(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepCategory(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepCategory(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dismiss, stepArc, stepCategory]);

  const handleWheel = (e: React.WheelEvent) => {
    if (Math.abs(e.deltaY) < 4 && Math.abs(e.deltaX) < 4) return;
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && Math.abs(e.deltaX) > 12) {
      stepCategory(e.deltaX > 0 ? 1 : -1);
      return;
    }
    if (maxOffset > 0) {
      stepArc(e.deltaY < 0 ? 1 : -1);
    }
  };

  const handleLaunchApp = (app: InstalledApp) => {
    void launchApp(app.path);
    dismiss();
  };

  const visibleApps = filteredApps.slice(clampedOffset, clampedOffset + FAN_SLOTS);
  const visibleCats = fanCategories.slice(clampedOffset, clampedOffset + FAN_SLOTS);
  const activeCount = viewMode === 'categories' ? fanCategories.length : filteredApps.length;
  const shownCount = viewMode === 'categories' ? visibleCats.length : visibleApps.length;

  return (
    <div
      className="w-full h-full relative select-none overflow-hidden"
      onWheel={handleWheel}
      onClick={(e) => {
        if (e.target === e.currentTarget) dismiss();
      }}
    >
      {/* Curved macOS Fan Spine (rises gracefully upward along a parabolic arc) */}
      <div
        className="absolute inset-x-0 top-2 bottom-[66px] pointer-events-none"
        onClick={(e) => {
          if (e.target === e.currentTarget) dismiss();
        }}
      >
        {/* Top curved pager pill when more items sit further along the arc */}
        {clampedOffset < maxOffset && (
          <div
            className="absolute pointer-events-auto transition-all duration-300"
            style={{
              left: `${118 + Math.pow(Math.min(shownCount, FAN_SLOTS), 1.5) * 8.2}px`,
              bottom: `${Math.min(shownCount, FAN_SLOTS) * 62 + 12}px`,
            }}
          >
            <button
              type="button"
              onClick={() => stepArc(3)}
              className="solid-panel-surface rounded-full px-3 py-1.5 text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer hover:scale-105 transition-transform shadow-lg"
            >
              <ChevronUp className="w-3.5 h-3.5 text-[#0a84ff]" />
              <span>More ({activeCount - (clampedOffset + shownCount)})</span>
            </button>
          </div>
        )}

        {/* Curved Fan Items (index 0 sits closest to Dock; higher indices curve smoothly upward & outward) */}
        {(viewMode === 'categories' ? visibleCats : visibleApps).map((entry, idx) => {
          const isHovered = hoveredIdx === idx;
          // Authentic macOS parabolic Fan curve
          const curveX = Math.pow(idx, 1.52) * 8.6;
          const bottomPx = 10 + idx * 62;
          const tiltDeg = idx * 2.1;

          const isCategoryEntry = viewMode === 'categories';
          const catEntry = isCategoryEntry
            ? (entry as { id: string; label: string; count: number })
            : null;
          const appEntry = !isCategoryEntry ? (entry as InstalledApp) : null;

          const visual = getCategoryVisual(
            isCategoryEntry ? catEntry!.id : appEntry!.category || 'Utilities'
          );
          const CatIcon = visual.Icon;

          return (
            <button
              key={isCategoryEntry ? `cat-${catEntry!.id}` : `app-${appEntry!.name}-${appEntry!.path}`}
              type="button"
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx((prev) => (prev === idx ? null : prev))}
              onClick={() => {
                if (isCategoryEntry && catEntry) {
                  selectCategory(catEntry.id);
                } else if (appEntry) {
                  handleLaunchApp(appEntry);
                }
              }}
              className="absolute pointer-events-auto flex items-center gap-3 text-left cursor-pointer group focus:outline-none"
              style={{
                left: `${104 + curveX}px`,
                bottom: `${bottomPx}px`,
                transformOrigin: 'left center',
                opacity: unfurled ? 1 : 0,
                transform: unfurled
                  ? `translate3d(${isHovered ? 8 : 0}px, ${isHovered ? -3 : 0}px, 0) rotate(${
                      isHovered ? 0 : tiltDeg
                    }deg) scale(${isHovered ? 1.045 : 1})`
                  : `translate3d(-16px, ${34 + idx * 18}px, 0) rotate(-6deg) scale(0.84)`,
                transition:
                  'transform 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease',
                transitionDelay: unfurled ? `${idx * 22}ms` : '0ms',
                zIndex: isHovered ? 40 : 20 - idx,
              }}
            >
              {/* Glossy Squircle Icon on the Curve */}
              <div
                className="w-[46px] h-[46px] rounded-[13px] flex items-center justify-center shrink-0 relative overflow-hidden transition-shadow duration-200"
                style={{
                  background:
                    !isCategoryEntry && appEntry?.icon_data_url
                      ? 'rgba(255,255,255,0.14)'
                      : visual.gradient,
                  boxShadow: isHovered
                    ? `0 12px 26px rgba(0,0,0,0.34), 0 0 0 2px ${visual.accent}`
                    : '0 8px 18px rgba(0,0,0,0.28), inset 0 1px 0 rgba(255,255,255,0.4)',
                }}
              >
                {!isCategoryEntry && appEntry?.icon_data_url ? (
                  <img
                    src={appEntry.icon_data_url}
                    alt={appEntry.name}
                    className="w-8 h-8 object-contain drop-shadow"
                    draggable={false}
                  />
                ) : (
                  <CatIcon className="w-5 h-5 text-white drop-shadow-sm" />
                )}
                {/* Subtle glass top specular gloss */}
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-1/2 pointer-events-none"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(255,255,255,0.26) 0%, rgba(255,255,255,0) 100%)',
                  }}
                />
              </div>

              {/* High-Contrast Solid Label Pill beside the Icon */}
              <div
                className="solid-panel-surface rounded-[14px] px-3.5 py-2 flex items-center gap-2.5 min-w-[205px] max-w-[290px] transition-all duration-150"
                style={{
                  boxShadow: isHovered
                    ? `0 10px 26px rgba(0,0,0,0.34), inset 0 0 0 1.5px ${visual.accent}`
                    : undefined,
                }}
              >
                <div className="min-w-0 flex-1 leading-tight">
                  <div className="text-[12.5px] font-semibold truncate">
                    {isCategoryEntry ? catEntry!.label : appEntry!.name}
                  </div>
                  <div className="text-[10.5px] opacity-65 truncate mt-0.5 flex items-center gap-1.5">
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: visual.accent }}
                    />
                    <span>
                      {isCategoryEntry
                        ? `${catEntry!.count} ${catEntry!.count === 1 ? 'app' : 'apps'}`
                        : appEntry!.category || 'System'}
                    </span>
                  </div>
                </div>
                <ChevronRight
                  className="w-3.5 h-3.5 shrink-0 opacity-45 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all"
                  style={{ color: isHovered ? visual.accent : undefined }}
                />
              </div>
            </button>
          );
        })}

        {/* Empty / Loading State */}
        {loading && (
          <div className="absolute left-[116px] bottom-10 pointer-events-auto">
            <div className="solid-panel-surface rounded-[14px] px-4 py-3 text-[12px] opacity-80 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#0a84ff] animate-pulse" />
              <span>Loading system applications…</span>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Anchored Category & Continuous Flow Control Bar */}
      <div className="absolute inset-x-3 bottom-2.5 flex items-center justify-center pointer-events-none">
        <div className="solid-panel-surface rounded-[18px] px-2.5 py-1.5 flex items-center gap-1.5 max-w-full pointer-events-auto shadow-2xl">
          {/* Flip between Curved Categories Fan & Curved Apps Fan */}
          <button
            type="button"
            onClick={() => {
              setViewMode((m) => (m === 'categories' ? 'apps' : 'categories'));
              setScrollOffset(0);
              setUnfurled(false);
              window.setTimeout(() => setUnfurled(true), 20);
            }}
            title={
              viewMode === 'categories'
                ? 'Show curved applications'
                : 'Fan out all categories along the curve'
            }
            className="px-2.5 py-1.5 rounded-[12px] text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
            style={{
              background:
                viewMode === 'categories' ? '#0a84ff' : 'rgba(128,128,128,0.16)',
              color: viewMode === 'categories' ? '#ffffff' : undefined,
            }}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{viewMode === 'categories' ? 'Categories' : 'Fan'}</span>
          </button>

          {/* Previous Category Button */}
          <button
            type="button"
            onClick={() => stepCategory(-1)}
            title="Previous category (Left Arrow)"
            className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer shrink-0"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>

          {/* Scrollable Category Chips */}
          <div
            ref={categoryRailRef}
            className="flex items-center gap-1 overflow-x-auto max-w-[330px] no-scrollbar py-0.5"
          >
            {categories.map((cat) => {
              const active = viewMode === 'apps' && selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => selectCategory(cat.id)}
                  className="px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap cursor-pointer transition-all shrink-0"
                  style={{
                    background: active ? '#0a84ff' : 'rgba(128,128,128,0.12)',
                    color: active ? '#ffffff' : undefined,
                  }}
                >
                  {cat.label}
                  <span className="ml-1 opacity-70 text-[10px] tabular-nums">
                    {cat.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Next Category Button */}
          <button
            type="button"
            onClick={() => stepCategory(1)}
            title="Next category (Right Arrow)"
            className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer shrink-0"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>

          {/* Arc Scroll Controls (move along more apps in current category) */}
          {maxOffset > 0 && (
            <div className="flex items-center gap-0.5 pl-1.5 ml-0.5 border-l border-current/15 shrink-0">
              <button
                type="button"
                onClick={() => stepArc(-3)}
                disabled={clampedOffset <= 0}
                title="Earlier apps (Down Arrow / Scroll Down)"
                className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 disabled:opacity-30 cursor-pointer"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
              <span className="text-[10px] opacity-70 tabular-nums px-1 whitespace-nowrap">
                {clampedOffset + 1}–{Math.min(clampedOffset + shownCount, activeCount)}/{activeCount}
              </span>
              <button
                type="button"
                onClick={() => stepArc(3)}
                disabled={clampedOffset >= maxOffset}
                title="More apps (Up Arrow / Scroll Up)"
                className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 disabled:opacity-30 cursor-pointer"
              >
                <ChevronUp className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
