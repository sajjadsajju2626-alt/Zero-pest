import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  LogOut,
  MessageCircle,
  Minus,
  PackagePlus,
  RefreshCw,
} from 'lucide-react';
import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { signInWithPopup, signOut, User } from 'firebase/auth';
import {
  BottleSize,
  Language,
  PartnerRecord,
  PartnerSaleRecord,
  ProductItem,
} from '../types';
import { BRAND_INFO, formatINR, GENERATED_IMAGES } from '../data/catalog';
import {
  auth,
  buildSafeDocId,
  db,
  googleProvider,
  handleFirestoreError,
  hashPin,
  OperationType,
} from '../lib/firebase';
import { ProductImage } from './ProductImage';

interface Props {
  lang: Language;
  onToggleLang: (lang: Language) => void;
  user: User | null;
  authReady: boolean;
  products: ProductItem[];
  mediaMap: Record<string, string>;
  previewPartner?: PartnerRecord | null;
  onClearPreview?: () => void;
  onBackToStore: () => void;
}

export const PartnerPortal: React.FC<Props> = ({
  lang,
  onToggleLang,
  user,
  authReady,
  products,
  mediaMap,
  previewPartner,
  onClearPreview,
  onBackToStore,
}) => {
  const [partner, setPartner] = useState<PartnerRecord | null>(previewPartner || null);
  const [recentSales, setRecentSales] = useState<PartnerSaleRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [errMsg, setErrMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [codeInput, setCodeInput] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [restockNote, setRestockNote] = useState('');
  const [restockOpen, setRestockOpen] = useState(false);

  const isMl = lang === 'ml';

  useEffect(() => {
    if (previewPartner) {
      setPartner(previewPartner);
    }
  }, [previewPartner]);

  const loadPartnerSales = async (partnerId: string, linkedEmail?: string) => {
    try {
      const q = linkedEmail
        ? query(
            collection(db, 'partner_sales'),
            where('linkedEmail', '==', linkedEmail),
            limit(25),
          )
        : query(
            collection(db, 'partner_sales'),
            where('partnerId', '==', partnerId),
            limit(25),
          );
      const snap = await getDocs(q);
      const list: PartnerSaleRecord[] = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<PartnerSaleRecord, 'id'>) }))
        .sort((a, b) => {
          const at = (a.createdAt as { seconds?: number })?.seconds || 0;
          const bt = (b.createdAt as { seconds?: number })?.seconds || 0;
          return bt - at;
        });
      setRecentSales(list);
    } catch {
      // Quietly ignore if permissions restrict non-matching query
    }
  };

  useEffect(() => {
    if (!authReady || !user?.email || previewPartner) return;
    let active = true;
    const autoLoad = async () => {
      setLoading(true);
      setErrMsg('');
      try {
        const q = query(
          collection(db, 'partners'),
          where('linkedEmail', '==', user.email),
          limit(5),
        );
        const snap = await getDocs(q);
        if (!active) return;
        if (snap.docs.length === 1) {
          const found = {
            id: snap.docs[0].id,
            ...(snap.docs[0].data() as Omit<PartnerRecord, 'id'>),
          };
          setPartner(found);
          loadPartnerSales(found.id, found.linkedEmail);
        }
      } catch {
        // User may need to sign in with linked partner Google account
      } finally {
        if (active) setLoading(false);
      }
    };
    autoLoad();
    return () => {
      active = false;
    };
  }, [authReady, user?.email, previewPartner]);

  useEffect(() => {
    if (partner?.id && user?.email) {
      loadPartnerSales(partner.id, partner.linkedEmail || user.email);
    }
  }, [partner?.id]);

  const handleGoogleLogin = async () => {
    setErrMsg('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      setErrMsg(error instanceof Error ? error.message : 'Google sign-in failed.');
    }
  };

  const handleCodePinLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg('');
    if (!user) {
      setErrMsg(
        isMl
          ? 'ആദ്യം മുകളിലെ Google Sign-In ബട്ടൺ ഉപയോഗിച്ച് സുരക്ഷിതമായി ലോഗിൻ ചെയ്യുക.'
          : 'Please sign in with your linked Google account first to connect securely to the live database.',
      );
      return;
    }
    if (!codeInput.trim() || !pinInput.trim()) {
      setErrMsg(isMl ? 'പാർട്ണർ കോഡും പിൻ നമ്പറും നൽകുക.' : 'Enter your Partner Code / Phone and PIN.');
      return;
    }

    setLoading(true);
    try {
      const normalized = codeInput.trim();
      const pinHash = await hashPin(pinInput);
      const q = query(
        collection(db, 'partners'),
        where('linkedEmail', '==', user.email),
        limit(10),
      );
      let snap = await getDocs(q);
      if (snap.empty && user.email === BRAND_INFO.ownerBootstrapEmail) {
        snap = await getDocs(query(collection(db, 'partners'), limit(50)));
      }
      const match = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<PartnerRecord, 'id'>) }))
        .find(
          (p) =>
            p.code.toLowerCase() === normalized.toLowerCase() ||
            p.phone.replace(/\D/g, '') === normalized.replace(/\D/g, ''),
        );

      if (!match) {
        setErrMsg(
          isMl
            ? 'ഈ അക്കൗണ്ടുമായി ബന്ധിപ്പിച്ച പാർട്ണറെ കണ്ടെത്താനായില്ല.'
            : 'No partner found matching that code or phone for this account.',
        );
      } else if (!match.active) {
        setErrMsg(isMl ? 'ഈ പാർട്ണർ അക്കൗണ്ട് നിർജ്ജീവമാണ്.' : 'This partner account is inactive.');
      } else if (match.pinHash !== pinHash) {
        setErrMsg(isMl ? 'പിൻ നമ്പർ തെറ്റാണ്.' : 'Incorrect PIN. Please try again.');
      } else {
        setPartner(match);
        loadPartnerSales(match.id, match.linkedEmail);
      }
    } catch (error) {
      setErrMsg(
        error instanceof Error
          ? error.message.includes('permission')
            ? 'This Google account is not yet linked to a partner profile. Ask your Zero Pest Admin to add your email.'
            : error.message
          : 'Login failed.',
      );
    } finally {
      setLoading(false);
    }
  };

  const getRate = (product: ProductItem, size: BottleSize, tier: 'dealer' | 'shop') => {
    if (size === '100ml') {
      return tier === 'dealer' ? product.dealerRate100 : product.shopRate100;
    }
    return tier === 'dealer' ? product.dealerRate200 : product.shopRate200;
  };

  const handleMinusOneSold = async (product: ProductItem, size: BottleSize) => {
    if (!partner) return;
    setErrMsg('');
    setStatusMsg('');
    const stockKey = size === '100ml' ? 'stock100' : 'stock200';
    const sorKey = size === '100ml' ? 'saleOrReturnStock100' : 'saleOrReturnStock200';

    const regularQty = Number(partner[stockKey]?.[product.id] || 0);
    const sorQty = Number(partner[sorKey]?.[product.id] || 0);
    if (regularQty <= 0 && sorQty <= 0) return;

    // Deduct Sale-or-Return first if available so pending payable tracks live as sold
    const isSorSale = sorQty > 0;
    const unitRate = getRate(product, size, partner.priceTier);
    const mrp = size === '100ml' ? product.mrp100 : product.mrp200;
    const partnerProfit = Number(Math.max(0, mrp - unitRate).toFixed(2));
    const pendingAdded = isSorSale ? Number(unitRate.toFixed(2)) : 0;

    const updatedStock100 = { ...(partner.stock100 || {}) };
    const updatedStock200 = { ...(partner.stock200 || {}) };
    const updatedSor100 = { ...(partner.saleOrReturnStock100 || {}) };
    const updatedSor200 = { ...(partner.saleOrReturnStock200 || {}) };

    if (isSorSale) {
      if (size === '100ml') updatedSor100[product.id] = Math.max(0, sorQty - 1);
      else updatedSor200[product.id] = Math.max(0, sorQty - 1);
    } else {
      if (size === '100ml') updatedStock100[product.id] = Math.max(0, regularQty - 1);
      else updatedStock200[product.id] = Math.max(0, regularQty - 1);
    }

    const updatedPartnerFields = {
      stock100: updatedStock100,
      stock200: updatedStock200,
      saleOrReturnStock100: updatedSor100,
      saleOrReturnStock200: updatedSor200,
      pendingDue: Number((Number(partner.pendingDue || 0) + pendingAdded).toFixed(2)),
      totalSoldUnits: Number(partner.totalSoldUnits || 0) + 1,
      totalProfitEarned: Number((Number(partner.totalProfitEarned || 0) + partnerProfit).toFixed(2)),
      updatedAt: serverTimestamp(),
    };

    const saleId = buildSafeDocId('psale');
    const salePayload = {
      partnerId: partner.id,
      partnerName: partner.name.slice(0, 100),
      partnerType: partner.type,
      linkedEmail: partner.linkedEmail || '',
      productId: product.id,
      productName: product.nameEn.slice(0, 100),
      size,
      qty: 1,
      unitRate,
      mrp,
      partnerProfit,
      saleMode: isSorSale ? 'sale_or_return' : 'standard',
      pendingAdded,
      createdAt: serverTimestamp(),
    };

    setBusyKey(`${product.id}_${size}`);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'partners', partner.id), updatedPartnerFields);
      batch.set(doc(db, 'partner_sales', saleId), salePayload);
      await batch.commit();

      const nextPartner: PartnerRecord = {
        ...partner,
        ...updatedPartnerFields,
      };
      setPartner(nextPartner);
      setRecentSales((prev) => [
        { id: saleId, ...salePayload, createdAt: { seconds: Math.floor(Date.now() / 1000) } } as PartnerSaleRecord,
        ...prev,
      ]);
      setStatusMsg(
        isMl
          ? `${product.nameMl} (${size}) -1 വിറ്റു. ലാഭം: ${formatINR(partnerProfit)}${
              isSorSale ? ` · നൽകേണ്ട തുകയിൽ ചേർത്തത്: ${formatINR(pendingAdded)}` : ''
            }`
          : `Recorded -1 Sold: ${product.nameEn} (${size}). Profit +${formatINR(partnerProfit)}${
              isSorSale ? ` · Sale-or-Return due +${formatINR(pendingAdded)}` : ''
            }`,
      );
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.WRITE, `partners/${partner.id}`);
      } catch {
        setErrMsg('Could not update stock right now. Please try again.');
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleRequestRestock = async () => {
    if (!partner) return;
    setErrMsg('');
    setStatusMsg('');
    const reqId = buildSafeDocId('rstk');
    const msg =
      restockNote.trim() ||
      `Restock requested by ${partner.name} (${partner.code}).`;
    try {
      await setDoc(doc(db, 'restock_requests', reqId), {
        partnerId: partner.id,
        partnerName: partner.name.slice(0, 100),
        linkedEmail: partner.linkedEmail || '',
        phone: partner.phone.slice(0, 20),
        message: msg.slice(0, 300),
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setStatusMsg(
        isMl
          ? 'റീസ്റ്റോക്ക് അഭ്യർത്ഥന അഡ്മിന് അയച്ചു!'
          : 'Restock request sent live to Zero Pest Admin.',
      );
      setRestockNote('');
      setRestockOpen(false);
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.CREATE, `restock_requests/${reqId}`);
      } catch {
        setErrMsg('Could not send restock request.');
      }
    }
  };

  const roleLabel =
    partner?.type === 'dealer'
      ? isMl ? 'ഡീലർ / മൊത്ത വിതരണക്കാരൻ' : 'Dealer / Bulk Distributor'
      : partner?.type === 'home_reseller'
        ? isMl ? 'ഹോം റീസെല്ലർ' : 'Home Reseller'
        : isMl ? 'ഷോപ്പ്കീപ്പർ / റീട്ടെയിലർ' : 'Shopkeeper / Retailer';

  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#1C241E]">
      {/* Minimal Header */}
      <header className="sticky top-0 z-30 bg-white border-b border-[var(--zp-border)]">
        <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (onClearPreview) onClearPreview();
                onBackToStore();
              }}
              className="inline-flex items-center gap-1.5 text-sm text-[var(--zp-ink-muted)] hover:text-[var(--zp-primary)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{isMl ? 'സ്റ്റോർ' : 'Storefront'}</span>
            </button>
            <span className="text-[var(--zp-border)]">|</span>
            <h1 className="font-display text-xl md:text-2xl text-[var(--zp-primary)] truncate">
              {isMl ? 'പാർട്ണർ പോർട്ടൽ' : 'Partner Portal'}
            </h1>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="inline-flex border border-[var(--zp-border)] text-[11px] font-medium">
              <button
                type="button"
                onClick={() => onToggleLang('en')}
                className={`px-2 py-1 cursor-pointer ${
                  lang === 'en' ? 'bg-[var(--zp-primary)] text-white' : 'text-[var(--zp-ink-muted)]'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => onToggleLang('ml')}
                className={`px-2 py-1 cursor-pointer ${
                  lang === 'ml' ? 'bg-[var(--zp-primary)] text-white' : 'text-[var(--zp-ink-muted)]'
                }`}
              >
                മലയാളം
              </button>
            </div>
            {partner && (
              <button
                type="button"
                onClick={() => {
                  if (previewPartner && onClearPreview) {
                    onClearPreview();
                    setPartner(null);
                  } else {
                    setPartner(null);
                    signOut(auth).catch(() => {});
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[var(--zp-border)] hover:bg-[var(--zp-surface-muted)] cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{isMl ? 'പുറത്തുകടക്കുക' : 'Sign Out'}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-5 py-8 md:py-12">
        {!partner ? (
          <div className="max-w-md mx-auto bg-white border border-[var(--zp-border)] p-7 md:p-9 space-y-6">
            <div>
              <p className="text-xs text-[var(--zp-accent)] font-medium mb-1">
                {BRAND_INFO.fullName}
              </p>
              <h2 className="font-display text-3xl text-[var(--zp-primary)]">
                {isMl ? 'പാർട്ണർ ലോഗിൻ' : 'Partner Sign In'}
              </h2>
              <p className="text-sm text-[var(--zp-ink-muted)] mt-2 leading-relaxed">
                {isMl
                  ? 'ഡീലർമാർ, ഷോപ്പ്കീപ്പർമാർ, ഹോം റീസെല്ലർമാർ എന്നിവർക്ക് സ്വന്തം സ്റ്റോക്കും ലാഭവും ഇവിടെ കാണാം.'
                  : 'For Dealers, Shopkeepers, and Home Resellers. Manage stock with one tap and view only your own sales ledger.'}
              </p>
            </div>

            {!user ? (
              <button
                type="button"
                onClick={handleGoogleLogin}
                className="w-full py-3 px-4 bg-[var(--zp-primary)] text-[#FAF8F4] text-sm font-medium hover:bg-[var(--zp-primary-hover)] transition-colors cursor-pointer"
              >
                {isMl ? 'Google ഉപയോഗിച്ച് കണക്റ്റ് ചെയ്യുക' : 'Continue with Google Account'}
              </button>
            ) : (
              <p className="text-xs text-[var(--zp-ink-muted)] pb-3 border-b border-[var(--zp-border)]">
                Signed in as <span className="font-medium text-[var(--zp-ink)]">{user.email}</span>
              </p>
            )}

            <form onSubmit={handleCodePinLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[var(--zp-ink-muted)] mb-1">
                  {isMl ? 'പാർട്ണർ കോഡ് / ഫോൺ' : 'Partner Code or Phone'}
                </label>
                <input
                  type="text"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  placeholder="e.g. ZP-D01 or 9876543210"
                  className="w-full px-3.5 py-2.5 text-sm bg-[var(--zp-bg)] border border-[var(--zp-border)] focus:outline-none focus:border-[var(--zp-primary)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--zp-ink-muted)] mb-1">
                  {isMl ? '4-അക്ക പിൻ നമ്പർ' : '4-Digit PIN'}
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={8}
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  placeholder="••••"
                  className="w-full px-3.5 py-2.5 text-sm bg-[var(--zp-bg)] border border-[var(--zp-border)] focus:outline-none focus:border-[var(--zp-primary)]"
                />
              </div>

              {errMsg && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 px-3 py-2">
                  {errMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 bg-[var(--zp-primary)] text-[#FAF8F4] text-sm font-medium hover:bg-[var(--zp-primary-hover)] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {loading
                  ? isMl ? 'പരിശോധിക്കുന്നു...' : 'Verifying...'
                  : isMl ? 'പോർട്ടലിൽ പ്രവേശിക്കുക' : 'Enter Partner Portal'}
              </button>
            </form>

            <div className="pt-4 border-t border-[var(--zp-border)] text-xs text-[var(--zp-ink-muted)]">
              <a
                href={`https://wa.me/${BRAND_INFO.whatsappDigits}?text=${encodeURIComponent(
                  'Hello Zero Pest Kerala, I would like to register as a distribution partner.',
                )}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-[var(--zp-primary)] font-medium hover:underline"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>
                  {isMl ? 'പുതിയ പാർട്ണറായി രജിസ്റ്റർ ചെയ്യാൻ വാട്ട്‌സ്ആപ്പ് ചെയ്യുക' : 'Need a partner code? Message us on WhatsApp'}
                </span>
              </a>
            </div>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Partner Identity + Quick Actions */}
            <div className="bg-white border border-[var(--zp-border)] p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <p className="text-xs text-[var(--zp-accent)] font-medium">
                  {roleLabel} · {partner.code}
                </p>
                <h2 className="font-display text-3xl text-[var(--zp-primary)]">{partner.name}</h2>
                <p className="text-xs text-[var(--zp-ink-muted)] mt-1">
                  {partner.location} · {partner.phone} · Tier:{' '}
                  {partner.priceTier === 'dealer' ? 'Dealer Rate' : 'Shop / Reseller Rate'}
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => setRestockOpen((p) => !p)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-[var(--zp-primary)] text-[#FAF8F4] text-sm font-medium hover:bg-[var(--zp-primary-hover)] transition-colors cursor-pointer"
                >
                  <PackagePlus className="w-4 h-4" />
                  <span>{isMl ? 'റീസ്റ്റോക്ക് ആവശ്യപ്പെടുക' : 'Request Restock'}</span>
                </button>
                <a
                  href={`https://wa.me/${BRAND_INFO.whatsappDigits}?text=${encodeURIComponent(
                    `Hello Zero Pest Admin, Partner ${partner.name} (${partner.code}) needs restock support.`,
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 border border-[var(--zp-border)] text-sm text-[var(--zp-primary)] hover:bg-[var(--zp-surface-muted)]"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>WhatsApp Admin</span>
                </a>
              </div>
            </div>

            {restockOpen && (
              <div className="bg-white border border-[var(--zp-border)] p-5 flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  value={restockNote}
                  onChange={(e) => setRestockNote(e.target.value)}
                  placeholder={
                    isMl
                      ? 'ആവശ്യമുള്ള കുപ്പികളുടെ എണ്ണം എഴുതുക (ഉദാ: Fly 20, Ant 15)'
                      : 'Optional note (e.g., Need 20 Fly 100ml, 10 Ant 200ml)'
                  }
                  className="flex-1 px-3.5 py-2.5 text-sm bg-[var(--zp-bg)] border border-[var(--zp-border)] focus:outline-none focus:border-[var(--zp-primary)]"
                />
                <button
                  type="button"
                  onClick={handleRequestRestock}
                  className="px-5 py-2.5 bg-[var(--zp-primary)] text-[#FAF8F4] text-sm font-medium cursor-pointer"
                >
                  {isMl ? 'അയയ്ക്കുക' : 'Send Request'}
                </button>
              </div>
            )}

            {statusMsg && (
              <div className="bg-white border border-[var(--zp-primary)]/30 px-4 py-3 text-sm text-[var(--zp-primary)] flex items-center gap-2">
                <Check className="w-4 h-4 shrink-0" />
                <span>{statusMsg}</span>
              </div>
            )}
            {errMsg && (
              <div className="bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
                {errMsg}
              </div>
            )}

            {/* Personal Ledger Metrics (Zero Company Secrets!) */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
              {[
                { label: isMl ? 'ആകെ വിറ്റത്' : 'Units Sold', value: String(partner.totalSoldUnits || 0) },
                { label: isMl ? 'നേടിയ ലാഭം' : 'Profit Earned', value: formatINR(partner.totalProfitEarned || 0) },
                { label: isMl ? 'ആകെ എടുത്ത സ്റ്റോക്ക്' : 'Total Taken', value: formatINR(partner.totalTakenValue || 0) },
                { label: isMl ? 'അടച്ച തുക' : 'Paid', value: formatINR(partner.totalPaid || 0) },
                { label: isMl ? 'ബാക്കി നൽകാനുള്ളത്' : 'Pending Due', value: formatINR(partner.pendingDue || 0) },
              ].map((stat) => (
                <div key={stat.label} className="bg-white border border-[var(--zp-border)] p-4">
                  <p className="text-xs text-[var(--zp-ink-muted)]">{stat.label}</p>
                  <p className="text-xl md:text-2xl font-semibold text-[var(--zp-primary)] mt-1 tabular-nums">
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>

            {/* Simple -1 Sold Stock Interface */}
            <div>
              <h3 className="font-display text-2xl md:text-3xl text-[var(--zp-primary)] mb-4">
                {isMl ? 'എന്റെ സ്റ്റോക്ക് (-1 വിറ്റു)' : 'My Stock — Tap -1 Sold'}
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {products
                  .filter((p) => p.active && !p.isCombo)
                  .map((product) => {
                    const reg100 = Number(partner.stock100?.[product.id] || 0);
                    const sor100 = Number(partner.saleOrReturnStock100?.[product.id] || 0);
                    const total100 = reg100 + sor100;

                    const reg200 = Number(partner.stock200?.[product.id] || 0);
                    const sor200 = Number(partner.saleOrReturnStock200?.[product.id] || 0);
                    const total200 = reg200 + sor200;

                    const rate100 = getRate(product, '100ml', partner.priceTier);
                    const rate200 = getRate(product, '200ml', partner.priceTier);

                    return (
                      <div
                        key={product.id}
                        className="bg-white border border-[var(--zp-border)] overflow-hidden flex flex-col sm:flex-row"
                      >
                        <div className="sm:w-36 h-40 sm:h-auto shrink-0 bg-[#EFECE5]">
                          <ProductImage
                            src={mediaMap[product.id] || product.imageUrl || GENERATED_IMAGES.fly}
                            alt={product.nameEn}
                            fallbackTitle={product.nameEn}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="flex-1 p-5 space-y-4">
                          <div>
                            <h4 className="font-display text-2xl text-[var(--zp-primary)]">
                              {isMl ? product.nameMl : product.nameEn}
                            </h4>
                            <p className="text-xs text-[var(--zp-ink-muted)]">
                              {isMl ? product.nameEn : product.nameMl}
                            </p>
                          </div>

                          {/* 100ml row */}
                          <div className="flex items-center justify-between gap-3 pt-3 border-t border-[var(--zp-border)]">
                            <div>
                              <div className="text-sm font-semibold tabular-nums">
                                100 ml · {total100} {isMl ? 'എണ്ണം' : 'left'}
                              </div>
                              <div className="text-[11px] text-[var(--zp-ink-muted)] tabular-nums">
                                Rate {formatINR(rate100)} · MRP {formatINR(product.mrp100)}
                                {sor100 > 0 ? ` · ${sor100} Sale-or-Return` : ''}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={total100 <= 0 || busyKey === `${product.id}_100ml`}
                              onClick={() => handleMinusOneSold(product, '100ml')}
                              className="inline-flex items-center gap-1 px-4 py-2.5 bg-[var(--zp-primary)] text-[#FAF8F4] text-xs font-semibold hover:bg-[var(--zp-primary-hover)] disabled:opacity-35 transition-colors whitespace-nowrap cursor-pointer"
                            >
                              {busyKey === `${product.id}_100ml` ? (
                                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Minus className="w-3.5 h-3.5" />
                              )}
                              <span>{isMl ? '1 വിറ്റു' : '1 Sold'}</span>
                            </button>
                          </div>

                          {/* 200ml row */}
                          <div className="flex items-center justify-between gap-3 pt-3 border-t border-[var(--zp-border)]">
                            <div>
                              <div className="text-sm font-semibold tabular-nums">
                                200 ml · {total200} {isMl ? 'എണ്ണം' : 'left'}
                              </div>
                              <div className="text-[11px] text-[var(--zp-ink-muted)] tabular-nums">
                                Rate {formatINR(rate200)} · MRP {formatINR(product.mrp200)}
                                {sor200 > 0 ? ` · ${sor200} Sale-or-Return` : ''}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={total200 <= 0 || busyKey === `${product.id}_200ml`}
                              onClick={() => handleMinusOneSold(product, '200ml')}
                              className="inline-flex items-center gap-1 px-4 py-2.5 bg-[var(--zp-primary)] text-[#FAF8F4] text-xs font-semibold hover:bg-[var(--zp-primary-hover)] disabled:opacity-35 transition-colors whitespace-nowrap cursor-pointer"
                            >
                              {busyKey === `${product.id}_200ml` ? (
                                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Minus className="w-3.5 h-3.5" />
                              )}
                              <span>{isMl ? '1 വിറ്റു' : '1 Sold'}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>

            {/* Recent Sales Log */}
            <div className="bg-white border border-[var(--zp-border)] p-6">
              <h3 className="font-display text-2xl text-[var(--zp-primary)] mb-4">
                {isMl ? 'അവസാന വിൽപ്പനകൾ' : 'Recent Sales Log'}
              </h3>
              {recentSales.length === 0 ? (
                <p className="text-sm text-[var(--zp-ink-muted)]">
                  {isMl ? 'ഇതുവരെ വിൽപ്പന രേഖപ്പെടുത്തിയിട്ടില്ല.' : 'No sales recorded yet.'}
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="border-b border-[var(--zp-border)] text-xs text-[var(--zp-ink-muted)]">
                      <tr>
                        <th className="py-2 pr-4">Product</th>
                        <th className="py-2 pr-4">Size</th>
                        <th className="py-2 pr-4">Mode</th>
                        <th className="py-2 pr-4 text-right">Rate</th>
                        <th className="py-2 text-right">Profit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--zp-border)]">
                      {recentSales.map((s) => (
                        <tr key={s.id}>
                          <td className="py-2.5 pr-4">{s.productName}</td>
                          <td className="py-2.5 pr-4 tabular-nums">{s.size}</td>
                          <td className="py-2.5 pr-4 text-xs text-[var(--zp-ink-muted)]">
                            {s.saleMode === 'sale_or_return' ? 'Sale-or-Return' : 'Standard'}
                          </td>
                          <td className="py-2.5 pr-4 text-right tabular-nums">
                            {formatINR(s.unitRate)}
                          </td>
                          <td className="py-2.5 text-right tabular-nums font-medium text-[var(--zp-primary)]">
                            +{formatINR(s.partnerProfit)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
