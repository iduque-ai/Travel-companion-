import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Navigation,
  Mic,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  X,
  Lock,
  ChevronDown,
  ChevronUp,
  MapPin,
  Slash,
} from 'lucide-react';
import {
  PermissionStatusType,
  subscribePermissions,
  queryBrowserPermissions,
  requestGeolocationPermission,
  requestMicrophonePermission,
  requestAllPermissions,
  deactivatePermission,
  deactivateAllPermissions,
} from '../utils/permissions';
import { VIETNAM_SIMULATION_PRESETS } from '../utils/geolocation';
import { useScrollLock } from '../hooks/useScrollLock';
import { CountryProfile } from '../data/countries';
import { getCountryByCode } from '../utils/countryUtils';

export type { PermissionStatusType };

interface PermissionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedCountry?: CountryProfile;
  onPermissionsChange?: (geo: PermissionStatusType, mic: PermissionStatusType) => void;
  onSelectSimulationPreset?: (presetId: string) => void;
}

export const PermissionsModal: React.FC<PermissionsModalProps> = ({
  isOpen,
  onClose,
  selectedCountry,
  onPermissionsChange,
  onSelectSimulationPreset,
}) => {
  useScrollLock(isOpen);
  const country = selectedCountry || getCountryByCode('VN');

  const [geoStatus, setGeoStatus] = useState<PermissionStatusType>('unknown');
  const [micStatus, setMicStatus] = useState<PermissionStatusType>('unknown');
  const [isRequestingGeo, setIsRequestingGeo] = useState(false);
  const [isRequestingMic, setIsRequestingMic] = useState(false);
  const [isRequestingAll, setIsRequestingAll] = useState(false);
  const [showSimulation, setShowSimulation] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    const unsub = subscribePermissions((state) => {
      setGeoStatus(state.geolocation);
      setMicStatus(state.microphone);
      if (onPermissionsChange) {
        onPermissionsChange(state.geolocation, state.microphone);
      }
    });
    return unsub;
  }, [onPermissionsChange]);

  useEffect(() => {
    if (isOpen) {
      queryBrowserPermissions();
      setFeedback(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const anyGranted = geoStatus === 'granted' || micStatus === 'granted';
  const allGranted = geoStatus === 'granted' && micStatus === 'granted';
  const hasDenied = geoStatus === 'denied' || micStatus === 'denied';

  const handleRequestGeo = async () => {
    setIsRequestingGeo(true);
    setFeedback(null);
    const res = await requestGeolocationPermission();
    setIsRequestingGeo(false);
    if (res.success) {
      setFeedback('Ubicación activada correctamente.');
    } else if (res.status === 'denied') {
      setFeedback('El navegador bloqueó la ubicación. Desbloquéala desde el icono de candado junto a la dirección.');
    }
  };

  const handleDeactivateGeo = () => {
    deactivatePermission('geolocation');
    setFeedback('Ubicación desactivada en la aplicación.');
  };

  const handleRequestMic = async () => {
    setIsRequestingMic(true);
    setFeedback(null);
    const res = await requestMicrophonePermission();
    setIsRequestingMic(false);
    if (res.success) {
      setFeedback('Micrófono activado correctamente.');
    } else if (res.status === 'denied') {
      setFeedback('El navegador bloqueó el micrófono. Desbloquéalo desde el icono de candado junto a la dirección.');
    }
  };

  const handleDeactivateMic = () => {
    deactivatePermission('microphone');
    setFeedback('Micrófono desactivado en la aplicación.');
  };

  const handleRequestAll = async () => {
    setIsRequestingAll(true);
    setFeedback(null);
    const { allGranted: granted } = await requestAllPermissions();
    setIsRequestingAll(false);
    if (granted) {
      setFeedback('Todos los permisos activados con éxito.');
    }
  };

  const handleDeactivateAll = () => {
    deactivateAllPermissions();
    setFeedback('Todos los permisos han sido desactivados en la aplicación.');
  };

  const getStatusLabel = (status: PermissionStatusType) => {
    if (status === 'granted') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#16A34A] dark:text-[#4ADE80]">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Activo</span>
        </span>
      );
    }
    if (status === 'denied') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#E5484D] dark:text-[#F06469]">
          <AlertCircle className="w-3.5 h-3.5" />
          <span>Bloqueado</span>
        </span>
      );
    }
    return <span className="text-xs font-medium text-[#63636B] dark:text-[#A1A1AA]">Pendiente</span>;
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/55 backdrop-blur-sm animate-fade-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Permisos de la aplicación"
        className="bg-[#FAFAFA] dark:bg-[#111113] text-[#18181B] dark:text-[#F4F4F5] border border-[#ECECF0] dark:border-[#2B2B33] rounded-t-3xl sm:rounded-3xl w-full max-w-md overflow-hidden shadow-2xl flex flex-col max-h-[88dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="bg-white dark:bg-[#1A1A1E] border-b border-[#ECECF0] dark:border-[#2B2B33] px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="font-display font-bold text-base tracking-tight text-[#18181B] dark:text-[#F4F4F5]">
              Permisos de la aplicación
            </h3>
            <p className="text-xs text-[#63636B] dark:text-[#A1A1AA] mt-0.5">
              Controla el acceso a tu ubicación y micrófono
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-[#F3F3F5] dark:bg-[#232329] text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] flex items-center justify-center transition cursor-pointer shrink-0"
            title="Cerrar"
            aria-label="Cerrar permisos"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-3.5">
          {feedback && (
            <div className="p-3 rounded-2xl bg-[#FFF1F2] dark:bg-[#2A1619] border border-[#FECDD3] dark:border-[#542228] text-xs text-[#9F1239] dark:text-[#FECDD3] font-medium">
              {feedback}
            </div>
          )}

          {/* 1. GPS / Location Card */}
          <div className="p-4 rounded-2xl bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-[#FFF1F2] dark:bg-[#2A1619] text-[#E5484D] dark:text-[#F06469] flex items-center justify-center shrink-0">
                  <Navigation className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-[#18181B] dark:text-[#F4F4F5]">Ubicación (GPS)</h4>
                  <p className="text-[11px] text-[#63636B] dark:text-[#A1A1AA]">
                    Restaurantes y monumentos cercanos en el mapa
                  </p>
                </div>
              </div>
              {getStatusLabel(geoStatus)}
            </div>

            {geoStatus === 'granted' ? (
              <button
                type="button"
                onClick={handleDeactivateGeo}
                className="w-full min-h-[40px] py-2 px-3 rounded-xl bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#ECECF0] dark:hover:bg-[#2B2B33] text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Slash className="w-3.5 h-3.5 text-[#E5484D]" />
                <span>Desactivar ubicación</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleRequestGeo}
                disabled={isRequestingGeo}
                className="w-full min-h-[40px] py-2 px-3 rounded-xl bg-[#FFF1F2] dark:bg-[#2A1619] hover:bg-[#FFE4E6] dark:hover:bg-[#3A1B20] text-[#E5484D] dark:text-[#F06469] text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>{isRequestingGeo ? 'Comprobando...' : 'Activar ubicación'}</span>
              </button>
            )}
          </div>

          {/* 2. Microphone Card */}
          <div className="p-4 rounded-2xl bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-[#FFF1F2] dark:bg-[#2A1619] text-[#E5484D] dark:text-[#F06469] flex items-center justify-center shrink-0">
                  <Mic className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-[#18181B] dark:text-[#F4F4F5]">Micrófono</h4>
                  <p className="text-[11px] text-[#63636B] dark:text-[#A1A1AA]">
                    Dictado por voz en el traductor en vivo
                  </p>
                </div>
              </div>
              {getStatusLabel(micStatus)}
            </div>

            {micStatus === 'granted' ? (
              <button
                type="button"
                onClick={handleDeactivateMic}
                className="w-full min-h-[40px] py-2 px-3 rounded-xl bg-[#F3F3F5] dark:bg-[#232329] hover:bg-[#ECECF0] dark:hover:bg-[#2B2B33] text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Slash className="w-3.5 h-3.5 text-[#E5484D]" />
                <span>Desactivar micrófono</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleRequestMic}
                disabled={isRequestingMic}
                className="w-full min-h-[40px] py-2 px-3 rounded-xl bg-[#FFF1F2] dark:bg-[#2A1619] hover:bg-[#FFE4E6] dark:hover:bg-[#3A1B20] text-[#E5484D] dark:text-[#F06469] text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Mic className="w-3.5 h-3.5" />
                <span>{isRequestingMic ? 'Comprobando...' : 'Activar micrófono'}</span>
              </button>
            )}
          </div>

          {/* Global Actions */}
          <div className="pt-1 flex flex-col gap-2">
            {!allGranted && (
              <button
                type="button"
                onClick={handleRequestAll}
                disabled={isRequestingAll}
                className="w-full min-h-[42px] py-2.5 px-4 rounded-xl bg-[#E5484D] hover:bg-[#D1383D] text-white font-semibold text-xs transition cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>{isRequestingAll ? 'Solicitando...' : 'Activar todos los permisos'}</span>
              </button>
            )}

            {anyGranted && (
              <button
                type="button"
                onClick={handleDeactivateAll}
                className="w-full min-h-[40px] py-2 px-4 rounded-xl bg-white dark:bg-[#1A1A1E] hover:bg-[#FFF1F2] dark:hover:bg-[#2A1619] text-[#63636B] dark:text-[#A1A1AA] hover:text-[#E5484D] dark:hover:text-[#F06469] border border-[#ECECF0] dark:border-[#2B2B33] text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Slash className="w-3.5 h-3.5" />
                <span>Desactivar todos los permisos</span>
              </button>
            )}
          </div>

          {/* Browser lock hint */}
          {hasDenied && (
            <div className="p-3 rounded-2xl bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] text-[11px] text-[#63636B] dark:text-[#A1A1AA] leading-relaxed flex items-start gap-2">
              <Lock className="w-3.5 h-3.5 text-[#E5484D] dark:text-[#F06469] shrink-0 mt-0.5" />
              <div>
                <strong className="text-[#18181B] dark:text-[#F4F4F5]">Ajuste del navegador:</strong> También puedes cambiar permisos pulsando en el candado junto a la barra de dirección.
              </div>
            </div>
          )}

          {/* Optional Simulation Presets */}
          {onSelectSimulationPreset && (
            <div className="pt-2 border-t border-[#ECECF0] dark:border-[#2B2B33]">
              <button
                type="button"
                onClick={() => setShowSimulation((prev) => !prev)}
                className="w-full py-1.5 flex items-center justify-between text-xs text-[#63636B] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] font-medium transition cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#E5484D] dark:text-[#F06469]" />
                  <span>¿Estás probando fuera de {country.nameEs}?</span>
                </span>
                {showSimulation ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>

              {showSimulation && (
                <div className="mt-2 p-3 rounded-2xl bg-white dark:bg-[#1A1A1E] border border-[#ECECF0] dark:border-[#2B2B33] space-y-2">
                  <p className="text-[11px] text-[#63636B] dark:text-[#A1A1AA]">
                    Simula tu posición en una ciudad de {country.nameEs} para probar el radar de restaurantes:
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(country.isVietnamLegacy
                      ? VIETNAM_SIMULATION_PRESETS.slice(0, 4).map((p) => ({ id: p.id, name: p.name }))
                      : country.cities.slice(0, 4).map((c) => ({ id: c.id, name: c.name }))
                    ).map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          onSelectSimulationPreset(preset.id);
                          setFeedback(`Posición simulada en ${preset.name}.`);
                        }}
                        className="p-2 rounded-xl bg-[#FAFAFA] dark:bg-[#232329] hover:bg-[#FFF1F2] dark:hover:bg-[#2A1619] text-[#18181B] dark:text-[#F4F4F5] border border-[#ECECF0] dark:border-[#2B2B33] text-[11px] font-medium text-left truncate transition cursor-pointer"
                      >
                        {preset.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-white dark:bg-[#1A1A1E] border-t border-[#ECECF0] dark:border-[#2B2B33] flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-5 py-2 rounded-xl bg-[#18181B] dark:bg-[#F4F4F5] hover:bg-[#27272A] dark:hover:bg-white text-white dark:text-[#111113] font-semibold text-xs transition cursor-pointer"
          >
            Listo
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
