import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Sparkles,
  Grid,
  Waves,
  Image as ImageIcon,
  Cpu,
  CircleDot,
  Check,
  Sliders,
  X,
  Upload,
  AlertCircle,
} from 'lucide-react';
import { BackgroundStyle } from '../types';
import {
  CURATED_WALLPAPERS,
  getStoredBackgroundSettings,
  setStoredBackgroundSettings,
  BackgroundSettings,
} from './AnimatedDotMatrix';

interface BackgroundPickerProps {
  className?: string;
  theme?: 'light' | 'dark';
  compact?: boolean;
}

interface StyleCard {
  id: BackgroundStyle;
  name: string;
  tagline: string;
  recommendedFor: 'light' | 'both' | 'dark';
  icon: React.ElementType;
  previewGradient: string;
}

const STYLE_CARDS: StyleCard[] = [
  {
    id: 'aurora',
    name: 'Sonoma Light Aura',
    tagline: 'Lush Apple-style ambient daylight mesh glow (No dots)',
    recommendedFor: 'light',
    icon: Sparkles,
    previewGradient: 'from-blue-500 via-cyan-400 to-amber-300',
  },
  {
    id: 'blueprint',
    name: 'Architectural Grid',
    tagline: 'Crisp drafting graph paper & subtle coordinates',
    recommendedFor: 'both',
    icon: Grid,
    previewGradient: 'from-slate-200 via-blue-200 to-indigo-100 dark:from-slate-800 dark:to-slate-900',
  },
  {
    id: 'silk',
    name: 'Fluid Silk Wave',
    tagline: 'Smooth 3D satin gradient curves that deflect with mouse',
    recommendedFor: 'both',
    icon: Waves,
    previewGradient: 'from-indigo-500 via-purple-400 to-pink-400',
  },
  {
    id: 'wallpaper',
    name: 'HD Aesthetic Wallpaper',
    tagline: 'High-res abstract 3D, landscape, or custom wallpaper',
    recommendedFor: 'both',
    icon: ImageIcon,
    previewGradient: 'from-emerald-400 via-teal-500 to-cyan-600',
  },
  {
    id: 'matrix',
    name: 'Cyber Constellation',
    tagline: 'Interactive network nodes and travelling data packets',
    recommendedFor: 'dark',
    icon: Cpu,
    previewGradient: 'from-cyan-400 to-blue-600',
  },
  {
    id: 'minimal',
    name: 'Clean Minimal Studio',
    tagline: 'Distraction-free pure off-white studio canvas',
    recommendedFor: 'light',
    icon: CircleDot,
    previewGradient: 'from-slate-100 to-slate-200 dark:from-slate-900 dark:to-black',
  },
];

