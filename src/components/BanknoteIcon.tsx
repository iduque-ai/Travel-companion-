import React from 'react';
import type { CountryBanknote } from '../data/countries';
import { buildBanknoteVisualTheme } from '../utils/banknoteVisuals';

interface BanknoteIconProps {
  bill: CountryBanknote;
  currencyCode?: string;
}

export const BanknoteIcon: React.FC<BanknoteIconProps> = ({ bill, currencyCode }) => {
  const theme = buildBanknoteVisualTheme(bill, currencyCode);

  if (theme.kind === 'coin') {
    const outerFill =
      theme.metalType === 'gold'
        ? '#D4A545'
        : theme.metalType === 'bronze'
        ? '#B87344'
        : '#A6AFB8';
    const innerFill =
      theme.metalType === 'gold'
        ? '#F4D88B'
        : theme.metalType === 'bronze'
        ? '#DFA377'
        : '#DCE2E8';
    const centerFill =
      theme.metalType === 'gold'
        ? '#B9872A'
        : theme.metalType === 'bronze'
        ? '#8D5229'
        : '#7D8792';

    return (
      <svg
        width="34"
        height="30"
        viewBox="0 0 34 30"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <circle cx="17" cy="15" r="13.5" fill={outerFill} />
        <circle cx="17" cy="15" r="10.5" fill={innerFill} />
        <circle cx="17" cy="15" r="4.2" fill={centerFill} opacity="0.55" />
        <path
          d="M10.5 9.5C12.3 7.8 14.6 7 17 7"
          stroke="#FFFFFF"
          strokeOpacity="0.65"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  return (
    <svg
      width="50"
      height="30"
      viewBox="0 0 50 30"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0 drop-shadow-[0_1px_1.5px_rgba(24,24,27,0.12)]"
    >
      {/* Polymer / paper banknote outer body */}
      <rect x="0.75" y="1.75" width="48.5" height="26.5" rx="4.5" fill={theme.paperTint} stroke={theme.baseHex} strokeWidth="1.5" />
      {/* Inner security border */}
      <rect
        x="3.75"
        y="4.75"
        width="42.5"
        height="20.5"
        rx="2.5"
        stroke={theme.baseHex}
        strokeOpacity="0.45"
        strokeWidth="1"
      />
      {/* Left color accent strip */}
      <rect x="4" y="5" width="8.5" height="20" rx="1.5" fill={theme.baseHex} fillOpacity="0.22" />
      {/* Center emblem / portrait medallion */}
      <circle cx="25" cy="15" r="6.2" fill={theme.baseHex} fillOpacity="0.2" stroke={theme.baseHex} strokeWidth="1.2" />
      <circle cx="25" cy="15" r="2.6" fill={theme.baseHex} fillOpacity="0.65" />
      {/* Subtle holographic window right */}
      <rect x="37" y="9" width="6" height="12" rx="1.5" fill="#FFFFFF" fillOpacity="0.55" stroke={theme.baseHex} strokeOpacity="0.35" strokeWidth="0.9" />
      {/* Corner value dots */}
      <circle cx="8.2" cy="9" r="1.4" fill={theme.stripeTint} fillOpacity="0.65" />
      <circle cx="8.2" cy="21" r="1.4" fill={theme.stripeTint} fillOpacity="0.65" />
    </svg>
  );
};
