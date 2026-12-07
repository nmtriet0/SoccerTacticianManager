import React from 'react';
import { Club } from '../game/types';

interface ClubCrestProps {
  club: Pick<Club, 'shortName' | 'primaryColor' | 'secondaryColor' | 'crestStyle' | 'name'>;
  size?: number;
  className?: string;
}

export const ClubCrest: React.FC<ClubCrestProps> = ({ club, size = 36, className = '' }) => {
  const clipId = `crest-clip-${club.shortName}-${size}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 52"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      role="img"
      aria-label={`Biểu trưng ${club.name}`}
    >
      <defs>
        <clipPath id={clipId}>
          <path d="M24 3L43 9.5V25.5C43 37.5 34.5 45.2 24 49C13.5 45.2 5 37.5 5 25.5V9.5L24 3Z" />
        </clipPath>
      </defs>

      {/* Outer shield fill */}
      <path
        d="M24 3L43 9.5V25.5C43 37.5 34.5 45.2 24 49C13.5 45.2 5 37.5 5 25.5V9.5L24 3Z"
        fill={club.primaryColor}
      />

      {/* Pattern inside shield */}
      <g clipPath={`url(#${clipId})`}>
        {club.crestStyle === 'stripes' && (
          <>
            <rect x="13" y="2" width="6" height="48" fill={club.secondaryColor} />
            <rect x="29" y="2" width="6" height="48" fill={club.secondaryColor} />
          </>
        )}
        {club.crestStyle === 'halves' && (
          <rect x="24" y="2" width="22" height="48" fill={club.secondaryColor} />
        )}
        {club.crestStyle === 'diagonal' && (
          <polygon points="0,34 48,10 48,24 0,48" fill={club.secondaryColor} />
        )}
        {club.crestStyle === 'chevron' && (
          <polygon points="4,18 24,31 44,18 44,28 24,41 4,28" fill={club.secondaryColor} />
        )}
        {club.crestStyle === 'cross' && (
          <>
            <rect x="20" y="2" width="8" height="48" fill={club.secondaryColor} />
            <rect x="4" y="21" width="40" height="8" fill={club.secondaryColor} />
          </>
        )}
        {/* Subtle top highlight */}
        <path d="M5 9.5L24 3L43 9.5V16H5V9.5Z" fill="#FFFFFF" fillOpacity="0.12" />
      </g>

      {/* Shield metallic outline */}
      <path
        d="M24 3L43 9.5V25.5C43 37.5 34.5 45.2 24 49C13.5 45.2 5 37.5 5 25.5V9.5L24 3Z"
        stroke="#E2E8F0"
        strokeOpacity="0.65"
        strokeWidth="2"
      />

      {/* Center monogram plate */}
      <rect
        x="10"
        y="18"
        width="28"
        height="14"
        rx="2"
        fill="#0B1117"
        fillOpacity="0.82"
      />
      <text
        x="24"
        y="28.5"
        textAnchor="middle"
        fill="#F8FAFC"
        fontSize="10"
        fontWeight="700"
        fontFamily="Barlow Condensed, sans-serif"
        letterSpacing="0.8"
      >
        {club.shortName}
      </text>
    </svg>
  );
};
