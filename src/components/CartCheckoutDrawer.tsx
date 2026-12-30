import React, { useState } from 'react';
import { Check, Copy, MessageCircle, Minus, Plus, Trash2, X } from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { CartItem, CheckoutMethod, Language, StoreConfig } from '../types';
import { formatINR, generateOrderNumber } from '../data/catalog';
import { t } from '../lib/i18n';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { ProductImage } from './ProductImage';

interface Props {
  open: boolean;
  onClose: () => void;
  items: CartItem[];
  lang: Language;
  config: StoreConfig;
  onUpdateQty: (productId: string, size: '100ml' | '200ml', delta: number) => void;
  onRemoveItem: (productId: string, size: '100ml' | '200ml') => void;
  onClearCart: () => void;
}

interface PlacedReceipt {
  orderNumber: string;
  totalAmount: number;
  method: CheckoutMethod;
  whatsappUrl: string;
}

export const CartCheckoutDrawer: React.FC<Props> = ({
  open,
  onClose,
  items,
  lang,
  config,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
}) => {
  const copy = t(lang);
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [pincode, setPincode] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [receipt, setReceipt] = useState<PlacedReceipt | null>(null);

  // Payment methods driven strictly by Admin Settings switches
  const availableMethods: CheckoutMethod[] = [];
  if (config.whatsappOnly || (!config.upiEnabled && !config.codEnabled)) {
    availableMethods.push('whatsapp');
  }
  if (!config.whatsappOnly && config.upiEnabled) {
    availableMethods.push('upi');
  }
  if (!config.whatsappOnly && config.codEnabled) {
    availableMethods.push('cod');
  }
  if (!availableMethods.includes('whatsapp') && availableMethods.length === 0) {
    availableMethods.push('whatsapp');
  }

  const [selectedMethod, setSelectedMethod] = useState<CheckoutMethod>(availableMethods[0]);
  const effectiveMethod: CheckoutMethod = availableMethods.includes(selectedMethod)
    ? selectedMethod
    : availableMethods[0];

  if (!open) return null;

  const totalAmount = items.reduce((sum, item) => sum + item.unitPrice * item.qty, 0);
  const totalUnits = items.reduce((sum, item) => sum + item.qty, 0);
  const whatsappDigits = (config.whatsappNumber || '917034132343').replace(/\D/g, '');

  const handleCopyUpi = () => {
    if (!config.upiId) return;
    navigator.clipboard?.writeText(config.upiId).catch(() => {});
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 1800);
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (items.length === 0) return;
    if (customerName.trim().length < 2) {
      setErrorMsg(lang === 'ml' ? 'ദയവായി നിങ്ങളുടെ പേര് നൽകുക.' : 'Please enter your full name.');
      return;
    }
    if (phone.replace(/\D/g, '').length < 8) {
      setErrorMsg(lang === 'ml' ? 'സാധുവായ ഫോൺ നമ്പർ നൽകുക.' : 'Please enter a valid phone number.');
      return;
    }
    if (address.trim().length < 5) {
      setErrorMsg(lang === 'ml' ? 'പൂർണ്ണ വിലാസം നൽകുക.' : 'Please enter your delivery address.');
      return;
    }

    setSubmitting(true);
    const orderNumber = generateOrderNumber();

    const sanitizedItems = items.slice(0, 20).map((item) => ({
      productId: item.productId,
      nameEn: item.nameEn.slice(0, 100),
      size: item.size,
      qty: Math.max(1, Math.min(500, item.qty)),
      unitPrice: Number(item.unitPrice),
    }));

    const payload = {
      orderNumber,
      customerName: customerName.trim().slice(0, 100),
      phone: phone.trim().slice(0, 20),
      address: address.trim().slice(0, 400),
      pincode: pincode.trim().slice(0, 12),
      items: sanitizedItems,
      totalAmount: Number(totalAmount.toFixed(2)),
      totalUnits,
      paymentMethod: effectiveMethod,
      status: 'pending' as const,
      channel: 'direct' as const,
      notes: notes.trim().slice(0, 300),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'orders', orderNumber), payload);
    } catch (error) {
      setSubmitting(false);
      // Still surface structured Firestore error to log while giving user clear feedback
      try {
        handleFirestoreError(error, OperationType.CREATE, `orders/${orderNumber}`);
      } catch {
        setErrorMsg(
          lang === 'ml'
            ? 'ഓർഡർ സേവ് ചെയ്യുന്നതിൽ തകരാറുണ്ടായി. ദയവായി വീണ്ടും ശ്രമിക്കുക.'
            : 'Could not save your order online. Please check your connection and try again.',
        );
      }
      return;
    }

    const lines = [
      `*ZERO PEST KERALA — NEW ORDER*`,
      `Order ID: *#${orderNumber}*`,
      ``,
      `*Items:*`,
      ...sanitizedItems.map(
        (it) => `• ${it.nameEn} (${it.size}) × ${it.qty} = ${formatINR(it.unitPrice * it.qty)}`,
      ),
      ``,
      `*Total:* ${formatINR(totalAmount)}`,
      `*Payment:* ${
        effectiveMethod === 'whatsapp'
          ? 'WhatsApp Confirmation'
          : effectiveMethod === 'upi'
            ? `GPay / UPI (${config.upiId})`
            : 'Cash on Delivery (COD)'
      }`,
      ``,
      `*Customer:* ${customerName.trim()}`,
      `*Phone:* ${phone.trim()}`,
      `*Address:* ${address.trim()}${pincode.trim() ? ` - ${pincode.trim()}` : ''}`,
      notes.trim() ? `*Note:* ${notes.trim()}` : '',
    ].filter(Boolean);

    const whatsappUrl = `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(lines.join('\n'))}`;
    setReceipt({ orderNumber, totalAmount, method: effectiveMethod, whatsappUrl });
    onClearCart();
    setSubmitting(false);
  };

  return (
    <div className="fixed inset-0 z-[75] flex justify-end bg-black/50" onClick={onClose}>
      <aside
        className="w-full max-w-md bg-[#FAF8F4] h-full flex flex-col border-l border-[var(--zp-border)]"
        onClick={(e) => e.stopPropagation()}
        aria-label={copy.cartTitle}
      >
        <div className="flex items-center justify-between px-6 py-5 border-b border-[var(--zp-border)] bg-white">
          <h2 className="font-display text-2xl text-[var(--zp-primary)]">
            {receipt ? copy.orderConfirmed : copy.cartTitle}
          </h2>
          <button
            type="button"
            onClick={() => {
              setReceipt(null);
              onClose();
            }}
            aria-label={copy.close}
            className="p-2 text-[var(--zp-ink)] hover:bg-[var(--zp-surface-muted)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {receipt ? (
            <div className="bg-white border border-[var(--zp-border)] p-6 space-y-5 text-center">
              <div className="w-12 h-12 mx-auto flex items-center justify-center bg-[var(--zp-accent-soft)] text-[var(--zp-primary)]">
                <Check className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs text-[var(--zp-ink-muted)] mb-1">Order ID</p>
                <p className="text-2xl font-semibold text-[var(--zp-primary)] tabular-nums">
                  #{receipt.orderNumber}
                </p>
                <p className="text-sm text-[var(--zp-ink-muted)] mt-2 leading-relaxed">
                  {copy.orderConfirmedSub}
                </p>
              </div>
              <div className="py-3 border-y border-[var(--zp-border)] flex justify-between text-sm">
                <span className="text-[var(--zp-ink-muted)]">{copy.subtotal}</span>
                <span className="font-semibold tabular-nums text-[var(--zp-ink)]">
                  {formatINR(receipt.totalAmount)}
                </span>
              </div>
              <a
                href={receipt.whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-5 bg-[var(--zp-primary)] text-[#FAF8F4] text-sm font-medium hover:bg-[var(--zp-primary-hover)] transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                <span>{copy.openWhatsApp}</span>
              </a>
              <button
                type="button"
                onClick={() => {
                  setReceipt(null);
                  onClose();
                }}
                className="w-full py-2.5 text-xs font-medium text-[var(--zp-ink-muted)] hover:text-[var(--zp-ink)] cursor-pointer"
              >
                {copy.close}
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-20">
              <p className="text-sm text-[var(--zp-ink-muted)] mb-4">{copy.cartEmpty}</p>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 text-sm font-medium border border-[var(--zp-border)] text-[var(--zp-primary)] hover:bg-white transition-colors cursor-pointer"
              >
                {copy.heroPrimaryCta}
              </button>
            </div>
          ) : (
            <form id="zp-checkout-form" onSubmit={handlePlaceOrder} className="space-y-6">
              {/* Items */}
              <div className="divide-y divide-[var(--zp-border)] border-b border-[var(--zp-border)]">
                {items.map((item) => (
                  <div key={`${item.productId}_${item.size}`} className="py-4 flex gap-3.5">
                    <div className="w-16 h-16 shrink-0 bg-[#EFECE5] overflow-hidden">
                      <ProductImage
                        src={item.imageUrl}
                        alt={item.nameEn}
                        fallbackTitle={item.nameEn}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-semibold text-[var(--zp-ink)] truncate">
                          {lang === 'ml' ? item.nameMl : item.nameEn}
                        </h3>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.productId, item.size)}
                          aria-label="Remove item"
                          className="text-[var(--zp-ink-muted)] hover:text-red-700 p-0.5 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-xs text-[var(--zp-ink-muted)] mt-0.5">
                        {item.size === '100ml' ? '100 ml' : '200 ml'} · {formatINR(item.unitPrice)}
                      </p>
                      <div className="flex items-center justify-between mt-2.5">
                        <div className="inline-flex items-center border border-[var(--zp-border)] bg-white">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.productId, item.size, -1)}
                            aria-label="Decrease quantity"
                            className="p-1.5 hover:bg-[var(--zp-surface-muted)] cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="px-3 text-xs font-medium tabular-nums">{item.qty}</span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.productId, item.size, 1)}
                            aria-label="Increase quantity"
                            className="p-1.5 hover:bg-[var(--zp-surface-muted)] cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                        <span className="text-sm font-semibold tabular-nums text-[var(--zp-ink)]">
                          {formatINR(item.unitPrice * item.qty)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Delivery Form */}
              <div className="space-y-3.5">
                <h3 className="text-sm font-semibold text-[var(--zp-ink)]">
                  {copy.checkoutDetails}
                </h3>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder={copy.fullName}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[var(--zp-border)] focus:outline-none focus:border-[var(--zp-primary)]"
                />
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder={copy.phone}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[var(--zp-border)] focus:outline-none focus:border-[var(--zp-primary)]"
                />
                <textarea
                  required
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder={copy.address}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[var(--zp-border)] focus:outline-none focus:border-[var(--zp-primary)] resize-none"
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value)}
                    placeholder={copy.pincode}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[var(--zp-border)] focus:outline-none focus:border-[var(--zp-primary)]"
                  />
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={copy.notes}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[var(--zp-border)] focus:outline-none focus:border-[var(--zp-primary)]"
                  />
                </div>
              </div>

              {/* Payment Method (strictly driven by Admin switches) */}
              <div className="space-y-2.5">
                <h3 className="text-sm font-semibold text-[var(--zp-ink)]">
                  {copy.paymentMethod}
                </h3>
                {availableMethods.map((method) => {
                  const title =
                    method === 'whatsapp'
                      ? copy.payWhatsApp
                      : method === 'upi'
                        ? copy.payUPI
                        : copy.payCOD;
                  const desc =
                    method === 'whatsapp'
                      ? copy.payWhatsAppDesc
                      : method === 'upi'
                        ? copy.payUPIDesc
                        : copy.payCODDesc;
                  return (
                    <label
                      key={method}
                      className={`block p-3.5 bg-white border cursor-pointer transition-colors ${
                        effectiveMethod === method
                          ? 'border-[var(--zp-primary)]'
                          : 'border-[var(--zp-border)] hover:border-[var(--zp-primary)]/40'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <input
                          type="radio"
                          name="paymentMethod"
                          checked={effectiveMethod === method}
                          onChange={() => setSelectedMethod(method)}
                          className="mt-1 accent-[#143326]"
                        />
                        <div className="flex-1">
                          <div className="text-sm font-medium text-[var(--zp-ink)]">{title}</div>
                          <p className="text-xs text-[var(--zp-ink-muted)] mt-0.5 leading-relaxed">
                            {desc}
                          </p>
                        </div>
                      </div>

                      {method === 'upi' && effectiveMethod === 'upi' && (
                        <div className="mt-3 pt-3 border-t border-[var(--zp-border)] space-y-2 text-xs">
                          <div className="flex items-center justify-between gap-2 bg-[var(--zp-bg)] px-3 py-2 border border-[var(--zp-border)]">
                            <span className="font-mono text-[var(--zp-ink)] truncate">
                              {config.upiId}
                            </span>
                            <button
                              type="button"
                              onClick={handleCopyUpi}
                              className="inline-flex items-center gap-1 text-[var(--zp-primary)] font-medium whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              {copiedUpi ? (
                                <>
                                  <Check className="w-3.5 h-3.5" /> {copy.copied}
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" /> {copy.copyUpi}
                                </>
                              )}
                            </button>
                          </div>
                          <p className="text-[var(--zp-ink-muted)]">
                            GPay / PhonePe: <span className="tabular-nums font-medium">{config.gpayNumber}</span>
                          </p>
                        </div>
                      )}
                    </label>
                  );
                })}
              </div>

              {errorMsg && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 px-3 py-2">
                  {errorMsg}
                </p>
              )}
            </form>
          )}
        </div>

        {!receipt && items.length > 0 && (
          <div className="px-6 py-4 bg-white border-t border-[var(--zp-border)] space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-[var(--zp-ink-muted)]">
                {copy.subtotal} ({totalUnits} {totalUnits === 1 ? 'item' : 'items'})
              </span>
              <span className="text-xl font-semibold text-[var(--zp-primary)] tabular-nums">
                {formatINR(totalAmount)}
              </span>
            </div>
            <button
              type="submit"
              form="zp-checkout-form"
              disabled={submitting}
              className="w-full py-3.5 bg-[var(--zp-primary)] text-[#FAF8F4] text-sm font-medium hover:bg-[var(--zp-primary-hover)] disabled:opacity-60 transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <MessageCircle className="w-4 h-4" />
              <span>{submitting ? 'Saving Order...' : copy.placeOrder}</span>
            </button>
          </div>
        )}
      </aside>
    </div>
  );
};
