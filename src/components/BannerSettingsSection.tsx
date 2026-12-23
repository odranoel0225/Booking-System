import { useEffect, useState } from 'react';
import {
  Check,
  Image as ImageIcon,
  MapPin,
  Megaphone,
  Phone,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  DEFAULT_HERO_BANNER,
  HERO_BANNER_FONTS,
  HERO_BANNER_PRESETS,
} from '../constants';
import type {
  HeroBannerAlign,
  HeroBannerConfig,
  HeroBannerFont,
  HeroBannerLayout,
  HeroBannerPreset,
  HeroBannerSize,
} from '../types';

interface BannerSettingsSectionProps {
  banner: HeroBannerConfig;
  onSave: (banner: HeroBannerConfig) => void;
  onToast: (message: string) => void;
}

const HEADLINE_SIZE_CLASSES: Record<HeroBannerSize, string> = {
  compact: 'text-[1.45rem] sm:text-[1.8rem]',
  standard: 'text-[1.75rem] sm:text-[2.2rem]',
  large: 'text-[2.05rem] sm:text-[2.55rem]',
};

export function BannerSettingsSection({
  banner,
  onSave,
  onToast,
}: BannerSettingsSectionProps) {
  const [draft, setDraft] = useState<HeroBannerConfig>(banner);
  const [uploadError, setUploadError] = useState('');

  useEffect(() => {
    setDraft(banner);
  }, [banner]);

  const update = (patch: Partial<HeroBannerConfig>) =>
    setDraft((prev) => ({ ...prev, ...patch }));

  const handleImageUpload = (file: File | undefined) => {
    if (!file) return;
    setUploadError('');
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setUploadError('Choose a JPG, PNG, or WebP image.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setUploadError('Banner image must be under 2 MB for local storage.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        update({
          presetImage: 'custom',
          customImageDataUrl: reader.result,
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(draft);
    onToast('Booking site banner updated.');
  };

  const handleReset = () => {
    const next = { ...DEFAULT_HERO_BANNER };
    setDraft(next);
    onSave(next);
    onToast('Banner reset to default showroom lineup.');
  };

  const previewSrc =
    draft.presetImage === 'custom' && draft.customImageDataUrl
      ? draft.customImageDataUrl
      : draft.presetImage === 'coastal'
      ? HERO_BANNER_PRESETS.coastal.src
      : HERO_BANNER_PRESETS.showroom.src;

  const fontMeta = HERO_BANNER_FONTS[draft.font] || HERO_BANNER_FONTS.jakarta;
  const isCentered = draft.align === 'center';
  const isTopLayout = draft.layout === 'top';
  const overlayAlpha = Math.max(0, Math.min(85, draft.overlayOpacity)) / 100;

  return (
    <section className="overflow-hidden rounded-[13px] border border-[#e9e1da] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 pb-4">
        <div>
          <h2 className="text-lg font-bold tracking-[-0.02em] text-[#262321]">
            Booking site banner
          </h2>
          <p className="mt-1 text-[13px] text-[#667085]">
            Customize the background image, headline, announcement text, fonts, and colors
            shown at the top of the public booking page.
          </p>
        </div>
        <Megaphone size={22} className="shrink-0 text-[#c3430c]" aria-hidden="true" />
      </div>

      <form onSubmit={handleSave} className="space-y-5 border-t border-[#e9e1da] p-5">
        {/* Live Preview */}
        <div
          className={`relative overflow-hidden rounded-2xl bg-[#11161b] px-6 sm:px-9 ${
            isTopLayout
              ? 'flex min-h-[250px] flex-col items-center justify-start pt-6 pb-28 sm:min-h-[300px] sm:pb-36'
              : 'flex min-h-[230px] items-center py-8 sm:min-h-[260px]'
          } ${isCentered ? 'text-center' : 'text-left'}`}
        >
          <img
            src={previewSrc}
            alt="Banner preview"
            className={`absolute inset-0 h-full w-full object-cover ${
              draft.presetImage === 'showroom' ? 'object-bottom' : 'object-center'
            }`}
          />
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              background: isTopLayout
                ? `linear-gradient(180deg, rgba(11,16,22,${Math.min(
                    0.92,
                    overlayAlpha + 0.32
                  )}) 0%, rgba(11,16,22,${overlayAlpha}) 48%, rgba(11,16,22,${Math.max(
                    0.12,
                    overlayAlpha * 0.45
                  )}) 100%)`
                : `linear-gradient(90deg, rgba(11,16,22,${Math.min(
                    0.95,
                    overlayAlpha + 0.38
                  )}) 0%, rgba(11,16,22,${overlayAlpha}) 60%, rgba(11,16,22,0.12) 100%)`,
            }}
          />

          <div
            className={`relative z-10 w-full ${
              isCentered ? 'mx-auto max-w-[680px]' : 'max-w-[520px]'
            }`}
            style={{ color: draft.textColor }}
          >
            <div
              className={`flex flex-wrap items-center gap-2.5 text-xs font-semibold ${
                isCentered ? 'justify-center' : 'justify-start'
              }`}
            >
              {draft.eyebrow && (
                <span className="inline-flex items-center gap-1 opacity-90">
                  <MapPin size={12} aria-hidden="true" />
                  {draft.eyebrow}
                </span>
              )}
              {draft.badgeText && (
                <span
                  className="inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-bold tracking-[0.02em]"
                  style={{
                    borderColor: draft.accentColor,
                    color: draft.accentColor,
                    backgroundColor: 'rgba(11,16,22,0.45)',
                  }}
                >
                  {draft.badgeText}
                </span>
              )}
            </div>

            <div
              className={`mt-2.5 font-extrabold leading-[1.03] tracking-[-0.03em] ${
                HEADLINE_SIZE_CLASSES[draft.headlineSize]
              } ${fontMeta.uppercase ? 'uppercase tracking-[0.03em]' : ''}`}
              style={{ fontFamily: fontMeta.family }}
            >
              {draft.headlineLine1 && <div>{draft.headlineLine1}</div>}
              {(draft.headlineLine2 || draft.accentWord) && (
                <div>
                  {draft.headlineLine2}{' '}
                  {draft.accentWord && (
                    <span style={{ color: draft.accentColor }}>{draft.accentWord}</span>
                  )}
                </div>
              )}
            </div>

            {draft.subtitle && (
              <p className="mt-2 text-sm opacity-90">{draft.subtitle}</p>
            )}

            {(draft.featureText || draft.ctaText) && (
              <div
                className={`mt-2.5 flex flex-wrap items-center gap-4 text-xs font-medium opacity-95 ${
                  isCentered ? 'justify-center' : 'justify-start'
                }`}
              >
                {draft.featureText && (
                  <span className="inline-flex items-center gap-1">
                    <Check
                      size={13}
                      style={{ color: draft.accentColor }}
                      aria-hidden="true"
                    />
                    {draft.featureText}
                  </span>
                )}
                {draft.ctaText && (
                  <span className="inline-flex items-center gap-1 underline underline-offset-4">
                    <Phone size={12} aria-hidden="true" />
                    {draft.ctaText}
                  </span>
                )}
              </div>
            )}
          </div>
          <span className="absolute right-3 bottom-2.5 z-10 rounded bg-[#0c1116]/65 px-2 py-0.5 text-[10px] font-semibold text-white/85">
            Live preview
          </span>
        </div>

        {/* Background Image Controls */}
        <div className="space-y-3 rounded-xl border border-[#e9e1da] bg-[#faf7f4] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ImageIcon size={16} className="text-[#c3430c]" aria-hidden="true" />
              <strong className="text-sm font-bold text-[#262321]">
                Background image
              </strong>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#d9dde5] bg-white px-3 py-1.5 text-xs font-semibold text-[#c3430c] hover:bg-[#fff4ec]">
              <Upload size={13} aria-hidden="true" />
              Upload promo banner
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => handleImageUpload(e.target.files?.[0])}
                className="hidden"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {(['showroom', 'coastal'] as Array<'showroom' | 'coastal'>).map((key) => {
              const preset = HERO_BANNER_PRESETS[key];
              const active = draft.presetImage === key;
              return (
                <button
                  type="button"
                  key={key}
                  onClick={() => update({ presetImage: key })}
                  className={`overflow-hidden rounded-lg border bg-white text-left transition ${
                    active
                      ? 'border-[#c3430c] ring-2 ring-[#f3c4a6]'
                      : 'border-[#dce2e9] hover:border-[#aeb6c2]'
                  }`}
                >
                  <img
                    src={preset.src}
                    alt={preset.label}
                    className="h-20 w-full object-cover"
                  />
                  <span className="block px-2.5 py-2 text-xs font-semibold text-[#262321]">
                    {preset.label}
                  </span>
                </button>
              );
            })}

            <div
              className={`flex flex-col overflow-hidden rounded-lg border bg-white ${
                draft.presetImage === 'custom'
                  ? 'border-[#c3430c] ring-2 ring-[#f3c4a6]'
                  : 'border-[#dce2e9]'
              }`}
            >
              {draft.customImageDataUrl ? (
                <button
                  type="button"
                  onClick={() => update({ presetImage: 'custom' })}
                  className="text-left"
                >
                  <img
                    src={draft.customImageDataUrl}
                    alt="Custom uploaded banner"
                    className="h-20 w-full object-cover"
                  />
                  <span className="flex items-center justify-between px-2.5 py-2 text-xs font-semibold text-[#262321]">
                    <span>Custom upload</span>
                  </span>
                </button>
              ) : (
                <div className="grid h-full min-h-[112px] place-items-center p-3 text-center text-xs text-[#667085]">
                  Upload JPG, PNG, or WebP (max 2 MB) for custom promos.
                </div>
              )}
            </div>
          </div>

          {draft.customImageDataUrl && (
            <button
              type="button"
              onClick={() =>
                update({
                  presetImage:
                    draft.presetImage === 'custom' ? 'showroom' : draft.presetImage,
                  customImageDataUrl: undefined,
                })
              }
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#d4253a] hover:underline"
            >
              <Trash2 size={13} aria-hidden="true" />
              Remove custom upload
            </button>
          )}
          {uploadError && (
            <p role="alert" className="text-xs font-semibold text-[#b42336]">
              {uploadError}
            </p>
          )}

          <div className="pt-1">
            <label className="block text-xs font-semibold text-[#344054]">
              Background darkness overlay ({draft.overlayOpacity}%)
              <input
                type="range"
                min={0}
                max={85}
                value={draft.overlayOpacity}
                onChange={(e) => update({ overlayOpacity: Number(e.target.value) })}
                className="mt-1.5 block w-full accent-[#c3430c]"
              />
            </label>
          </div>
        </div>

        {/* Text Content */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block text-xs font-semibold text-[#344054]">
            Location / eyebrow text
            <input
              type="text"
              value={draft.eyebrow}
              onChange={(e) => update({ eyebrow: e.target.value })}
              placeholder="e.g. Lucena City, Quezon"
              className="mt-1.5 min-h-[40px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
            />
          </label>
          <label className="block text-xs font-semibold text-[#344054]">
            Promo / announcement badge (optional)
            <input
              type="text"
              value={draft.badgeText}
              onChange={(e) => update({ badgeText: e.target.value })}
              placeholder="e.g. Holiday Promo · Book Early"
              className="mt-1.5 min-h-[40px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
            />
          </label>
          <label className="block text-xs font-semibold text-[#344054]">
            Headline line 1
            <input
              type="text"
              value={draft.headlineLine1}
              onChange={(e) => update({ headlineLine1: e.target.value })}
              placeholder="e.g. Your perfect"
              className="mt-1.5 min-h-[40px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
            />
          </label>
          <label className="block text-xs font-semibold text-[#344054]">
            Headline line 2 (before accent word)
            <input
              type="text"
              value={draft.headlineLine2}
              onChange={(e) => update({ headlineLine2: e.target.value })}
              placeholder="e.g. ride"
              className="mt-1.5 min-h-[40px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
            />
          </label>
          <label className="block text-xs font-semibold text-[#344054]">
            Highlighted accent word
            <input
              type="text"
              value={draft.accentWord}
              onChange={(e) => update({ accentWord: e.target.value })}
              placeholder="e.g. awaits."
              className="mt-1.5 min-h-[40px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
            />
          </label>
          <label className="block text-xs font-semibold text-[#344054]">
            Subtitle / announcement message
            <input
              type="text"
              value={draft.subtitle}
              onChange={(e) => update({ subtitle: e.target.value })}
              placeholder="e.g. Affordable, reliable & clean."
              className="mt-1.5 min-h-[40px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
            />
          </label>
          <label className="block text-xs font-semibold text-[#344054]">
            Feature highlight text
            <input
              type="text"
              value={draft.featureText}
              onChange={(e) => update({ featureText: e.target.value })}
              placeholder="e.g. Self-drive rentals"
              className="mt-1.5 min-h-[40px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
            />
          </label>
          <label className="block text-xs font-semibold text-[#344054]">
            Phone call link text
            <input
              type="text"
              value={draft.ctaText}
              onChange={(e) => update({ ctaText: e.target.value })}
              placeholder="e.g. With driver? Inquire now"
              className="mt-1.5 min-h-[40px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
            />
          </label>
        </div>

        {/* Font, Size, Layout & Colors */}
        <div className="grid grid-cols-1 gap-4 rounded-xl border border-[#e9e1da] bg-[#fbfcfe] p-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="block text-xs font-semibold text-[#344054]">
            Headline font
            <select
              value={draft.font}
              onChange={(e) => update({ font: e.target.value as HeroBannerFont })}
              className="mt-1.5 min-h-[40px] w-full rounded-lg border border-[#d8dde5] bg-white px-2.5 text-sm font-normal text-[#262321]"
            >
              {(Object.keys(HERO_BANNER_FONTS) as HeroBannerFont[]).map((fontKey) => (
                <option key={fontKey} value={fontKey}>
                  {HERO_BANNER_FONTS[fontKey].label}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-xs font-semibold text-[#344054]">
            Headline size
            <select
              value={draft.headlineSize}
              onChange={(e) => update({ headlineSize: e.target.value as HeroBannerSize })}
              className="mt-1.5 min-h-[40px] w-full rounded-lg border border-[#d8dde5] bg-white px-2.5 text-sm font-normal text-[#262321]"
            >
              <option value="compact">Compact</option>
              <option value="standard">Standard</option>
              <option value="large">Large</option>
            </select>
          </label>

          <label className="block text-xs font-semibold text-[#344054]">
            Text position
            <select
              value={draft.layout}
              onChange={(e) => update({ layout: e.target.value as HeroBannerLayout })}
              className="mt-1.5 min-h-[40px] w-full rounded-lg border border-[#d8dde5] bg-white px-2.5 text-sm font-normal text-[#262321]"
            >
              <option value="top">Top (keeps all cars clear)</option>
              <option value="middle">Left / center overlay</option>
            </select>
          </label>

          <label className="block text-xs font-semibold text-[#344054]">
            Text alignment
            <select
              value={draft.align}
              onChange={(e) => update({ align: e.target.value as HeroBannerAlign })}
              className="mt-1.5 min-h-[40px] w-full rounded-lg border border-[#d8dde5] bg-white px-2.5 text-sm font-normal text-[#262321]"
            >
              <option value="center">Center</option>
              <option value="left">Left</option>
            </select>
          </label>

          <label className="block text-xs font-semibold text-[#344054]">
            Text color
            <div className="mt-1.5 flex items-center gap-2">
              <input
                type="color"
                value={draft.textColor}
                onChange={(e) => update({ textColor: e.target.value })}
                className="h-10 w-12 cursor-pointer rounded-lg border border-[#d8dde5] bg-white p-1"
              />
              <input
                type="text"
                value={draft.textColor}
                onChange={(e) => update({ textColor: e.target.value })}
                className="font-mono-tabular min-h-[40px] flex-1 rounded-lg border border-[#d8dde5] bg-white px-2.5 text-xs text-[#262321]"
              />
            </div>
          </label>

          <label className="block text-xs font-semibold text-[#344054]">
            Accent / promo color
            <div className="mt-1.5 flex items-center gap-2">
              <input
                type="color"
                value={draft.accentColor}
                onChange={(e) => update({ accentColor: e.target.value })}
                className="h-10 w-12 cursor-pointer rounded-lg border border-[#d8dde5] bg-white p-1"
              />
              <input
                type="text"
                value={draft.accentColor}
                onChange={(e) => update({ accentColor: e.target.value })}
                className="font-mono-tabular min-h-[40px] flex-1 rounded-lg border border-[#d8dde5] bg-white px-2.5 text-xs text-[#262321]"
              />
            </div>
          </label>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#344054]">
          <input
            type="checkbox"
            checked={draft.showImageCaption}
            onChange={(e) => update({ showImageCaption: e.target.checked })}
            className="h-4 w-4 accent-[#c3430c]"
          />
          Show “Illustrative vehicle image” caption in corner
        </label>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#edf0f3] pt-4">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#d9dde5] bg-white px-3.5 text-sm font-semibold text-[#344054] hover:bg-[#f7f8fa]"
          >
            <RotateCcw size={15} aria-hidden="true" />
            Reset to default
          </button>
          <button
            type="submit"
            className="min-h-[42px] rounded-lg bg-[#c3430c] px-5 text-sm font-semibold text-white hover:bg-[#a93411]"
          >
            Save banner
          </button>
        </div>
      </form>
    </section>
  );
}
