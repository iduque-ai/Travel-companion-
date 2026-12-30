import React from 'react';
import {
  Star,
  BookOpen,
  MapPin,
  Plus,
  X,
  Volume2,
  Clock,
} from 'lucide-react';
import { RestaurantItem } from '../types';
import { getRestaurantTheme } from './RestaurantMap';
import { speakVietnamese } from '../utils/storage';
import { checkRestaurantOpenStatus } from '../utils/openingHours';

interface RestaurantSummaryCardProps {
  restaurant: RestaurantItem;
  rankNumber?: number;
  eurRate?: number;
  onViewMenu?: (
    restaurant: RestaurantItem,
    initialTab?: 'dishes' | 'photos' | 'reviews' | 'tips',
    initialPhotoCategory?: 'all' | 'menu_board' | 'bill' | 'dish' | 'atmosphere'
  ) => void;
  onAddToItinerary?: (restaurant: RestaurantItem) => void;
  onClose?: () => void;
  isFloatingOverlay?: boolean;
}

export const RestaurantSummaryCard: React.FC<RestaurantSummaryCardProps> = ({
  restaurant,
  rankNumber = 1,
  eurRate = 27000,
  onViewMenu,
  onAddToItinerary,
  onClose,
  isFloatingOverlay = false,
}) => {
  const isTop1 = rankNumber === 1;
  const theme = getRestaurantTheme(rankNumber - 1, restaurant.priceTier);

  const eurPrice = (restaurant.avgPriceVnd / (eurRate || 27000)).toFixed(2);
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${restaurant.name} ${restaurant.address || restaurant.district || restaurant.city || 'Vietnam'}`.trim()
  )}`;

  return (
    <div
      className={`relative overflow-hidden w-full rounded-2xl border border-[#ECECF0] dark:border-[#2B2B33] transition-all duration-200 bg-white dark:bg-[#1A1A1E] text-[#18181B] dark:text-[#F4F4F5] ${
        isFloatingOverlay
          ? 'shadow-[0_14px_38px_rgba(24,24,27,0.18)] p-4'
          : 'shadow-[0_2px_10px_rgba(24,24,27,0.06)] p-4 sm:p-5'
      }`}
    >
      {/* Top Bar: Pin Orb, Name, Audio Speaker, Rating & Close */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <div
            className={`w-9 h-9 rounded-full flex items-center justify-center font-sans font-bold text-xs shrink-0 tabular-nums ${
              isTop1
                ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#111113]'
                : `${theme.bg} ${theme.border} ${theme.text} border`
            }`}
            title={`Puesto #${rankNumber} en el mapa`}
          >
            <span>{rankNumber}</span>
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap text-[11px]">
              {isTop1 && (
                <span className="font-semibold text-[#E5484D] dark:text-[#F06469]">Recomendado #1</span>
              )}
              {restaurant.michelinGuide && (
                <span className="font-semibold text-[#B91C1C] dark:text-[#FCA5A5]">
                  Michelin {restaurant.michelinGuide}
                </span>
              )}
              {restaurant.badgeLabel &&
                restaurant.source !== 'google_live' &&
                !restaurant.badgeLabel.toLowerCase().includes('google') && (
                  <span className="text-[#63636B] dark:text-[#A1A1AA] font-medium">{restaurant.badgeLabel}</span>
                )}
              {restaurant.hasAirConditioning && (
                <span className="text-sky-700 dark:text-sky-400 font-medium" title="Aire acondicionado disponible">
                  A/C
                </span>
              )}
            </div>

            <div className="grid grid-cols-[1fr_auto] items-start gap-2 mt-1">
              <div className="min-w-0">
                <h3 className="font-display font-bold text-base sm:text-lg text-[#18181B] dark:text-[#F4F4F5] leading-tight">
                  {restaurant.name}
                </h3>
                {restaurant.nameVi && (
                  <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] truncate mt-0.5">
                    {restaurant.nameVi} · {restaurant.district}
                    {restaurant.city ? ` (${restaurant.city})` : ''}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  speakVietnamese(restaurant.nameVi);
                }}
                className="w-9 h-9 rounded-full bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#FFF1F2] dark:hover:bg-[#2A1619] text-[#52525B] dark:text-[#A1A1AA] hover:text-[#E5484D] dark:hover:text-[#F06469] transition cursor-pointer flex items-center justify-center shrink-0"
                title={`Escuchar pronunciación: ${restaurant.nameVi}`}
                aria-label={`Escuchar pronunciación de ${restaurant.name}`}
              >
                <Volume2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Rating, Price & Close */}
        <div className="flex flex-col items-end gap-1 shrink-0">
          {onClose && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
              className="w-8 h-8 rounded-full text-[#71717A] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#F3F3F5] dark:hover:bg-[#232329] flex items-center justify-center transition cursor-pointer -mt-1 -mr-1"
              title="Cerrar resumen"
              aria-label="Cerrar resumen"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <div className="flex items-center gap-1 font-semibold text-[#18181B] dark:text-[#F4F4F5] text-xs mt-0.5 tabular-nums">
            <Star className="w-3.5 h-3.5 fill-current text-[#E5484D] dark:text-[#F06469] shrink-0" />
            <span>{restaurant.rating.toFixed(1)}</span>
            <span className="text-[#63636B] dark:text-[#A1A1AA] font-normal text-[11px]">
              ({restaurant.reviewsCount.toLocaleString()})
            </span>
          </div>
          <div className="text-xs text-[#18181B] dark:text-[#F4F4F5] tabular-nums">
            <strong>{(restaurant.avgPriceVnd / 1000).toLocaleString('es-ES')}k ₫</strong>
            <span className="text-[#63636B] dark:text-[#A1A1AA] text-[11px] ml-1 font-medium">
              ({eurPrice} €)
            </span>
          </div>
        </div>
      </div>

      {/* Must-Order Dish Highlight */}
      <div className="mt-3 px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] dark:bg-[#232329] text-xs text-[#52525B] dark:text-[#D4D4D8] flex items-start gap-2">
        <span className="font-semibold text-[#E5484D] dark:text-[#F06469] shrink-0">Qué pedir:</span>
        <span className="font-medium text-[#18181B] dark:text-[#F4F4F5] leading-snug flex-1">
          {restaurant.mustOrderDish}
        </span>
      </div>

      {/* Address & Opening Hours */}
      <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] text-[#63636B] dark:text-[#A1A1AA] flex-wrap">
        <div className="flex items-center gap-1.5 min-w-0 truncate">
          <MapPin className="w-3.5 h-3.5 text-[#E5484D] dark:text-[#F06469] shrink-0" />
          <span className="truncate">{restaurant.address || restaurant.district}</span>
        </div>
        {restaurant.openingHours && (
          <div className="flex items-center gap-1.5 shrink-0">
            <Clock className="w-3.5 h-3.5 text-[#71717A]" />
            <span>{checkRestaurantOpenStatus(restaurant.openingHours).statusText}</span>
          </div>
        )}
      </div>

      {/* Action Buttons Row */}
      <div className="mt-3.5 pt-3 border-t border-[#F0F0F4] dark:border-[#25252C] flex flex-wrap items-center gap-2">
        {onViewMenu && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onViewMenu(restaurant, 'dishes');
              }}
              className="flex-1 min-w-[130px] min-h-[40px] py-2 px-4 rounded-xl bg-[#E5484D] hover:bg-[#D1383D] text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <BookOpen className="w-4 h-4" />
              <span>Ver carta y menú</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onViewMenu(restaurant, 'photos', 'menu_board');
              }}
              className="min-h-[40px] py-2 px-3.5 rounded-xl bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#EAEAEE] dark:hover:bg-[#2C2C34] text-[#18181B] dark:text-[#F4F4F5] font-semibold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer shrink-0"
              title="Ver fotos de la carta con precios"
            >
              <span>Cartas con precios</span>
            </button>
          </>
        )}

        <a
          href={mapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="min-h-[40px] py-2 px-3.5 rounded-xl bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#EAEAEE] dark:hover:bg-[#2C2C34] text-[#18181B] dark:text-[#F4F4F5] font-semibold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer shrink-0"
          title={`Abrir ${restaurant.name} en Google Maps`}
        >
          <MapPin className="w-3.5 h-3.5 text-[#E5484D] dark:text-[#F06469]" />
          <span>Maps</span>
        </a>

        {onAddToItinerary && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onAddToItinerary(restaurant);
            }}
            className="min-h-[40px] py-2 px-3.5 rounded-xl bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#EAEAEE] dark:hover:bg-[#2C2C34] text-[#18181B] dark:text-[#F4F4F5] font-semibold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer shrink-0"
            title="Añadir restaurante a un día de tu itinerario"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Itinerario</span>
          </button>
        )}
      </div>
    </div>
  );
};
