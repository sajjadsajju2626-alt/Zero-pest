import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Language } from '../types';
import { t } from '../lib/i18n';

interface Props {
  lang: Language;
  variant?: 'subtle' | 'solid';
}

export const PWAInstallButton: React.FC<Props> = ({ lang, variant = 'subtle' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const copy = t(lang);

  if (isInstalled) return null;

  const baseClass =
    variant === 'solid'
      ? 'inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium bg-[var(--zp-primary)] text-[#FAF8F4] hover:bg-[var(--zp-primary-hover)] transition-colors whitespace-nowrap shrink-0 cursor-pointer'
      : 'inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium border border-[var(--zp-border)] text-[var(--zp-ink)] hover:bg-[var(--zp-surface-muted)] transition-colors whitespace-nowrap shrink-0 cursor-pointer';

  if (isInstallable) {
    return (
      <button type="button" onClick={install} className={baseClass}>
        <Download className="w-3.5 h-3.5" aria-hidden="true" />
        <span>{copy.installApp}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button type="button" onClick={() => setShowIOSGuide(true)} className={baseClass}>
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{copy.installApp}</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-sm bg-white border border-[var(--zp-border)] p-6 text-[var(--zp-ink)]">
              <div className="flex items-start justify-between gap-4 mb-3">
                <h3 className="font-display text-2xl text-[var(--zp-primary)]">
                  {lang === 'ml' ? 'iPhone / iPad-ൽ ഇൻസ്റ്റാൾ ചെയ്യുക' : 'Install on iPhone or iPad'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close"
                  className="p-1 text-[var(--zp-ink-muted)] hover:text-[var(--zp-ink)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-2 text-sm text-[var(--zp-ink-muted)] leading-relaxed list-decimal list-inside mb-6">
                {lang === 'ml' ? (
                  <>
                    <li>Safari ടൂൾബാറിലെ <strong>Share</strong> ബട്ടൺ അമർത്തുക.</li>
                    <li>താഴേക്ക് സ്ക്രോൾ ചെയ്ത് <strong>Add to Home Screen</strong> തിരഞ്ഞെടുക്കുക.</li>
                  </>
                ) : (
                  <>
                    <li>Tap the <strong>Share</strong> button in your Safari toolbar.</li>
                    <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                  </>
                )}
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-2.5 bg-[var(--zp-primary)] text-[#FAF8F4] text-sm font-medium hover:bg-[var(--zp-primary-hover)] transition-colors cursor-pointer"
              >
                {copy.close}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
