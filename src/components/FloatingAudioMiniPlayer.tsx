import React, { useEffect, useState } from 'react';
import { Play, Pause, X, Headphones } from 'lucide-react';
import { ActiveTabType } from '../types';
import {
  GlobalSpeakingState,
  subscribeSpeechState,
  pauseSpeech,
  resumeSpeech,
  stopAllSpeech,
} from '../utils/speechSynthesis';
import { AudioWaveIndicator } from './AudioWaveIndicator';

export interface FloatingAudioMeta {
  title: string;
  subtitle: string;
}

/**
 * Extracts user-friendly title & subtitle ONLY for long audioguide narrations
 * (ignores brief phrase/dish pronunciations so the mini-player never flashes on short clips).
 */
export function parseAudioguideSpeechMeta(state: GlobalSpeakingState): FloatingAudioMeta | null {
  const id = state.speakingId || '';

  if (id.startsWith('tour-main-')) {
    const placeName = id.slice('tour-main-'.length).trim() || 'Audioguía';
    return {
      title: placeName,
      subtitle: state.isPaused ? 'En pausa · Introducción' : 'Audioguía · Introducción',
    };
  }

  if (id.startsWith('tour-stop-')) {
    const rest = id.slice('tour-stop-'.length);
    const dashIdx = rest.indexOf('-');
    const stopNum = dashIdx > 0 ? rest.slice(0, dashIdx) : '';
    const placeName = dashIdx > 0 ? rest.slice(dashIdx + 1).trim() : rest.trim();
    return {
      title: placeName || 'Audioguía',
      subtitle: state.isPaused
        ? `En pausa · Parada ${stopNum || '1'}`
        : `Audioguía · Parada ${stopNum || '1'}`,
    };
  }

  if (id.startsWith('chat-voice-')) {
    return {
      title: 'Guía local',
      subtitle: state.isPaused ? 'En pausa · Respuesta de audio' : 'Escuchando respuesta del guía',
    };
  }

  return null;
}

interface FloatingAudioMiniPlayerProps {
  activeTab: ActiveTabType;
  onOpenAudioGuide: () => void;
}

export const FloatingAudioMiniPlayer: React.FC<FloatingAudioMiniPlayerProps> = ({
  activeTab,
  onOpenAudioGuide,
}) => {
  const [speechState, setSpeechState] = useState<GlobalSpeakingState>({
    isSpeaking: false,
    isLoading: false,
    isPaused: false,
    speakingId: null,
    speakingText: null,
    lang: null,
    source: null,
    currentTime: 0,
    duration: 0,
    progress: 0,
  });

  useEffect(() => {
    return subscribeSpeechState((next) => {
      setSpeechState(next);
    });
  }, []);

  // Only show when user navigates away from Audioguía while a tour track is playing or paused
  if (activeTab === 'freetour') return null;

  const isActive = speechState.isSpeaking || speechState.isPaused || speechState.isLoading;
  if (!isActive) return null;

  const meta = parseAudioguideSpeechMeta(speechState);
  if (!meta) return null;

  const progressPct = Math.max(0, Math.min(100, Math.round((speechState.progress || 0) * 100)));

  const handleTogglePlayPause = () => {
    if (speechState.isPaused) {
      resumeSpeech();
    } else {
      pauseSpeech();
    }
  };

  return (
    <aside
      aria-label="Reproductor flotante de audioguía"
      className="fixed bottom-[calc(4.4rem+env(safe-area-inset-bottom,0px))] md:bottom-5 left-3 right-3 sm:left-auto sm:right-5 sm:w-[356px] z-40 rounded-2xl bg-[#18181B]/95 dark:bg-[#23232A]/95 text-white backdrop-blur-md border border-white/10 shadow-[0_12px_32px_-8px_rgba(0,0,0,0.45)] overflow-hidden animate-fade-in"
    >
      {/* Top slim playback progress bar */}
      <div className="h-[2.5px] w-full bg-white/10 overflow-hidden">
        <div
          className="h-full bg-[#E5484D] transition-all duration-300"
          style={{ width: `${speechState.isLoading ? 18 : progressPct}%` }}
        />
      </div>

      <div className="px-3 py-2.5 flex items-center gap-2.5">
        {/* Tap area to jump directly back to Audioguía */}
        <button
          type="button"
          onClick={onOpenAudioGuide}
          className="flex-1 min-w-0 flex items-center gap-2.5 text-left cursor-pointer group focus:outline-none"
          title="Volver a la audioguía"
        >
          <span className="w-9 h-9 rounded-xl bg-[#E5484D]/20 text-[#F06469] flex items-center justify-center shrink-0">
            {speechState.isSpeaking && !speechState.isPaused ? (
              <AudioWaveIndicator isPlaying size="sm" colorClass="text-[#F06469]" />
            ) : (
              <Headphones className="w-4 h-4" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-bold font-display leading-tight text-white truncate group-hover:text-[#FCA5A5] transition-colors">
              {meta.title}
            </div>
            <div className="text-[11px] text-[#A1A1AA] truncate mt-0.5">
              {speechState.isLoading ? 'Preparando narración...' : meta.subtitle}
            </div>
          </div>
        </button>

        {/* Playback Controls */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleTogglePlayPause}
            disabled={speechState.isLoading}
            className="w-9 h-9 rounded-full bg-[#E5484D] hover:bg-[#D1383D] text-white flex items-center justify-center transition-colors cursor-pointer active:scale-95 disabled:opacity-50"
            aria-label={speechState.isPaused ? 'Reanudar audioguía' : 'Pausar audioguía'}
            title={speechState.isPaused ? 'Reanudar' : 'Pausar'}
          >
            {speechState.isPaused ? (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            ) : (
              <Pause className="w-4 h-4 fill-current" />
            )}
          </button>

          <button
            type="button"
            onClick={() => stopAllSpeech()}
            className="w-9 h-9 rounded-full text-white/70 hover:text-white hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Detener audioguía"
            title="Detener audio"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </aside>
  );
};
