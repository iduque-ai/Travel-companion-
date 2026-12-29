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

export type { PermissionStatusType };

interface PermissionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPermissionsChange?: (geo: PermissionStatusType, mic: PermissionStatusType) => void;
  onSelectSimulationPreset?: (presetId: string) => void;
}

export const PermissionsModal: React.FC<PermissionsModalProps> = ({
  isOpen,
  onClose,
  onPermissionsChange,
  onSelectSimulationPreset,
}) => {
  useScrollLock(isOpen);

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
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F6251]">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Activo</span>
        </span>
      );
    }
    if (status === 'denied') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#C2272D]">
          <AlertCircle className="w-3.5 h-3.5" />
          <span>Bloqueado</span>
        </span>
      );
    }
    return <span className="text-xs font-medium text-[#4E635D]">Pendiente</span>;
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#11221E]/60 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Permisos de la aplicación"
        className="bg-[#F4F6F3] text-[#11221E] border border-[#D7DFDA] rounded-[24px] w-full max-w-md overflow-hidden shadow-2xl flex flex-col max-h-[88dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="relative bg-[#11221E] text-white px-5 py-4 flex items-center justify-between shrink-0">
          <div>
            <h3 className="font-serif font-bold text-base tracking-tight">
              Permisos de la aplicación
            </h3>
            <p className="text-[12px] text-[#9BB4AC] mt-0.5">
              Controla el acceso a tu ubicación y micrófono
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full text-[#9BB4AC] hover:text-white hover:bg-white/10 flex items-center justify-center transition cursor-pointer"
            title="Cerrar"
            aria-label="Cerrar permisos"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-3.5">
          {feedback && (
            <div className="p-3 rounded-xl bg-[#E8F1EE] border border-[#0F6251]/30 text-xs text-[#11221E] font-medium">
              {feedback}
            </div>
          )}

          {/* 1. GPS / Location Card */}
          <div className="p-4 rounded-2xl bg-white border border-[#D7DFDA] space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-[#E8F1EE] text-[#0F6251] flex items-center justify-center shrink-0">
                  <Navigation className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-[#11221E]">Ubicación (GPS)</h4>
                  <p className="text-[11px] text-[#4E635D]">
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
                className="w-full min-h-[40px] py-2 px-3 rounded-full bg-[#F4F6F3] hover:bg-[#E8ECE9] text-[#4E635D] hover:text-[#11221E] border border-[#D7DFDA] text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Slash className="w-3.5 h-3.5 text-[#C2272D]" />
                <span>Desactivar ubicación</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleRequestGeo}
                disabled={isRequestingGeo}
                className="w-full min-h-[40px] py-2 px-3 rounded-full bg-[#E8F1EE] hover:bg-[#D5E7E1] text-[#0F6251] text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>{isRequestingGeo ? 'Comprobando...' : 'Activar ubicación'}</span>
              </button>
            )}
          </div>

          {/* 2. Microphone Card */}
          <div className="p-4 rounded-2xl bg-white border border-[#D7DFDA] space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-[#E8F1EE] text-[#0F6251] flex items-center justify-center shrink-0">
                  <Mic className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-[#11221E]">Micrófono</h4>
                  <p className="text-[11px] text-[#4E635D]">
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
                className="w-full min-h-[40px] py-2 px-3 rounded-full bg-[#F4F6F3] hover:bg-[#E8ECE9] text-[#4E635D] hover:text-[#11221E] border border-[#D7DFDA] text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Slash className="w-3.5 h-3.5 text-[#C2272D]" />
                <span>Desactivar micrófono</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleRequestMic}
                disabled={isRequestingMic}
                className="w-full min-h-[40px] py-2 px-3 rounded-full bg-[#E8F1EE] hover:bg-[#D5E7E1] text-[#0F6251] text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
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
                className="w-full min-h-[42px] py-2.5 px-4 rounded-full bg-[#0F6251] hover:bg-[#0B4D3F] text-white font-semibold text-xs transition cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
              >
                <ShieldCheck className="w-4 h-4 text-[#7BE3C0]" />
                <span>{isRequestingAll ? 'Solicitando...' : 'Activar todos los permisos'}</span>
              </button>
            )}

            {anyGranted && (
              <button
                type="button"
                onClick={handleDeactivateAll}
                className="w-full min-h-[40px] py-2 px-4 rounded-full bg-white hover:bg-[#FDF2F2] text-[#4E635D] hover:text-[#C2272D] border border-[#D7DFDA] text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Slash className="w-3.5 h-3.5" />
                <span>Desactivar todos los permisos</span>
              </button>
            )}
          </div>

          {/* Browser lock hint */}
          {hasDenied && (
            <div className="p-3 rounded-xl bg-white border border-[#D7DFDA] text-[11px] text-[#4E635D] leading-relaxed flex items-start gap-2">
              <Lock className="w-3.5 h-3.5 text-[#0F6251] shrink-0 mt-0.5" />
              <div>
                <strong className="text-[#11221E]">Ajuste del navegador:</strong> También puedes cambiar permisos pulsando en el candado junto a la barra de dirección.
              </div>
            </div>
          )}

          {/* Optional Simulation Presets */}
          {onSelectSimulationPreset && (
            <div className="pt-2 border-t border-[#D7DFDA]">
              <button
                type="button"
                onClick={() => setShowSimulation((prev) => !prev)}
                className="w-full py-1.5 flex items-center justify-between text-xs text-[#4E635D] hover:text-[#11221E] font-medium transition cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#0F6251]" />
                  <span>¿Estás probando fuera de Vietnam?</span>
                </span>
                {showSimulation ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>

              {showSimulation && (
                <div className="mt-2 p-3 rounded-xl bg-white border border-[#D7DFDA] space-y-2">
                  <p className="text-[11px] text-[#4E635D]">
                    Simula tu posición en una ciudad vietnamita para probar el radar de restaurantes:
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {VIETNAM_SIMULATION_PRESETS.slice(0, 4).map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          onSelectSimulationPreset(preset.id);
                          setFeedback(`Posición simulada en ${preset.name}.`);
                        }}
                        className="p-2 rounded-lg bg-[#F4F6F3] hover:bg-[#E8F1EE] text-[#11221E] border border-[#D7DFDA] text-[11px] font-medium text-left truncate transition cursor-pointer"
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
        <div className="px-5 py-3 bg-white border-t border-[#D7DFDA] flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-5 py-2 rounded-full bg-[#11221E] hover:bg-[#1B332D] text-white font-semibold text-xs transition cursor-pointer"
          >
            Listo
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
