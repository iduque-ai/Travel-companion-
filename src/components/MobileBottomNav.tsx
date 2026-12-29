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
      className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/94 dark:bg-[#0C1916]/95 backdrop-blur-xl border-t border-[#DFE5E1] dark:border-[#223933] shadow-[0_-4px_20px_-10px_rgba(16,35,31,0.12)] dark:shadow-[0_-6px_24px_-8px_rgba(0,0,0,0.65)] select-none will-change-transform"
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
                  ? 'text-[#0E5E4D] dark:text-[#5CE1B8]'
                  : 'text-[#5A6E67] dark:text-[#8BA39B] hover:text-[#10231F] dark:hover:text-[#ECF4F1]'
              }`}
              aria-selected={isActive}
              role="tab"
            >
              {isActive && (
                <span
                  className="absolute top-0 inset-x-4 h-[2.5px] rounded-b-full bg-[#0E5E4D] dark:bg-[#5CE1B8]"
                  aria-hidden="true"
                />
              )}

              <Icon className={`w-[21px] h-[21px] shrink-0 ${isActive ? 'stroke-[2.25]' : 'stroke-[1.75]'}`} />
              <span
                className={`text-[11px] mt-1 leading-tight whitespace-nowrap tracking-[-0.01em] ${
                  isActive ? 'font-bold text-[#10231F] dark:text-[#ECF4F1]' : 'font-medium'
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
