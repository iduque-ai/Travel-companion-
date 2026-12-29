import React, { useState } from 'react';

interface EditorialBannerProps {
  imageSrc: string;
  imageAlt: string;
  kicker?: string;
  title: React.ReactNode;
  subtitle?: string;
  actions?: React.ReactNode;
  footer?: React.ReactNode;
  compact?: boolean;
  objectPosition?: string;
}

export const EditorialBanner: React.FC<EditorialBannerProps> = ({
  imageSrc,
  imageAlt,
  kicker,
  title,
  subtitle,
  actions,
  footer,
  compact = false,
  objectPosition = 'center',
}) => {
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <section className="relative overflow-hidden rounded-2xl bg-[#10231F] text-white shadow-[0_14px_34px_-18px_rgba(16,35,31,0.45)]">
      {/* Background Photography with Resilient Fallback */}
      {!imageFailed ? (
        <img
          src={imageSrc}
          alt={imageAlt}
          referrerPolicy="no-referrer"
          onError={() => setImageFailed(true)}
          style={{ objectPosition }}
          className="absolute inset-0 w-full h-full object-cover select-none"
        />
      ) : (
        <div
          className="absolute inset-0 bg-gradient-to-br from-[#10231F] via-[#15352E] to-[#0E5E4D]"
          aria-hidden="true"
        />
      )}

      {/* Measured Contrast Scrim (>= 4.5:1 WCAG AA legibility across all luminance frames) */}
      <div
        className="absolute inset-0 bg-gradient-to-r from-[#0B1916]/92 via-[#0F241F]/76 to-[#0F241F]/40"
        aria-hidden="true"
      />
      <div
        className="absolute inset-0 bg-gradient-to-t from-[#0B1916]/75 via-transparent to-[#0B1916]/25"
        aria-hidden="true"
      />

      {/* Foreground Content */}
      <div
        className={`relative z-10 flex flex-col justify-between gap-3.5 sm:gap-4 ${
          compact ? 'px-4 py-4 sm:px-7 sm:py-5' : 'px-4 py-4 sm:px-7 sm:py-6 min-h-[136px] sm:min-h-[164px]'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3.5 sm:gap-4">
          <div className="min-w-0 max-w-2xl space-y-1">
            {kicker && (
              <p className="text-xs font-semibold text-[#E9C985] tracking-[0.01em]">
                {kicker}
              </p>
            )}
            <div className="font-serif font-bold text-[22px] sm:text-[28px] leading-[1.18] tracking-[-0.025em] text-white text-balance">
              {title}
            </div>
            {subtitle && (
              <p className="text-[13px] sm:text-sm text-white/88 leading-relaxed max-w-xl pt-0.5">
                {subtitle}
              </p>
            )}
          </div>

          {actions && (
            <div className="flex items-center gap-2 flex-wrap shrink-0">
              {actions}
            </div>
          )}
        </div>

        {footer && (
          <div className="pt-3 border-t border-white/15">
            {footer}
          </div>
        )}
      </div>
    </section>
  );
};