export const BackgroundPicker: React.FC<BackgroundPickerProps> = ({
  className = '',
  compact = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [settings, setSettings] = useState<BackgroundSettings>(getStoredBackgroundSettings());
  const [customUrlInput, setCustomUrlInput] = useState('');
  const [urlError, setUrlError] = useState('');
  const [isTestingUrl, setIsTestingUrl] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [menuPos, setMenuPos] = useState<{ top: number; right: number } | null>(null);

  useEffect(() => {
    const handleSettingsChange = (e: Event) => {
      const customEvent = e as CustomEvent<BackgroundSettings>;
      if (customEvent.detail) {
        setSettings(customEvent.detail);
      }
    };
    window.addEventListener('scholarboard:bg-settings-change', handleSettingsChange);
    return () => {
      window.removeEventListener('scholarboard:bg-settings-change', handleSettingsChange);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const updatePosition = () => {
      const rect = popoverRef.current?.getBoundingClientRect();
      if (!rect) return;
      const right = Math.max(12, window.innerWidth - rect.right);
      const estimatedMenuHeight = 440;
      const fitsBelow = rect.bottom + 8 + estimatedMenuHeight <= window.innerHeight - 12;
      const top = fitsBelow
        ? rect.bottom + 8
        : Math.max(12, Math.min(rect.top - estimatedMenuHeight - 8, window.innerHeight - estimatedMenuHeight - 12));
      setMenuPos({ top, right });
    };
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isOpen]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        popoverRef.current &&
        !popoverRef.current.contains(target) &&
        (!menuRef.current || !menuRef.current.contains(target))
      ) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const handleSelectStyle = (style: BackgroundStyle) => {
    setUrlError('');
    const updated = { style };
    setSettings((prev) => ({ ...prev, ...updated }));
    setStoredBackgroundSettings(updated);
  };

  const handleSelectWallpaper = (url: string) => {
    setUrlError('');
    const updated = { style: 'wallpaper' as BackgroundStyle, wallpaperUrl: url };
    setSettings((prev) => ({ ...prev, ...updated }));
    setStoredBackgroundSettings(updated);
  };

  const handleApplyCustomUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = customUrlInput.trim();
    if (!raw || isTestingUrl) return;

    let normalized = raw;
    if (
      !normalized.startsWith('http://') &&
      !normalized.startsWith('https://') &&
      !normalized.startsWith('data:image/') &&
      !normalized.startsWith('/')
    ) {
      normalized = `https://${normalized}`;
    }

    setUrlError('');
    setIsTestingUrl(true);

    const probe = new Image();
    probe.referrerPolicy = 'no-referrer';
    probe.onload = () => {
      setIsTestingUrl(false);
      handleSelectWallpaper(normalized);
      setCustomUrlInput('');
    };
    probe.onerror = () => {
      setIsTestingUrl(false);
      setUrlError(
        'Could not load image from this link. Make sure it is a direct image URL (not a webpage) or upload a photo below.'
      );
    };
    probe.src = normalized;
  };

  const handleUploadImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setUrlError('Please select a valid image file (JPG, PNG, or WebP).');
      return;
    }

    setUrlError('');
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const img = new Image();
      img.onload = () => {
        try {
          const maxDim = 1600;
          let targetW = img.width;
          let targetH = img.height;
          if (targetW > maxDim || targetH > maxDim) {
            const ratio = Math.min(maxDim / targetW, maxDim / targetH);
            targetW = Math.round(targetW * ratio);
            targetH = Math.round(targetH * ratio);
          }
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, targetW, targetH);
            const compressed = canvas.toDataURL('image/jpeg', 0.82);
            handleSelectWallpaper(compressed);
            return;
          }
        } catch {
          // fallback to raw dataUrl below
        }
        handleSelectWallpaper(dataUrl);
      };
      img.onerror = () => {
        setUrlError('Failed to read selected image. Please try another photo.');
      };
      img.src = dataUrl;
    };
    reader.onerror = () => {
      setUrlError('Failed to open selected image file.');
    };
    reader.readAsDataURL(file);
  };

  const handleIntensityChange = (val: number) => {
    const updated = { intensity: val };
    setSettings((prev) => ({ ...prev, ...updated }));
    setStoredBackgroundSettings(updated);
  };

  const currentCard = STYLE_CARDS.find((c) => c.id === settings.style) || STYLE_CARDS[0];
  const CurrentIcon = currentCard.icon;

  return (
    <div className={`relative inline-block ${className}`} ref={popoverRef}>
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        id="bg-picker-toggle-btn"
        className={`h-9 flex items-center justify-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--input-bg)] text-xs font-semibold transition cursor-pointer shadow-2xs shrink-0 active:scale-[0.98] ${
          compact ? 'w-9 sm:w-auto sm:px-3.5' : 'px-3.5'
        } ${isOpen ? 'ring-2 ring-[var(--accent-soft)] border-[var(--accent)]/50' : ''}`}
        title="Customize Background Atmosphere & Wallpaper"
        aria-label="Change Background Style"
      >
        <span className="relative flex items-center justify-center shrink-0">
          <CurrentIcon className="w-3.5 h-3.5 text-[var(--accent)]" />
        </span>
        <span className="hidden sm:inline text-[var(--ink)] text-xs font-medium truncate max-w-[120px]">
          {currentCard.name}
        </span>
      </button>

      {/* Popover / Modal Menu */}
      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            style={
              typeof window !== 'undefined' && window.innerWidth >= 640 && menuPos
                ? { top: `${menuPos.top}px`, right: `${menuPos.right}px` }
                : undefined
            }
            className="fixed inset-x-3 top-3 sm:inset-x-auto w-auto sm:w-[400px] max-w-[calc(100vw-24px)] max-h-[82dvh] overflow-y-auto rounded-3xl bg-[var(--surface)] border border-[var(--border)] shadow-2xl p-4 sm:p-5 z-[60] animate-in fade-in zoom-in-95 duration-150 backdrop-blur-2xl"
          >
          {/* Header */}
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-[var(--border)]">
            <div>
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[var(--accent)]" />
                <h3 className="font-display text-sm font-bold text-[var(--ink)]">
                  Background Atmosphere
                </h3>
              </div>
              <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                Instant live preview across light & dark themes
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="p-2 rounded-full text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--input-bg)] transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Primary Style Cards Grid */}
          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)] px-1">
              Select Background Archetype
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {STYLE_CARDS.map((card) => {
                const isSelected = settings.style === card.id;
                const IconComp = card.icon;

                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => handleSelectStyle(card.id)}
                    id={`bg-style-card-${card.id}`}
                    className={`flex flex-col text-left p-2.5 rounded-2xl border transition cursor-pointer relative overflow-hidden ${
                      isSelected
                        ? 'bg-[var(--accent-soft)] border-[var(--accent)]/60 shadow-sm ring-1 ring-[var(--accent)]/25'
                        : 'border-[var(--border)] bg-[var(--input-bg)]/60 hover:bg-[var(--input-bg)] hover:border-[var(--border-hover)]'
                    }`}
                  >
                    {/* Top Preview Bar */}
                    <div
                      className={`h-2.5 w-full rounded-md bg-gradient-to-r ${card.previewGradient} mb-2 shadow-xs`}
                    />

                    <div className="flex items-start justify-between gap-1">
                      <div className="flex items-center gap-1.5">
                        <IconComp
                          className={`w-3.5 h-3.5 shrink-0 ${
                            isSelected
                              ? 'text-[var(--accent)] font-bold'
                              : 'text-[var(--ink-muted)]'
                          }`}
                        />
                        <span className="text-xs font-semibold text-[var(--ink)]">
                          {card.name}
                        </span>
                      </div>
                      {isSelected && (
                        <Check className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                      )}
                    </div>

                    <p className="text-[10.5px] text-[var(--ink-muted)] leading-tight mt-1 line-clamp-2">
                      {card.tagline}
                    </p>

                    {card.recommendedFor === 'light' && (
                      <span className="mt-1.5 inline-block text-[9px] font-bold text-[var(--accent)] bg-[var(--accent-soft)] px-1.5 py-0.5 rounded-md w-fit">
                        Light Mode Pick
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* If Wallpaper Style is selected, show curated wallpaper options */}
          {settings.style === 'wallpaper' && (
            <div className="mt-4 pt-3 border-t border-[var(--border)] space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  Curated Wallpapers
                </span>
                <span className="text-[10px] text-[var(--ink-muted)]">High-Res</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {CURATED_WALLPAPERS.map((wp) => {
                  const isWpSelected = settings.wallpaperUrl === wp.url;
                  return (
                    <button
                      key={wp.id}
                      type="button"
                      onClick={() => handleSelectWallpaper(wp.url)}
                      className={`group relative rounded-2xl overflow-hidden border text-left p-1 transition cursor-pointer ${
                        isWpSelected
                          ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/30'
                          : 'border-[var(--border)] hover:border-[var(--accent)]/50'
                      }`}
                    >
                      <div className="h-14 w-full rounded-xl overflow-hidden relative bg-slate-100 dark:bg-slate-800">
                        <img
                          src={wp.url}
                          alt={wp.name}
                          className="w-full h-full object-cover transition duration-300 group-hover:scale-105"
                          referrerPolicy="no-referrer"
                          loading="lazy"
                        />
                        {isWpSelected && (
                          <div className="absolute inset-0 bg-[var(--accent)]/30 flex items-center justify-center">
                            <span className="bg-[var(--accent)] text-white p-1 rounded-full shadow">
                              <Check className="w-3 h-3" />
                            </span>
                          </div>
                        )}
                      </div>
                      <div className="px-1 py-1">
                        <div className="text-[10.5px] font-semibold text-[var(--ink)] truncate">
                          {wp.name}
                        </div>
                        <div className="text-[9px] text-[var(--ink-muted)] truncate">
                          {wp.category}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Custom Image URL Input & Local Photo Upload */}
              <div className="space-y-2 pt-1">
                <form onSubmit={handleApplyCustomUrl} className="flex flex-col xs:flex-row gap-1.5">
                  <input
                    type="text"
                    placeholder="Paste direct image link (https://...)"
                    value={customUrlInput}
                    onChange={(e) => {
                      setCustomUrlInput(e.target.value);
                      if (urlError) setUrlError('');
                    }}
                    className="flex-1 min-w-0 text-xs px-4 py-2 rounded-full border border-[var(--input-border)] bg-[var(--input-bg)] text-[var(--ink)] focus:outline-hidden focus:ring-2 focus:ring-[var(--accent-soft)] focus:border-[var(--accent)]"
                  />
                  <button
                    type="submit"
                    disabled={!customUrlInput.trim() || isTestingUrl}
                    className="px-4 py-2 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer transition shrink-0"
                  >
                    {isTestingUrl ? 'Checking...' : 'Apply'}
                  </button>
                </form>

                <div className="flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleUploadImage}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full py-2 px-4 rounded-full border border-[var(--input-border)] bg-[var(--input-bg)] hover:bg-[var(--input-bg-hover)] text-[var(--ink)] text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                    <span>Upload Image from Device</span>
                  </button>
                </div>

                {urlError && (
                  <div className="flex items-start gap-1.5 text-[11px] text-rose-600 dark:text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-2xl px-3 py-2 leading-snug">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{urlError}</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Intensity & Contrast Slider */}
          <div className="mt-4 pt-3 border-t border-[var(--border)] space-y-2">
            <div className="flex items-center justify-between text-xs px-1">
              <span className="flex items-center gap-1.5 font-medium text-[var(--ink)]">
                <Sliders className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                Background Brightness &amp; Intensity
              </span>
              <span className="font-mono text-xs text-[var(--accent)] font-bold">
                {Math.round(settings.intensity * 100)}%
              </span>
            </div>

            <input
              type="range"
              min="0.2"
              max="1.0"
              step="0.05"
              value={settings.intensity}
              onChange={(e) => handleIntensityChange(parseFloat(e.target.value))}
              className="w-full accent-[var(--accent)] cursor-pointer"
            />
          </div>

          {/* Footer note */}
          <div className="mt-3 pt-2.5 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-1 text-[10px] text-[var(--ink-muted)] px-1">
            <span>Changes persist automatically across sessions</span>
            <span className="font-semibold text-[var(--accent)]">
              Studio Theme
            </span>
          </div>
          </div>,
          document.body
        )}
    </div>
  );
};
