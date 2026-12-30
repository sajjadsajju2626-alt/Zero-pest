import React from 'react';
import { X, ArrowUpRight, Shield, Users } from 'lucide-react';
import { ActiveView, Language } from '../types';
import { t } from '../lib/i18n';
import { BRAND_INFO } from '../data/catalog';
import { PWAInstallButton } from './PWAInstallButton';

interface Props {
  open: boolean;
  onClose: () => void;
  lang: Language;
  onToggleLang: (lang: Language) => void;
  onNavigateView: (view: ActiveView) => void;
  onScrollTo: (sectionId: string) => void;
}

export const SideMenuDrawer: React.FC<Props> = ({
  open,
  onClose,
  lang,
  onToggleLang,
  onNavigateView,
  onScrollTo,
}) => {
  const copy = t(lang);
  if (!open) return null;

  const handleLink = (id: string) => {
    onNavigateView('storefront');
    onClose();
    setTimeout(() => onScrollTo(id), 80);
  };

  return (
    <div className="fixed inset-0 z-[70] flex justify-end bg-black/45" onClick={onClose}>
      <aside
        className="w-full max-w-sm bg-[#FAF8F4] h-full flex flex-col justify-between p-6 border-l border-[var(--zp-border)] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
        aria-label="Navigation Menu"
      >
        <div>
          <div className="flex items-center justify-between pb-6 border-b border-[var(--zp-border)]">
            <span className="font-display text-2xl tracking-[0.12em] text-[var(--zp-primary)]">
              {BRAND_INFO.name}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label={copy.close}
              className="p-2 text-[var(--zp-ink)] hover:bg-[var(--zp-surface-muted)] transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="py-5 border-b border-[var(--zp-border)] flex items-center justify-between">
            <span className="text-xs text-[var(--zp-ink-muted)]">Language / ഭാഷ</span>
            <div className="inline-flex border border-[var(--zp-border)] bg-white">
              <button
                type="button"
                onClick={() => onToggleLang('en')}
                className={`px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  lang === 'en'
                    ? 'bg-[var(--zp-primary)] text-[#FAF8F4]'
                    : 'text-[var(--zp-ink)] hover:bg-[var(--zp-surface-muted)]'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => onToggleLang('ml')}
                className={`px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  lang === 'ml'
                    ? 'bg-[var(--zp-primary)] text-[#FAF8F4]'
                    : 'text-[var(--zp-ink)] hover:bg-[var(--zp-surface-muted)]'
                }`}
              >
                മലയാളം
              </button>
            </div>
          </div>

          <nav className="py-6 flex flex-col gap-1 border-b border-[var(--zp-border)]">
            <button
              type="button"
              onClick={() => handleLink('collection')}
              className="text-left py-2.5 font-display text-2xl text-[var(--zp-ink)] hover:text-[var(--zp-primary)] transition-colors cursor-pointer"
            >
              {copy.navCollection}
            </button>
            <button
              type="button"
              onClick={() => handleLink('formulas')}
              className="text-left py-2.5 font-display text-2xl text-[var(--zp-ink)] hover:text-[var(--zp-primary)] transition-colors cursor-pointer"
            >
              {copy.navFormulas}
            </button>
            <button
              type="button"
              onClick={() => handleLink('reviews')}
              className="text-left py-2.5 font-display text-2xl text-[var(--zp-ink)] hover:text-[var(--zp-primary)] transition-colors cursor-pointer"
            >
              {copy.navReviews}
            </button>
            <button
              type="button"
              onClick={() => handleLink('about')}
              className="text-left py-2.5 font-display text-2xl text-[var(--zp-ink)] hover:text-[var(--zp-primary)] transition-colors cursor-pointer"
            >
              {copy.navAbout}
            </button>
          </nav>

          <div className="py-6 space-y-3">
            <PWAInstallButton lang={lang} variant="solid" />
            <a
              href={`https://wa.me/${BRAND_INFO.whatsappDigits}?text=${encodeURIComponent(
                'Hello Zero Pest Kerala, I would like to know more about your products.',
              )}`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between py-2.5 text-sm font-medium text-[var(--zp-primary)] border-b border-[var(--zp-border)] hover:opacity-80 transition-opacity"
            >
              <span>{copy.customerCare}: {BRAND_INFO.phoneDisplay}</span>
              <ArrowUpRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </a>
          </div>
        </div>

        {/* Subtle Partner & Admin access tucked neatly inside side menu */}
        <div className="pt-6 border-t border-[var(--zp-border)] space-y-2">
          <p className="text-xs text-[var(--zp-ink-muted)] mb-2">
            {lang === 'ml' ? 'വിതരണക്കാർക്കും അഡ്മിനും' : 'Trade & Operations'}
          </p>
          <button
            type="button"
            onClick={() => {
              onNavigateView('partner');
              onClose();
            }}
            className="w-full flex items-center justify-between px-3 py-2.5 text-sm text-[var(--zp-ink)] bg-white border border-[var(--zp-border)] hover:bg-[var(--zp-surface-muted)] transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <Users className="w-4 h-4 text-[var(--zp-primary)]" aria-hidden="true" />
              {copy.partnerLogin}
            </span>
            <ArrowUpRight className="w-4 h-4 text-[var(--zp-ink-muted)]" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => {
              onNavigateView('admin');
              onClose();
            }}
            className="w-full flex items-center justify-between px-3 py-2.5 text-sm text-[var(--zp-ink)] bg-white border border-[var(--zp-border)] hover:bg-[var(--zp-surface-muted)] transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <Shield className="w-4 h-4 text-[var(--zp-accent)]" aria-hidden="true" />
              {copy.adminLogin}
            </span>
            <ArrowUpRight className="w-4 h-4 text-[var(--zp-ink-muted)]" aria-hidden="true" />
          </button>
        </div>
      </aside>
    </div>
  );
};
