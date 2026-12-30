import React, { useMemo, useState } from 'react';
import {
  Check,
  Menu,
  MessageCircle,
  ShoppingBag,
  Star,
  X,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  ActiveView,
  BottleSize,
  CartItem,
  Language,
  ProductItem,
  ReviewRecord,
  StoreConfig,
} from '../types';
import {
  BRAND_INFO,
  formatINR,
  GENERATED_IMAGES,
  SEASONAL_THEMES,
  TRUST_BADGES,
} from '../data/catalog';
import { t } from '../lib/i18n';
import { buildSafeDocId, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { ProductImage } from './ProductImage';
import { ProductDetailModal } from './ProductDetailModal';
import { PWAInstallButton } from './PWAInstallButton';

interface Props {
  lang: Language;
  onToggleLang: (lang: Language) => void;
  config: StoreConfig;
  products: ProductItem[];
  mediaMap: Record<string, string>;
  reviews: ReviewRecord[];
  cart: CartItem[];
  onAddToCart: (product: ProductItem, size: BottleSize) => void;
  onOpenCart: () => void;
  onOpenMenu: () => void;
  onNavigateView: (view: ActiveView) => void;
}

export const Storefront: React.FC<Props> = ({
  lang,
  onToggleLang,
  config,
  products,
  mediaMap,
  reviews,
  cart,
  onAddToCart,
  onOpenCart,
  onOpenMenu,
  onNavigateView,
}) => {
  const copy = t(lang);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [selectedSizes, setSelectedSizes] = useState<Record<string, BottleSize>>({});
  const [justAddedKey, setJustAddedKey] = useState<string | null>(null);
  const [activeProduct, setActiveProduct] = useState<ProductItem | null>(null);

  // Review form state
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [revName, setRevName] = useState('');
  const [revLocation, setRevLocation] = useState('');
  const [revProductId, setRevProductId] = useState('fly_remover');
  const [revRating, setRevRating] = useState(5);
  const [revComment, setRevComment] = useState('');
  const [revBusy, setRevBusy] = useState(false);
  const [revMsg, setRevMsg] = useState('');
  const [revErr, setRevErr] = useState('');

  const whatsappDigits = (config.whatsappNumber || BRAND_INFO.whatsappDigits).replace(/\D/g, '');
  const cartCount = cart.reduce((sum, item) => sum + item.qty, 0);

  const activeThemeMeta = useMemo(
    () => SEASONAL_THEMES.find((th) => th.id === config.activeTheme) || SEASONAL_THEMES[0],
    [config.activeTheme],
  );

  const bannerText =
    config.activeTheme === 'custom'
      ? lang === 'ml'
        ? config.customOfferMl || activeThemeMeta.bannerMl
        : config.customOfferEn || activeThemeMeta.bannerEn
      : lang === 'ml'
        ? activeThemeMeta.bannerMl
        : activeThemeMeta.bannerEn;

  const coreProducts = useMemo(
    () => products.filter((p) => p.active && !p.isCombo).sort((a, b) => a.sortOrder - b.sortOrder),
    [products],
  );
  const comboProducts = useMemo(
    () => products.filter((p) => p.active && p.isCombo).sort((a, b) => a.sortOrder - b.sortOrder),
    [products],
  );

  const approvedReviews = useMemo(
    () =>
      reviews
        .filter((r) => r.approved)
        .sort((a, b) => Number(b.featured) - Number(a.featured)),
    [reviews],
  );

  const getProductImage = (product: ProductItem) =>
    mediaMap[product.id] || product.imageUrl || GENERATED_IMAGES.combo;

  const logoSrc = mediaMap['brand_logo'] || config.logoUrl;
  const bulkPhotoSrc = mediaMap['bulk_stock'] || config.bulkPhotoUrl || GENERATED_IMAGES.combo;

  const getSize = (productId: string): BottleSize => selectedSizes[productId] || '100ml';

  const handleQuickAdd = (product: ProductItem) => {
    const size = getSize(product.id);
    onAddToCart(product, size);
    const key = `${product.id}_${size}`;
    setJustAddedKey(key);
    setTimeout(() => setJustAddedKey((curr) => (curr === key ? null : curr)), 1200);
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRevErr('');
    setRevMsg('');
    if (revName.trim().length < 2) {
      setRevErr(lang === 'ml' ? 'ദയവായി നിങ്ങളുടെ പേര് നൽകുക.' : 'Please enter your name.');
      return;
    }
    if (revComment.trim().length < 3) {
      setRevErr(lang === 'ml' ? 'ദയവായി അഭിപ്രായം എഴുതുക.' : 'Please write a short review.');
      return;
    }
    setRevBusy(true);
    const prod = products.find((p) => p.id === revProductId);
    const reviewId = buildSafeDocId('rev');
    try {
      await setDoc(doc(db, 'reviews', reviewId), {
        productId: revProductId,
        productName: (prod?.nameEn || 'Zero Pest').slice(0, 100),
        customerName: revName.trim().slice(0, 80),
        location: revLocation.trim().slice(0, 80),
        rating: revRating,
        comment: revComment.trim().slice(0, 600),
        approved: false,
        featured: false,
        createdAt: serverTimestamp(),
      });
      setRevMsg(copy.reviewSuccess);
      setRevName('');
      setRevLocation('');
      setRevComment('');
      setRevRating(5);
      setShowReviewForm(false);
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.CREATE, `reviews/${reviewId}`);
      } catch {
        setRevErr(
          lang === 'ml'
            ? 'അഭിപ്രായം അയയ്ക്കുന്നതിൽ തടസ്സമുണ്ടായി.'
            : 'Could not submit review right now. Please try again.',
        );
      }
    } finally {
      setRevBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--zp-bg)] text-[var(--zp-ink)]">
      {/* Slim Optional Seasonal Offer Strip */}
      {config.bannerEnabled && !bannerDismissed && (
        <div
          className="w-full px-4 py-2 text-center text-xs tracking-wide flex items-center justify-center gap-3 relative"
          style={{
            backgroundColor: 'var(--zp-banner-bg)',
            color: 'var(--zp-banner-text)',
          }}
        >
          <span className="truncate max-w-[85vw]">{bannerText}</span>
          <button
            type="button"
            onClick={() => setBannerDismissed(true)}
            aria-label="Dismiss offer banner"
            className="absolute right-3 p-1 opacity-75 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 bg-[#FAF8F4]/95 backdrop-blur-sm border-b border-[var(--zp-border)]">
        <div className="max-w-[1280px] mx-auto px-5 md:px-10 h-16 md:h-20 flex items-center justify-between gap-6">
          {/* Zone 1: Brand Wordmark */}
          <a
            href="#top"
            className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 text-[var(--zp-primary)]"
          >
            {logoSrc ? (
              <img
                src={logoSrc}
                alt={BRAND_INFO.name}
                className="h-8 md:h-9 w-auto object-contain"
              />
            ) : (
              <span className="font-display text-2xl md:text-[26px] font-semibold tracking-[0.14em] leading-none">
                {BRAND_INFO.name}
              </span>
            )}
          </a>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-[var(--zp-ink-muted)]">
            <a
              href="#collection"
              className="hover:text-[var(--zp-primary)] transition-colors whitespace-nowrap shrink-0"
            >
              {copy.navCollection}
            </a>
            <a
              href="#formulas"
              className="hover:text-[var(--zp-primary)] transition-colors whitespace-nowrap shrink-0"
            >
              {copy.navFormulas}
            </a>
            <a
              href="#reviews"
              className="hover:text-[var(--zp-primary)] transition-colors whitespace-nowrap shrink-0"
            >
              {copy.navReviews}
            </a>
            <a
              href="#about"
              className="hover:text-[var(--zp-primary)] transition-colors whitespace-nowrap shrink-0"
            >
              {copy.navAbout}
            </a>
          </nav>

          {/* Zone 3: Language Switcher + Bag + Menu */}
          <div className="flex items-center gap-2.5 md:gap-4 shrink-0">
            <div className="inline-flex items-center border border-[var(--zp-border)] bg-white text-[11px] font-medium whitespace-nowrap shrink-0">
              <button
                type="button"
                onClick={() => onToggleLang('en')}
                className={`px-2 py-1 transition-colors cursor-pointer ${
                  lang === 'en'
                    ? 'bg-[var(--zp-primary)] text-[#FAF8F4]'
                    : 'text-[var(--zp-ink-muted)] hover:text-[var(--zp-ink)]'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => onToggleLang('ml')}
                className={`px-2 py-1 transition-colors cursor-pointer ${
                  lang === 'ml'
                    ? 'bg-[var(--zp-primary)] text-[#FAF8F4]'
                    : 'text-[var(--zp-ink-muted)] hover:text-[var(--zp-ink)]'
                }`}
              >
                മലയാളം
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenCart}
              aria-label={copy.bag}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[var(--zp-primary)] text-[#FAF8F4] hover:bg-[var(--zp-primary-hover)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="tabular-nums">{copy.bag} ({cartCount})</span>
            </button>

            <button
              type="button"
              onClick={onOpenMenu}
              aria-label={copy.menu}
              className="p-2 text-[var(--zp-ink)] hover:bg-[var(--zp-surface-muted)] transition-colors shrink-0 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Split */}
        <section className="max-w-[1280px] mx-auto px-5 md:px-10 py-10 md:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-center py-4 lg:py-8">
              <p className="text-xs tracking-[0.08em] text-[var(--zp-accent)] font-medium mb-4">
                {copy.heroKicker}
              </p>
              <h1
                className={`font-display text-[var(--zp-primary)] mb-5 ${
                  lang === 'ml'
                    ? 'text-[clamp(1.95rem,3.5vw,3.05rem)] leading-[1.45] font-semibold'
                    : 'text-[clamp(2.4rem,4.4vw,4rem)] leading-[1.06] font-medium'
                }`}
                style={{
                  textWrap: 'balance',
                  ...(lang === 'ml'
                    ? { fontFamily: '"Noto Serif Malayalam", "Cormorant Garamond", Georgia, serif' }
                    : {}),
                }}
              >
                {copy.heroTitle}
              </h1>
              <p className="text-[15px] md:text-base text-[var(--zp-ink-muted)] leading-relaxed max-w-[46ch] mb-8">
                {copy.heroSubtitle}
              </p>
              <div className="flex flex-wrap items-center gap-4">
                <a
                  href="#collection"
                  className="px-7 py-3.5 bg-[var(--zp-primary)] text-[#FAF8F4] text-sm font-medium hover:bg-[var(--zp-primary-hover)] transition-colors whitespace-nowrap"
                >
                  {copy.heroPrimaryCta}
                </a>
                <a
                  href={`https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
                    'Hello Zero Pest Kerala, I would like guidance on your organic pest-control sprays.',
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 py-3 text-sm font-medium text-[var(--zp-primary)] border-b border-[var(--zp-accent)] hover:opacity-80 transition-opacity whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4" aria-hidden="true" />
                  <span>{copy.heroSecondaryCta}</span>
                </a>
              </div>
            </div>

            <div className="lg:col-span-7 min-h-[300px] md:min-h-[420px] lg:min-h-[500px] bg-[#EFECE5] overflow-hidden">
              <ProductImage
                src={GENERATED_IMAGES.hero}
                alt="Zero Pest Kerala botanical home-care sprays with neem and tulsi"
                fallbackTitle="ZERO PEST Kerala"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          {/* Calm Trust Strip (Unboxed Typography) */}
          <div className="mt-10 md:mt-14 pt-6 border-t border-[var(--zp-border)] flex flex-wrap items-center justify-center gap-x-6 gap-y-2.5 text-xs md:text-[13px] text-[var(--zp-ink-muted)]">
            {TRUST_BADGES.map((badge, i) => (
              <React.Fragment key={badge.en}>
                <span className="whitespace-nowrap">{lang === 'ml' ? badge.ml : badge.en}</span>
                {i < TRUST_BADGES.length - 1 && (
                  <span aria-hidden="true" className="text-[var(--zp-accent)]">
                    ·
                  </span>
                )}
              </React.Fragment>
            ))}
          </div>
        </section>

        {/* Featured 4 Products Collection */}
        <section id="collection" className="max-w-[1280px] mx-auto px-5 md:px-10 py-14 md:py-20">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10 pb-5 border-b border-[var(--zp-border)]">
            <div>
              <h2 className="font-display text-3xl md:text-4xl text-[var(--zp-primary)] font-medium">
                {copy.collectionHeading}
              </h2>
              <p className="text-sm text-[var(--zp-ink-muted)] mt-1.5 max-w-[54ch]">
                {copy.collectionSub}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-7">
            {coreProducts.map((product) => {
              const size = getSize(product.id);
              const price = size === '100ml' ? product.mrp100 : product.mrp200;
              const isJustAdded = justAddedKey === `${product.id}_${size}`;
              const waQuery = `Hello Zero Pest Kerala, I'd like to ask about ${product.nameEn} (${size} - ${formatINR(price)}).`;

              return (
                <article
                  key={product.id}
                  className="bg-white border border-[var(--zp-border)] flex flex-col transition-transform duration-200 hover:-translate-y-0.5"
                >
                  <button
                    type="button"
                    onClick={() => setActiveProduct(product)}
                    className="aspect-[4/3] w-full bg-[#EFECE5] overflow-hidden cursor-pointer block"
                    aria-label={`View details for ${product.nameEn}`}
                  >
                    <ProductImage
                      src={getProductImage(product)}
                      alt={`${product.nameEn} (${product.nameMl})`}
                      fallbackTitle={product.nameEn}
                      className="w-full h-full object-cover"
                    />
                  </button>

                  <div className="p-5 flex-1 flex flex-col justify-between">
                    <div>
                      <p className="text-xs text-[var(--zp-ink-muted)] mb-1">
                        {lang === 'ml' ? product.nameEn : product.nameMl}
                      </p>
                      <h3 className="font-display text-2xl text-[var(--zp-primary)] font-medium leading-tight">
                        {lang === 'ml' ? product.nameMl : product.nameEn}
                      </h3>
                      <p className="text-[13px] text-[var(--zp-ink-muted)] leading-relaxed mt-2 min-h-[38px]">
                        {lang === 'ml' ? product.taglineMl : product.taglineEn}
                      </p>
                    </div>

                    <div className="mt-5 pt-4 border-t border-[var(--zp-border)] space-y-3.5">
                      {/* 100ml / 200ml size selector + MRP */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="inline-flex border border-[var(--zp-border)] bg-[var(--zp-bg)] p-0.5">
                          {(['100ml', '200ml'] as BottleSize[]).map((option) => (
                            <button
                              key={option}
                              type="button"
                              onClick={() =>
                                setSelectedSizes((prev) => ({ ...prev, [product.id]: option }))
                              }
                              className={`px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                                size === option
                                  ? 'bg-[var(--zp-primary)] text-[#FAF8F4]'
                                  : 'text-[var(--zp-ink-muted)] hover:text-[var(--zp-ink)]'
                              }`}
                            >
                              {option === '100ml' ? '100 ml' : '200 ml'}
                            </button>
                          ))}
                        </div>
                        <span className="text-lg font-semibold text-[var(--zp-ink)] tabular-nums">
                          {formatINR(price)}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleQuickAdd(product)}
                        className="w-full py-2.5 px-4 bg-[var(--zp-primary)] text-[#FAF8F4] text-xs font-medium hover:bg-[var(--zp-primary-hover)] transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        {isJustAdded ? (
                          <>
                            <Check className="w-3.5 h-3.5" /> {copy.added}
                          </>
                        ) : (
                          <span>
                            {copy.addToBag} · {size === '100ml' ? '100 ml' : '200 ml'}
                          </span>
                        )}
                      </button>

                      <div className="flex items-center justify-between text-xs pt-0.5">
                        <button
                          type="button"
                          onClick={() => setActiveProduct(product)}
                          className="text-[var(--zp-ink-muted)] hover:text-[var(--zp-primary)] underline underline-offset-4 cursor-pointer"
                        >
                          {copy.viewDetails}
                        </button>
                        <a
                          href={`https://wa.me/${whatsappDigits}?text=${encodeURIComponent(waQuery)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[var(--zp-primary)] hover:opacity-75 transition-opacity"
                        >
                          <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>WhatsApp</span>
                        </a>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* 4-in-1 Combo Pack Showcase */}
          {comboProducts.map((combo) => {
            const size = getSize(combo.id);
            const price = size === '100ml' ? combo.mrp100 : combo.mrp200;
            const isJustAdded = justAddedKey === `${combo.id}_${size}`;
            return (
              <div
                key={combo.id}
                className="mt-10 bg-white border border-[var(--zp-border)] grid grid-cols-1 lg:grid-cols-12 items-stretch overflow-hidden"
              >
                <div className="lg:col-span-6 bg-[#EFECE5] min-h-[260px]">
                  <ProductImage
                    src={getProductImage(combo)}
                    alt={combo.nameEn}
                    fallbackTitle={combo.nameEn}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="lg:col-span-6 p-7 md:p-11 flex flex-col justify-center">
                  <p className="text-xs tracking-[0.06em] text-[var(--zp-accent)] font-medium mb-2">
                    {copy.comboKicker}
                  </p>
                  <h3 className="font-display text-3xl md:text-4xl text-[var(--zp-primary)] font-medium leading-tight">
                    {lang === 'ml' ? combo.nameMl : copy.comboHeading}
                  </h3>
                  <p className="text-sm text-[var(--zp-ink-muted)] mt-3 leading-relaxed max-w-[46ch]">
                    {lang === 'ml' ? combo.taglineMl : copy.comboSub}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-4 py-5 my-5 border-y border-[var(--zp-border)]">
                    <div className="inline-flex border border-[var(--zp-border)] bg-[var(--zp-bg)] p-0.5">
                      {(['100ml', '200ml'] as BottleSize[]).map((option) => (
                        <button
                          key={option}
                          type="button"
                          onClick={() =>
                            setSelectedSizes((prev) => ({ ...prev, [combo.id]: option }))
                          }
                          className={`px-4 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                            size === option
                              ? 'bg-[var(--zp-primary)] text-[#FAF8F4]'
                              : 'text-[var(--zp-ink-muted)] hover:text-[var(--zp-ink)]'
                          }`}
                        >
                          {option === '100ml' ? '4 × 100 ml' : '4 × 200 ml'}
                        </button>
                      ))}
                    </div>
                    <div className="text-right">
                      <span className="text-xs text-[var(--zp-ink-muted)] mr-2">{copy.mrp}</span>
                      <span className="text-2xl font-semibold text-[var(--zp-primary)] tabular-nums">
                        {formatINR(price)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    <button
                      type="button"
                      onClick={() => handleQuickAdd(combo)}
                      className="px-7 py-3 bg-[var(--zp-primary)] text-[#FAF8F4] text-sm font-medium hover:bg-[var(--zp-primary-hover)] transition-colors inline-flex items-center gap-2 cursor-pointer"
                    >
                      {isJustAdded ? (
                        <>
                          <Check className="w-4 h-4" /> {copy.added}
                        </>
                      ) : (
                        <span>
                          {copy.addToBag} — {formatINR(price)}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveProduct(combo)}
                      className="text-sm text-[var(--zp-ink-muted)] hover:text-[var(--zp-primary)] underline underline-offset-4 cursor-pointer"
                    >
                      {copy.viewDetails}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </section>

        {/* Formulas & Kerala Craftsmanship */}
        <section id="formulas" className="bg-white border-y border-[var(--zp-border)]">
          <div className="max-w-[1280px] mx-auto px-5 md:px-10 py-16 md:py-24 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs tracking-[0.06em] text-[var(--zp-accent)] font-medium mb-3">
                {copy.storyKicker}
              </p>
              <h2
                className="font-display text-3xl md:text-4xl text-[var(--zp-primary)] font-medium leading-tight mb-5"
                style={{ textWrap: 'balance' }}
              >
                {copy.storyTitle}
              </h2>
              <p className="text-[15px] text-[var(--zp-ink-muted)] leading-relaxed mb-7 max-w-[54ch]">
                {copy.storyBody}
              </p>

              <div className="space-y-3 text-sm pt-5 border-t border-[var(--zp-border)]">
                <div>
                  <span className="text-xs text-[var(--zp-ink-muted)] block mb-0.5">
                    {copy.mfdBy}
                  </span>
                  <span className="text-[var(--zp-ink)] font-semibold block">
                    {BRAND_INFO.marketedBy}
                  </span>
                  <span className="text-[var(--zp-ink)] font-medium block">
                    {BRAND_INFO.marketedAddress}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-[var(--zp-ink-muted)] block mb-0.5">
                    {copy.customerCare}
                  </span>
                  <a
                    href={`https://wa.me/${whatsappDigits}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[var(--zp-primary)] font-medium tabular-nums hover:underline"
                  >
                    {BRAND_INFO.phoneDisplay}
                  </a>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 bg-[var(--zp-bg)] border border-[var(--zp-border)] flex flex-col justify-between">
              <div className="aspect-[16/10] w-full bg-[#EFECE5] overflow-hidden">
                <ProductImage
                  src={bulkPhotoSrc}
                  alt="Zero Pest Kerala bulk stock and distribution packs"
                  fallbackTitle="Distribution & Bulk Stock"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-6 md:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="font-display text-2xl text-[var(--zp-primary)] font-medium">
                    {copy.bulkHeading}
                  </h3>
                  <p className="text-xs text-[var(--zp-ink-muted)] mt-1 max-w-[40ch] leading-relaxed">
                    {copy.bulkBody}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateView('partner')}
                  className="px-5 py-2.5 border border-[var(--zp-primary)] text-[var(--zp-primary)] text-xs font-medium hover:bg-[var(--zp-primary)] hover:text-[#FAF8F4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copy.becomePartner}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Unified Synced Reviews */}
        <section id="reviews" className="max-w-[1280px] mx-auto px-5 md:px-10 py-16 md:py-24">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10 pb-5 border-b border-[var(--zp-border)]">
            <div>
              <h2 className="font-display text-3xl md:text-4xl text-[var(--zp-primary)] font-medium">
                {copy.reviewsHeading}
              </h2>
              <p className="text-sm text-[var(--zp-ink-muted)] mt-1">{copy.reviewsSub}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowReviewForm((prev) => !prev);
                setRevMsg('');
                setRevErr('');
              }}
              className="px-5 py-2.5 border border-[var(--zp-border)] bg-white text-xs font-medium text-[var(--zp-primary)] hover:bg-[var(--zp-surface-muted)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {showReviewForm ? copy.close : copy.writeReview}
            </button>
          </div>

          {revMsg && (
            <div className="mb-8 p-4 bg-white border border-[var(--zp-primary)]/25 text-sm text-[var(--zp-primary)]">
              {revMsg}
            </div>
          )}

          {showReviewForm && (
            <form
              onSubmit={handleReviewSubmit}
              className="mb-10 bg-white border border-[var(--zp-border)] p-6 md:p-8 max-w-2xl space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <input
                  type="text"
                  required
                  value={revName}
                  onChange={(e) => setRevName(e.target.value)}
                  placeholder={copy.yourName}
                  className="px-3.5 py-2.5 text-sm bg-[var(--zp-bg)] border border-[var(--zp-border)] focus:outline-none focus:border-[var(--zp-primary)]"
                />
                <input
                  type="text"
                  value={revLocation}
                  onChange={(e) => setRevLocation(e.target.value)}
                  placeholder={copy.yourLocation}
                  className="px-3.5 py-2.5 text-sm bg-[var(--zp-bg)] border border-[var(--zp-border)] focus:outline-none focus:border-[var(--zp-primary)]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4">
                <select
                  value={revProductId}
                  onChange={(e) => setRevProductId(e.target.value)}
                  className="px-3.5 py-2.5 text-sm bg-[var(--zp-bg)] border border-[var(--zp-border)] focus:outline-none focus:border-[var(--zp-primary)]"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {lang === 'ml' ? p.nameMl : p.nameEn}
                    </option>
                  ))}
                </select>

                <div className="inline-flex items-center gap-1" role="radiogroup" aria-label="Rating">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRevRating(star)}
                      aria-label={`${star} stars`}
                      className="p-1 cursor-pointer"
                    >
                      <Star
                        className={`w-5 h-5 ${
                          star <= revRating
                            ? 'fill-[#B69352] text-[#B69352]'
                            : 'text-[var(--zp-border)]'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <textarea
                rows={3}
                required
                value={revComment}
                onChange={(e) => setRevComment(e.target.value)}
                placeholder={copy.yourComment}
                className="w-full px-3.5 py-2.5 text-sm bg-[var(--zp-bg)] border border-[var(--zp-border)] focus:outline-none focus:border-[var(--zp-primary)] resize-none"
              />

              {revErr && <p className="text-xs text-red-700">{revErr}</p>}

              <button
                type="submit"
                disabled={revBusy}
                className="px-6 py-2.5 bg-[var(--zp-primary)] text-[#FAF8F4] text-sm font-medium hover:bg-[var(--zp-primary-hover)] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {revBusy ? 'Submitting...' : copy.submitReview}
              </button>
            </form>
          )}

          {approvedReviews.length === 0 ? (
            <div className="bg-white border border-[var(--zp-border)] p-10 text-center text-sm text-[var(--zp-ink-muted)]">
              {copy.noReviewsYet}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {approvedReviews.map((review) => (
                <article
                  key={review.id}
                  className="bg-white border border-[var(--zp-border)] p-6 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <div className="inline-flex items-center gap-0.5" aria-label={`${review.rating} out of 5 stars`}>
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star
                            key={i}
                            className={`w-3.5 h-3.5 ${
                              i < review.rating
                                ? 'fill-[#B69352] text-[#B69352]'
                                : 'text-[#E0DCD2]'
                            }`}
                          />
                        ))}
                      </div>
                      {review.featured && (
                        <span className="text-[11px] font-medium text-[var(--zp-accent)]">
                          {copy.featuredBadge}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-[var(--zp-ink)] leading-relaxed">
                      “{review.comment}”
                    </p>
                  </div>
                  <div className="mt-5 pt-4 border-t border-[var(--zp-border)] text-xs text-[var(--zp-ink-muted)]">
                    <span className="font-semibold text-[var(--zp-ink)]">
                      {review.customerName}
                    </span>
                    {review.location && <span> · {review.location}</span>}
                    {review.productName && (
                      <div className="mt-0.5">{review.productName}</div>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Quiet Luxury Footer */}
      <footer id="about" className="bg-[#143326] text-[#FAF8F4]">
        <div className="max-w-[1280px] mx-auto px-5 md:px-10 py-14 grid grid-cols-1 md:grid-cols-12 gap-10">
          <div className="md:col-span-5 space-y-3">
            <p className="font-display text-3xl tracking-[0.12em]">{BRAND_INFO.name}</p>
            <p className="text-xs text-[#FAF8F4]/75 pt-1 leading-relaxed max-w-[44ch]">
              {copy.mfdBy} <strong className="text-[#FAF8F4] font-semibold">{BRAND_INFO.marketedBy}</strong> · {BRAND_INFO.address}
            </p>
          </div>

          <div className="md:col-span-4 space-y-2 text-sm text-[#FAF8F4]/80">
            <p className="font-medium text-[#B69352] text-xs mb-2">{copy.customerCare}</p>
            <p>
              <a href={`https://wa.me/${whatsappDigits}`} target="_blank" rel="noreferrer" className="hover:underline">
                WhatsApp: {BRAND_INFO.phoneDisplay}
              </a>
            </p>
            <p>
              <a href={`mailto:${BRAND_INFO.email}`} className="hover:underline">
                {BRAND_INFO.email}
              </a>
            </p>
            <p>
              <a href={BRAND_INFO.instagramUrl} target="_blank" rel="noreferrer" className="hover:underline">
                Instagram: {BRAND_INFO.instagram}
              </a>
            </p>
            <p className="text-[#FAF8F4]/65">{BRAND_INFO.website}</p>
          </div>

          <div className="md:col-span-3 space-y-3 text-sm">
            <PWAInstallButton lang={lang} />
            <div className="pt-2 space-y-2 text-xs text-[#FAF8F4]/70">
              <button
                type="button"
                onClick={() => onNavigateView('partner')}
                className="block hover:text-[#FAF8F4] underline underline-offset-4 cursor-pointer"
              >
                {copy.partnerLogin}
              </button>
              <button
                type="button"
                onClick={() => onNavigateView('admin')}
                className="block hover:text-[#FAF8F4] underline underline-offset-4 cursor-pointer"
              >
                {copy.adminLogin}
              </button>
            </div>
          </div>
        </div>
        <div className="border-t border-[#FAF8F4]/12 px-5 md:px-10 py-5 text-center text-xs text-[#FAF8F4]/55">
          © {new Date().getFullYear()} {BRAND_INFO.fullName}. All rights reserved.
        </div>
      </footer>

      {/* Subtle Floating WhatsApp Inquiry Button */}
      <a
        href={`https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
          'Hello Zero Pest Kerala, I would like to place an order or ask a question.',
        )}`}
        target="_blank"
        rel="noreferrer"
        aria-label="WhatsApp Inquiry"
        className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 px-4 py-3 bg-[#143326] text-[#FAF8F4] text-xs font-medium shadow-md hover:bg-[#0E261C] transition-colors border border-[#B69352]/40"
      >
        <MessageCircle className="w-4 h-4 text-[#B69352]" aria-hidden="true" />
        <span className="hidden sm:inline">WhatsApp</span>
      </a>

      {/* Product Detail Modal */}
      <ProductDetailModal
        product={activeProduct}
        imageUrl={activeProduct ? getProductImage(activeProduct) : undefined}
        initialSize={activeProduct ? getSize(activeProduct.id) : '100ml'}
        lang={lang}
        whatsappDigits={whatsappDigits}
        onClose={() => setActiveProduct(null)}
        onAddToCart={onAddToCart}
      />
    </div>
  );
};
