import React from 'react';
import {
  ArrowRightLeft,
  Languages,
  UtensilsCrossed,
  MapPin,
  Headphones,
} from 'lucide-react';
import { ActiveTabType } from '../types';

interface MobileBottomNavProps {
  activeTab: ActiveTabType;
  setActiveTab: (tab: ActiveTabType) => void;
}

interface BottomNavItem {
  id: ActiveTabType;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const BOTTOM_NAV_ITEMS: BottomNavItem[] = [
  { id: 'converter', label: 'Divisas', icon: ArrowRightLeft },
  { id: 'translator', label: 'Traductor', icon: Languages },
  { id: 'restaurants', label: 'Comer', icon: UtensilsCrossed },
  { id: 'trip', label: 'Mi viaje', icon: MapPin },
  { id: 'freetour', label: 'Audioguía', icon: Headphones },
];

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  setActiveTab,
}) => {
  const handleTabClick = (tabId: ActiveTabType) => {
    if (activeTab === tabId) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      setActiveTab(tabId);
    }
  };

  return (
    <nav
      className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-[#16161A]/95 backdrop-blur-xl border-t border-[#ECECF0] dark:border-[#26262E] shadow-[0_-4px_20px_-10px_rgba(24,24,27,0.10)] dark:shadow-[0_-6px_24px_-8px_rgba(0,0,0,0.6)] select-none will-change-transform"
      style={{
        paddingBottom: 'calc(0.25rem + env(safe-area-inset-bottom, 0px))',
        transform: 'translate3d(0, 0, 0)',
        WebkitTransform: 'translate3d(0, 0, 0)',
      }}
      aria-label="Navegación principal móvil"
    >
      <div className="grid grid-cols-5 items-stretch px-1">
        {BOTTOM_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive =
            activeTab === item.id ||
            (item.id === 'trip' && (activeTab === 'itinerary' || activeTab === 'maps'));

          return (
            <button
              key={item.id}
              id={`bottom-nav-${item.id}`}
              type="button"
              onClick={() => handleTabClick(item.id)}
              className={`relative flex flex-col items-center justify-center py-2 px-1 min-h-[58px] transition-colors active:scale-95 cursor-pointer ${
                isActive
                  ? 'text-[#E5484D] dark:text-[#F06469]'
                  : 'text-[#71717A] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5]'
              }`}
              aria-current={isActive ? 'page' : undefined}
            >
              {isActive && (
                <span
                  className="absolute top-0 inset-x-4 h-[2.5px] rounded-b-full bg-[#E5484D] dark:bg-[#F06469]"
                  aria-hidden="true"
                />
              )}

              <Icon className={`w-[21px] h-[21px] shrink-0 ${isActive ? 'stroke-[2.25]' : 'stroke-[1.75]'}`} />
              <span
                className={`text-[11px] mt-1 leading-tight whitespace-nowrap tracking-[-0.01em] ${
                  isActive ? 'font-bold text-[#E5484D] dark:text-[#F06469]' : 'font-medium'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
