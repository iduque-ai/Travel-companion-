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
      className={`relative overflow-hidden w-full rounded-[22px] border border-white/12 transition-all duration-200 bg-[#11221E] text-white ${
        isFloatingOverlay
          ? 'backdrop-blur-md shadow-[0_14px_38px_rgba(17,34,30,0.5)] p-4'
          : 'shadow-lg p-4 sm:p-5'
      }`}
    >

      {/* Top Bar: Pin Orb, Name, Audio Speaker, Rating & Close */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <div
            className={`w-9 h-9 rounded-full border-2 flex items-center justify-center font-mono font-bold text-xs shrink-0 ${
              isTop1
                ? 'bg-[#7BE3C0] border-white text-[#11221E]'
                : `${theme.bg} ${theme.border} ${theme.text}`
            }`}
            title={`Puesto #${rankNumber} en el mapa`}
          >
            <span>{rankNumber}</span>
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap text-[11px]">
              {isTop1 && (
                <span className="font-semibold text-[#7BE3C0]">Recomendado #1</span>
              )}
              {restaurant.michelinGuide && (
                <span className="font-semibold text-[#FDA4AF]">
                  Michelin {restaurant.michelinGuide}
                </span>
              )}
              {restaurant.badgeLabel &&
                restaurant.source !== 'google_live' &&
                !restaurant.badgeLabel.toLowerCase().includes('google') && (
                  <span className="text-[#9BB4AC] font-medium">{restaurant.badgeLabel}</span>
                )}
              {restaurant.hasAirConditioning && (
                <span className="text-[#7DD3FC] font-medium" title="Aire acondicionado disponible">
                  A/C
                </span>
              )}
            </div>

            <div className="grid grid-cols-[1fr_auto] items-start gap-2 mt-1">
              <div className="min-w-0">
                <h3 className="font-serif font-bold text-base sm:text-lg text-white leading-tight">
                  {restaurant.name}
                </h3>
                {restaurant.nameVi && (
                  <p className="text-xs text-[#9BB4AC] truncate mt-0.5">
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
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/18 text-[#7BE3C0] border border-white/15 transition cursor-pointer flex items-center justify-center shrink-0"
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
              className="w-8 h-8 rounded-full text-[#9BB4AC] hover:text-white hover:bg-white/10 flex items-center justify-center transition cursor-pointer -mt-1 -mr-1"
              title="Cerrar resumen"
              aria-label="Cerrar resumen"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <div className="flex items-center gap-1 font-semibold text-[#7BE3C0] text-xs mt-0.5 tabular-nums">
            <Star className="w-3.5 h-3.5 fill-current shrink-0" />
            <span>{restaurant.rating.toFixed(1)}</span>
            <span className="text-[#9BB4AC] font-normal text-[11px]">
              ({restaurant.reviewsCount.toLocaleString()})
            </span>
          </div>
          <div className="font-mono text-xs text-white tabular-nums">
            <strong>{(restaurant.avgPriceVnd / 1000).toLocaleString('es-ES')}k ₫</strong>
            <span className="text-[#7BE3C0] text-[11px] ml-1 font-sans font-medium">
              ({eurPrice} €)
            </span>
          </div>
        </div>
      </div>

      {/* Must-Order Dish Highlight */}
      <div className="mt-3 px-3.5 py-2.5 rounded-xl bg-white/[0.07] border border-white/12 text-xs text-[#D9E6E2] flex items-start gap-2">
        <span className="font-semibold text-[#7BE3C0] shrink-0">Qué pedir:</span>
        <span className="font-medium text-white leading-snug flex-1">
          {restaurant.mustOrderDish}
        </span>
      </div>

      {/* Address & Opening Hours */}
      <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] text-[#9BB4AC] flex-wrap">
        <div className="flex items-center gap-1.5 min-w-0 truncate">
          <MapPin className="w-3.5 h-3.5 text-[#7BE3C0] shrink-0" />
          <span className="truncate">{restaurant.address || restaurant.district}</span>
        </div>
        {restaurant.openingHours && (
          <div className="flex items-center gap-1.5 shrink-0">
            <Clock className="w-3.5 h-3.5 text-[#7BE3C0]" />
            <span>{checkRestaurantOpenStatus(restaurant.openingHours).statusText}</span>
          </div>
        )}
      </div>

      {/* Action Buttons Row */}
      <div className="mt-3.5 pt-3 border-t border-white/10 flex flex-wrap items-center gap-2">
        {onViewMenu && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onViewMenu(restaurant, 'dishes');
              }}
              className="flex-1 min-w-[130px] min-h-[40px] py-2 px-4 rounded-full bg-[#7BE3C0] hover:bg-[#5EEAD4] text-[#11221E] font-semibold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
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
              className="min-h-[40px] py-2 px-3.5 rounded-full bg-white/10 hover:bg-white/16 text-[#D9E6E2] hover:text-white font-semibold text-xs flex items-center justify-center gap-1.5 border border-white/15 transition cursor-pointer shrink-0"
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
          className="min-h-[40px] py-2 px-3.5 rounded-full bg-white/8 hover:bg-white/14 text-white font-medium text-xs flex items-center justify-center gap-1.5 border border-white/12 transition cursor-pointer shrink-0"
          title={`Abrir ${restaurant.name} en Google Maps`}
        >
          <MapPin className="w-3.5 h-3.5 text-[#7BE3C0]" />
          <span>Maps</span>
        </a>

        {onAddToItinerary && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onAddToItinerary(restaurant);
            }}
            className="min-h-[40px] py-2 px-3.5 rounded-full bg-white/8 hover:bg-white/14 text-[#7BE3C0] font-semibold text-xs flex items-center justify-center gap-1.5 border border-[#7BE3C0]/25 transition cursor-pointer shrink-0"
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
