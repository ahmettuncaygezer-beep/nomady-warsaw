import React from 'react';

export const NomadyLogo: React.FC<{ darkText?: boolean; compact?: boolean }> = ({
  darkText = true,
  compact = false,
}) => {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        width="32"
        height="32"
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
      >
        <rect
          width="64"
          height="64"
          rx="16"
          fill={darkText ? '#13261E' : 'rgba(255,255,255,0.12)'}
          stroke={darkText ? 'none' : 'rgba(255,255,255,0.22)'}
          strokeWidth="2"
        />
        <path
          d="M19 46V18L45 46V18"
          stroke="#34B37E"
          strokeWidth="5.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="45" cy="14" r="3.5" fill="#C89B54" />
      </svg>
      {!compact && (
        <span className="flex flex-col leading-none">
          <span
            className={`font-display font-extrabold tracking-tight text-lg ${
              darkText ? 'text-ink-primary' : 'text-white'
            }`}
          >
            NOMADY
          </span>
          <span
            className={`text-[10px] font-semibold tracking-[0.18em] uppercase ${
              darkText ? 'text-ink-muted' : 'text-white/60'
            }`}
          >
            WARSAW
          </span>
        </span>
      )}
    </span>
  );
};
