import React from 'react';
import { Volume2 } from 'lucide-react';

interface AudioWaveIndicatorProps {
  isPlaying: boolean;
  size?: 'sm' | 'md' | 'lg';
  colorClass?: string;
  onStop?: () => void;
  className?: string;
}

export const AudioWaveIndicator: React.FC<AudioWaveIndicatorProps> = ({
  isPlaying,
  size = 'md',
  colorClass = 'text-[#E5484D] dark:text-[#F06469]',
  onStop,
  className = '',
}) => {
  const boxClass =
    size === 'sm' ? 'w-3.5 h-3.5' : size === 'lg' ? 'w-5 h-5' : 'w-4 h-4';

  if (!isPlaying) {
    return (
      <Volume2
        className={`${boxClass} shrink-0 ${colorClass} ${className}`}
      />
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center gap-[2px] shrink-0 overflow-hidden group ${boxClass} ${colorClass} ${className}`}
      onClick={(e) => {
        if (onStop) {
          e.stopPropagation();
          onStop();
        }
      }}
      title="Reproduciendo voz (pulsa para detener)"
      aria-hidden="true"
    >
      <span className="w-[2px] h-2.5 bg-current rounded-full animate-bounce [animation-delay:-0.3s]" />
      <span className="w-[2px] h-3.5 bg-current rounded-full animate-bounce [animation-delay:-0.15s]" />
      <span className="w-[2px] h-2 bg-current rounded-full animate-bounce [animation-delay:0s]" />
      <span className="w-[2px] h-3 bg-current rounded-full animate-bounce [animation-delay:-0.25s]" />
    </span>
  );
};
