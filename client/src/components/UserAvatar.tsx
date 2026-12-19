import { useEffect, useState } from 'react';

const MONOGRAM_SWATCHES = ['#26231F', '#4F3B31', '#2D4A3E', '#3E4656', '#6B4C3B'];

export function getInitials(name?: string | null): string {
  const clean = (name || '').trim();
  if (!clean) return 'N';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function getAvatarSwatch(name?: string | null): string {
  const clean = name || 'Nomady';
  let hash = 0;
  for (let i = 0; i < clean.length; i += 1) {
    hash = (hash * 31 + clean.charCodeAt(i)) >>> 0;
  }
  return MONOGRAM_SWATCHES[hash % MONOGRAM_SWATCHES.length];
}

export function isRealPhotoAvatar(src?: string | null): boolean {
  if (!src) return false;
  const trimmed = src.trim();
  if (!trimmed) return false;
  if (trimmed.includes('dicebear.com')) return false;
  return trimmed.startsWith('/uploads/') || trimmed.startsWith('http://') || trimmed.startsWith('https://');
}

interface UserAvatarProps {
  src?: string | null;
  name?: string | null;
  sizeClass?: string;
  className?: string;
}

export function UserAvatar({
  src,
  name,
  sizeClass = 'w-10 h-10 text-xs',
  className = '',
}: UserAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  const showPhoto = isRealPhotoAvatar(src) && !imgFailed;

  if (showPhoto && src) {
    return (
      <img
        src={src}
        alt={name || 'Member avatar'}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${sizeClass} rounded-full object-cover bg-surface-muted shrink-0 ${className}`.trim()}
      />
    );
  }

  return (
    <span
      role="img"
      aria-label={name || 'Member avatar'}
      style={{ backgroundColor: getAvatarSwatch(name) }}
      className={`${sizeClass} rounded-full inline-flex items-center justify-center font-display font-semibold tracking-tight text-[#FAF9F6] select-none shrink-0 ${className}`.trim()}
    >
      {getInitials(name)}
    </span>
  );
}
