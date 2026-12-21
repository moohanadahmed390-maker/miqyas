import { useState } from 'react';
import { Image as ImageIcon, Eye, FileText } from 'lucide-react';
import type { Language } from '../types';

interface ClickToLoadImageProps {
  src: string;
  alt: string;
  lang: Language;
  className?: string;
}

/**
 * Click-to-load image wrapper: renders a lightweight CSS placeholder and does NOT
 * mount the <img> tag or download the asset until the user explicitly clicks "Load Image".
 */
export function ClickToLoadImage({ src, alt, lang, className = '' }: ClickToLoadImageProps) {
  const isAr = lang === 'ar';
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className={`w-full h-full flex flex-col items-center justify-center gap-2 bg-surface-muted text-ink-muted p-4 ${className}`}>
        <FileText className="w-8 h-8 opacity-60" aria-hidden="true" />
        <span className="text-xs text-center">{isAr ? 'تعذر تحميل الصورة' : 'Image unavailable'}</span>
      </div>
    );
  }

  if (!loaded) {
    return (
      <div
        className={`w-full h-full flex flex-col items-center justify-center gap-3 bg-surface-muted/80 border-s border-border-hairline p-4 text-center ${className}`}
      >
        <div className="w-10 h-10 rounded-full bg-surface border border-border-hairline flex items-center justify-center text-navy">
          <ImageIcon className="w-5 h-5" aria-hidden="true" />
        </div>
        <button
          type="button"
          onClick={() => setLoaded(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-navy bg-surface border border-border-strong hover:bg-navy-soft rounded-lg transition-colors whitespace-nowrap"
        >
          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{isAr ? 'عرض الصورة' : 'Load Image'}</span>
        </button>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`w-full h-full object-cover ${className}`}
    />
  );
}
