import React from 'react';

interface EditorialBannerProps {
  imageSrc?: string;
  imageAlt?: string;
  kicker?: string;
  title: React.ReactNode;
  subtitle?: string;
  actions?: React.ReactNode;
  footer?: React.ReactNode;
  compact?: boolean;
  objectPosition?: string;
}

/**
 * Clean 2B light-first section header for secondary menus (Mi viaje, Audioguía).
 * Eliminates dark photo boxes so core interactive controls appear immediately above the fold on mobile.
 */
export const EditorialBanner: React.FC<EditorialBannerProps> = ({
  kicker,
  title,
  subtitle,
  actions,
  footer,
}) => {
  return (
    <section className="bg-white dark:bg-[#1A1A1E] rounded-2xl border border-[#ECECF0] dark:border-[#2B2B33] shadow-[0_1px_2px_rgba(24,24,27,0.04),0_8px_24px_-16px_rgba(24,24,27,0.10)] px-4 py-4 sm:px-6 sm:py-5 space-y-3.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0 max-w-2xl space-y-1">
          {kicker && (
            <p className="text-xs font-semibold text-[#E5484D] dark:text-[#F06469]">
              {kicker}
            </p>
          )}
          <div className="font-display font-bold text-[20px] sm:text-[24px] leading-[1.2] tracking-[-0.02em] text-[#18181B] dark:text-[#F4F4F5] text-balance">
            {title}
          </div>
          {subtitle && (
            <p className="text-[13px] sm:text-sm text-[#63636B] dark:text-[#A1A1AA] leading-relaxed max-w-xl">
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
        <div className="pt-3 border-t border-[#ECECF0] dark:border-[#2B2B33]">
          {footer}
        </div>
      )}
    </section>
  );
};
