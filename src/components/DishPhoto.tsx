import { useEffect, useState } from 'react';

export interface DishPhotoProps {
  src?: string | null;
  alt: string;
  className?: string;
}

export function DishPhoto({ src, alt, className = '' }: DishPhotoProps) {
  const trimmed = src?.trim() ?? '';
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [trimmed]);

  const showFallback = !trimmed || failed;

  if (showFallback) {
    return (
      <div
        className={`dish-photo dish-photo--placeholder ${className}`.trim()}
        role="img"
        aria-label={alt}
      >
        <span>Нет фото</span>
      </div>
    );
  }

  return (
    <img
      className={`dish-photo ${className}`.trim()}
      src={trimmed}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}