import React, { useState } from 'react';
import { MessageCircle, X } from 'lucide-react';
import { BottleSize, Language, ProductItem } from '../types';
import { formatINR } from '../data/catalog';
import { t } from '../lib/i18n';
import { ProductImage } from './ProductImage';

interface Props {
  product: ProductItem | null;
  imageUrl?: string;
  initialSize: BottleSize;
  lang: Language;
  whatsappDigits: string;
  onClose: () => void;
  onAddToCart: (product: ProductItem, size: BottleSize) => void;
}

export const ProductDetailModal: React.FC<Props> = ({
  product,
  imageUrl,
  initialSize,
  lang,
  whatsappDigits,
  onClose,
  onAddToCart,
}) => {
  const [size, setSize] = useState<BottleSize>(initialSize);
  const copy = t(lang);

  if (!product) return null;

  const price = size === '100ml' ? product.mrp100 : product.mrp200;
  const waText = `Hello Zero Pest Kerala, I have a question about ${product.nameEn} (${size} - ${formatINR(price)}).`;

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/55 p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl bg-[#FAF8F4] border border-[var(--zp-border)] grid grid-cols-1 md:grid-cols-2 overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#EFECE5] relative min-h-[280px] md:min-h-[480px]">
          <ProductImage
            src={imageUrl || product.imageUrl}
            alt={product.nameEn}
            fallbackTitle={product.nameEn}
            className="w-full h-full object-cover"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.close}
            className="md:hidden absolute top-3 right-3 p-2 bg-white/90 text-[var(--zp-ink)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 md:p-9 flex flex-col justify-between bg-white">
          <div>
            <div className="flex items-start justify-between gap-4 mb-2">
              <div>
                <p className="text-xs text-[var(--zp-ink-muted)] mb-1">
                  {product.isCombo ? copy.comboKicker : 'Zero Pest Botanical Formula'}
                </p>
                <h2 className="font-display text-3xl text-[var(--zp-primary)] leading-tight">
                  {lang === 'ml' ? product.nameMl : product.nameEn}
                </h2>
                <p className="text-sm text-[var(--zp-ink-muted)] mt-0.5">
                  {lang === 'ml' ? product.nameEn : product.nameMl}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={copy.close}
                className="hidden md:inline-flex p-1.5 text-[var(--zp-ink-muted)] hover:text-[var(--zp-ink)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-[var(--zp-ink-muted)] leading-relaxed mt-3 mb-6">
              {lang === 'ml' ? product.taglineMl : product.taglineEn}
            </p>

            {/* Size selector + Price */}
            <div className="flex items-center justify-between py-4 border-y border-[var(--zp-border)] mb-6">
              <div className="inline-flex border border-[var(--zp-border)] bg-[var(--zp-bg)] p-0.5">
                {(['100ml', '200ml'] as BottleSize[]).map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setSize(option)}
                    className={`px-4 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      size === option
                        ? 'bg-[var(--zp-primary)] text-[#FAF8F4]'
                        : 'text-[var(--zp-ink)] hover:bg-[var(--zp-surface-muted)]'
                    }`}
                  >
                    {option === '100ml' ? '100 ml' : '200 ml'}
                  </button>
                ))}
              </div>
              <div className="text-right">
                <span className="text-xs text-[var(--zp-ink-muted)] mr-1.5">{copy.mrp}</span>
                <span className="text-2xl font-semibold text-[var(--zp-primary)] tabular-nums">
                  {formatINR(price)}
                </span>
              </div>
            </div>

            <div className="space-y-4 text-sm">
              <div>
                <h3 className="font-semibold text-[var(--zp-ink)] mb-1">{copy.ingredients}</h3>
                <p className="text-[var(--zp-ink-muted)] leading-relaxed text-[13px]">
                  {product.ingredients}
                </p>
              </div>
              <div>
                <h3 className="font-semibold text-[var(--zp-ink)] mb-1">{copy.howToUse}</h3>
                <p className="text-[var(--zp-ink-muted)] leading-relaxed text-[13px]">
                  {lang === 'ml' ? product.usageMl : product.usageEn}
                </p>
              </div>
              <p className="text-xs text-[var(--zp-ink-muted)] pt-2 border-t border-[var(--zp-border)]">
                Lab Tested · 100% Allergen Free · Ready to Use · Best Before 24 Months
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 mt-7">
            <button
              type="button"
              onClick={() => {
                onAddToCart(product, size);
                onClose();
              }}
              className="flex-1 py-3 px-5 bg-[var(--zp-primary)] text-[#FAF8F4] text-sm font-medium hover:bg-[var(--zp-primary-hover)] transition-colors cursor-pointer"
            >
              {copy.addToBag} — {formatINR(price)}
            </button>
            <a
              href={`https://wa.me/${whatsappDigits}?text=${encodeURIComponent(waText)}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-2 py-3 px-4 border border-[var(--zp-border)] text-sm font-medium text-[var(--zp-primary)] hover:bg-[var(--zp-surface-muted)] transition-colors whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4" aria-hidden="true" />
              <span>{copy.askWhatsApp}</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
