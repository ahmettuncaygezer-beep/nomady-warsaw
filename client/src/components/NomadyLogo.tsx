import React from 'react';

export const NomadyLogo: React.FC<{ darkText?: boolean; compact?: boolean }> = ({
  darkText = true,
  compact = false,
}) => {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <span
        className={`shrink-0 inline-flex items-center justify-center ${
          darkText
            ? 'w-9 h-9'
            : 'w-9 h-9 rounded-xl bg-[#FAF9F6] p-1 shadow-sm ring-1 ring-white/15'
        }`}
      >
        <picture className="block w-full h-full">
          <source srcSet="/media/brand/nomady-logo.webp" type="image/webp" />
          <img
            src="/media/brand/nomady-logo.png"
            alt="Nomady Warsaw"
            width={36}
            height={36}
            className="w-full h-full object-contain"
          />
        </picture>
      </span>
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
