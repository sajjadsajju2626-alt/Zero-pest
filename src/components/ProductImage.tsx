import React, { useState } from 'react';
import { Leaf } from 'lucide-react';

interface Props {
  src?: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}

export const ProductImage: React.FC<Props> = ({ src, alt, className = '', fallbackTitle }) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#EFECE5] text-[var(--zp-primary)] p-6 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <Leaf className="w-7 h-7 stroke-[1.3] mb-2 text-[var(--zp-accent)]" aria-hidden="true" />
        <span className="font-display text-lg leading-tight">{fallbackTitle || alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
