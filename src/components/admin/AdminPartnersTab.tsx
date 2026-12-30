import React, { useState } from 'react';
import { Check, ExternalLink, Plus, Send, Wallet } from 'lucide-react';
import { doc, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore';
import {
  BottleSize,
  PartnerRecord,
  PartnerType,
  PaymentMode,
  ProductItem,
  RestockRequestRecord,
} from '../../types';
import { formatINR } from '../../data/catalog';
import { buildSafeDocId, db, handleFirestoreError, hashPin, OperationType } from '../../lib/firebase';

interface Props {
  partners: PartnerRecord[];
  products: ProductItem[];
  restockRequests: RestockRequestRecord[];
  activeAdmin: { slot: 1 | 2 | 3; name: string };
  onLogAudit: (action: string, entity: string, details: string) => Promise<void>;
  onOpenPartnerPreview: (partner: PartnerRecord) => void;
  onReloadAll: () => Promise<void>;
}

export const AdminPartnersTab: React.FC<Props> = ({
  partners,
  products,
  restockRequests,
  activeAdmin,
  onLogAudit,
  onOpenPartnerPreview,
  onReloadAll,
}) => {
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Create partner form
  const [showCreate, setShowCreate] = useState(false);
  const [pName, setPName] = useState('');
  const [pCode, setPCode] = useState('');
  const [pPhone, setPPhone] = useState('');
  const [pType, setPType] = useState<PartnerType>('shop');
  const [pLocation, setPLocation] = useState('');
  const [pEmail, setPEmail] = useState('');
  const [pPin, setPPin] = useState('1234');

  // Stock dispatch form
  const [dispatchPartnerId, setDispatchPartnerId] = useState('');
  const [dispatchProdId, setDispatchProdId] = useState('fly_remover');
  const [dispatchSize, setDispatchSize] = useState<BottleSize>('100ml');
  const [dispatchQty, setDispatchQty] = useState(10);
  const [dispatchMode, setDispatchMode] = useState<PaymentMode>('sale_or_return');
  const [dispatchNote, setDispatchNote] = useState('');

  // Collect payment form
  const [payPartnerId, setPayPartnerId] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<'cash' | 'upi' | 'bank'>('upi');
  const [payNote, setPayNote] = useState('');

  const nonComboProducts = products.filter((p) => !p.isCombo);

  const handleCreatePartner = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    setErr('');
    const code = (pCode.trim() || `ZP-${Date.now().toString().slice(-4)}`).replace(
      /[^a-zA-Z0-9_-]/g,
      '',
    );
    const id = code.toLowerCase();
    const priceTier = pType === 'dealer' ? 'dealer' : 'shop';
    try {
      const pinHash = await hashPin(pPin.trim() || '1234');
      const batch = writeBatch(db);
      batch.set(doc(db, 'partners', id), {
        code,
        name: pName.trim().slice(0, 100),
        phone: pPhone.trim().slice(0, 20),
        type: pType,
        priceTier,
        location: pLocation.trim().slice(0, 140),
        linkedEmail: pEmail.trim().toLowerCase().slice(0, 120),
        pinHash,
        active: true,
        stock100: {},
        stock200: {},
        saleOrReturnStock100: {},
        saleOrReturnStock200: {},
        totalTakenValue: 0,
        totalPaid: 0,
        pendingDue: 0,
        totalSoldUnits: 0,
        totalProfitEarned: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      await onLogAudit('CREATE_PARTNER', `partners/${id}`, `Added ${pType} partner: ${pName.trim()} (${code})`);
      setMsg(`Partner ${pName.trim()} (${code}) created.`);
      setPName('');
      setPCode('');
      setPPhone('');
      setPLocation('');
      setPEmail('');
      setShowCreate(false);
      await onReloadAll();
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.CREATE, `partners/${id}`);
      } catch {
        setErr('Failed to create partner.');
      }
    }
  };

  const handleDispatchStock = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    setErr('');
    const partner = partners.find((p) => p.id === dispatchPartnerId);
    const product = products.find((p) => p.id === dispatchProdId);
    if (!partner || !product || dispatchQty < 1) {
      setErr('Select a valid partner, product, and quantity.');
      return;
    }

    const godownCurrent = dispatchSize === '100ml' ? product.godownStock100 : product.godownStock200;
    if (dispatchQty > godownCurrent) {
      setErr(`Only ${godownCurrent} units in godown for ${product.nameEn} (${dispatchSize}).`);
      return;
    }

    const unitRate =
      dispatchSize === '100ml'
        ? partner.priceTier === 'dealer'
          ? product.dealerRate100
          : product.shopRate100
        : partner.priceTier === 'dealer'
          ? product.dealerRate200
          : product.shopRate200;

    const totalValue = Number((unitRate * dispatchQty).toFixed(2));
    const amountPaidNow = dispatchMode === 'cash' ? totalValue : 0;
    const pendingAdded = dispatchMode === 'credit' ? totalValue : 0; // Sale-or-Return starts with ₹0 pending due!

    const nextStock100 = { ...(partner.stock100 || {}) };
    const nextStock200 = { ...(partner.stock200 || {}) };
    const nextSor100 = { ...(partner.saleOrReturnStock100 || {}) };
    const nextSor200 = { ...(partner.saleOrReturnStock200 || {}) };

    if (dispatchMode === 'sale_or_return') {
      if (dispatchSize === '100ml') {
        nextSor100[product.id] = Number(nextSor100[product.id] || 0) + dispatchQty;
      } else {
        nextSor200[product.id] = Number(nextSor200[product.id] || 0) + dispatchQty;
      }
    } else {
      if (dispatchSize === '100ml') {
        nextStock100[product.id] = Number(nextStock100[product.id] || 0) + dispatchQty;
      } else {
        nextStock200[product.id] = Number(nextStock200[product.id] || 0) + dispatchQty;
      }
    }

    const dispatchId = buildSafeDocId('dsp');
    try {
      const batch = writeBatch(db);
      // 1. Update godown stock
      batch.update(doc(db, 'products', product.id), {
        ...(dispatchSize === '100ml'
          ? { godownStock100: Math.max(0, godownCurrent - dispatchQty) }
          : { godownStock200: Math.max(0, godownCurrent - dispatchQty) }),
        updatedAt: serverTimestamp(),
      });
      // 2. Update partner stock & financial ledger
      batch.update(doc(db, 'partners', partner.id), {
        stock100: nextStock100,
        stock200: nextStock200,
        saleOrReturnStock100: nextSor100,
        saleOrReturnStock200: nextSor200,
        totalTakenValue: Number((Number(partner.totalTakenValue || 0) + totalValue).toFixed(2)),
        totalPaid: Number((Number(partner.totalPaid || 0) + amountPaidNow).toFixed(2)),
        pendingDue: Number((Number(partner.pendingDue || 0) + pendingAdded).toFixed(2)),
        updatedAt: serverTimestamp(),
      });
      // 3. Create dispatch log
      batch.set(doc(db, 'partner_dispatches', dispatchId), {
        partnerId: partner.id,
        partnerName: partner.name.slice(0, 100),
        items: [
          {
            productId: product.id,
            productName: product.nameEn,
            size: dispatchSize,
            qty: dispatchQty,
            unitRate,
          },
        ],
        paymentMode: dispatchMode,
        totalValue,
        amountPaidNow,
        pendingAdded,
        adminSlot: activeAdmin.slot,
        adminName: activeAdmin.name,
        notes: dispatchNote.trim().slice(0, 300),
        createdAt: serverTimestamp(),
      });
      await batch.commit();

      const modeLabel =
        dispatchMode === 'cash'
          ? 'Cash / Paid Immediately'
          : dispatchMode === 'credit'
            ? 'Credit (added to due)'
            : 'Sale-or-Return (₹0 initial due)';
      await onLogAudit(
        'DISPATCH_STOCK',
        `partner_dispatches/${dispatchId}`,
        `Dispatched ${dispatchQty} × ${product.nameEn} (${dispatchSize}) to ${partner.name} · ${modeLabel} · ${formatINR(totalValue)}`,
      );
      setMsg(
        `Dispatched ${dispatchQty} × ${product.nameEn} (${dispatchSize}) to ${partner.name} (${modeLabel}).`,
      );
      setDispatchNote('');
      await onReloadAll();
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.WRITE, `partner_dispatches/${dispatchId}`);
      } catch {
        setErr('Stock dispatch failed.');
      }
    }
  };

  const handleCollectPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    setErr('');
    const partner = partners.find((p) => p.id === payPartnerId);
    const amount = Number(payAmount);
    if (!partner || !amount || amount <= 0) {
      setErr('Select a partner and enter a valid amount.');
      return;
    }
    const paymentId = buildSafeDocId('pay');
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'partners', partner.id), {
        totalPaid: Number((Number(partner.totalPaid || 0) + amount).toFixed(2)),
        pendingDue: Number(Math.max(0, Number(partner.pendingDue || 0) - amount).toFixed(2)),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'partner_payments', paymentId), {
        partnerId: partner.id,
        partnerName: partner.name.slice(0, 100),
        linkedEmail: partner.linkedEmail || '',
        amount,
        method: payMethod,
        adminSlot: activeAdmin.slot,
        adminName: activeAdmin.name,
        notes: payNote.trim().slice(0, 240),
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      await onLogAudit(
        'COLLECT_PAYMENT',
        `partner_payments/${paymentId}`,
        `Collected ${formatINR(amount)} (${payMethod}) from ${partner.name}`,
      );
      setMsg(`Recorded ${formatINR(amount)} payment from ${partner.name}.`);
      setPayAmount('');
      setPayNote('');
      await onReloadAll();
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.WRITE, `partner_payments/${paymentId}`);
      } catch {
        setErr('Could not record payment.');
      }
    }
  };

  const handleRestockStatus = async (reqId: string, status: 'fulfilled' | 'dismissed') => {
    try {
      await updateDoc(doc(db, 'restock_requests', reqId), {
        status,
        updatedAt: serverTimestamp(),
      });
      await onLogAudit('RESTOCK_STATUS', `restock_requests/${reqId}`, `Marked request ${status}`);
      await onReloadAll();
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.UPDATE, `restock_requests/${reqId}`);
      } catch {
        setErr('Could not update restock request.');
      }
    }
  };

  const totalPartnerBottles = (p: PartnerRecord) => {
    const sumObj = (obj?: Record<string, number>) =>
      Object.values(obj || {}).reduce((acc, v) => acc + Number(v || 0), 0);
    return (
      sumObj(p.stock100) +
      sumObj(p.stock200) +
      sumObj(p.saleOrReturnStock100) +
      sumObj(p.saleOrReturnStock200)
    );
  };

  return (
    <div className="space-y-8">
      {msg && (
        <div className="bg-white border border-[var(--zp-primary)]/30 px-4 py-3 text-sm text-[var(--zp-primary)] flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{msg}</span>
        </div>
      )}
      {err && (
        <div className="bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">{err}</div>
      )}

      {/* Restock Requests Queue */}
      {restockRequests.filter((r) => r.status === 'pending').length > 0 && (
        <div className="bg-white border border-[var(--zp-border)] p-5 space-y-3">
          <h3 className="font-display text-2xl text-[var(--zp-primary)]">
            Pending Restock Requests
          </h3>
          <div className="divide-y divide-[var(--zp-border)]">
            {restockRequests
              .filter((r) => r.status === 'pending')
              .map((req) => (
                <div key={req.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold">{req.partnerName}</div>
                    <div className="text-xs text-[var(--zp-ink-muted)]">
                      {req.phone} · {req.message}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleRestockStatus(req.id, 'fulfilled')}
                      className="px-3 py-1.5 text-xs bg-[var(--zp-primary)] text-white cursor-pointer"
                    >
                      Mark Fulfilled
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRestockStatus(req.id, 'dismissed')}
                      className="px-3 py-1.5 text-xs border border-[var(--zp-border)] cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Stock Dispatch + Collect Payment Forms */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleDispatchStock}
          className="bg-white border border-[var(--zp-border)] p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Send className="w-4 h-4 text-[var(--zp-accent)]" />
            <h3 className="font-display text-2xl text-[var(--zp-primary)]">
              Dispatch Stock to Partner
            </h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              required
              value={dispatchPartnerId}
              onChange={(e) => setDispatchPartnerId(e.target.value)}
              className="px-3 py-2 text-sm bg-[var(--zp-bg)] border border-[var(--zp-border)]"
            >
              <option value="">Select Partner</option>
              {partners.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.type === 'dealer' ? 'Dealer' : p.type === 'home_reseller' ? 'Reseller' : 'Shop'})
                </option>
              ))}
            </select>
            <select
              value={dispatchProdId}
              onChange={(e) => setDispatchProdId(e.target.value)}
              className="px-3 py-2 text-sm bg-[var(--zp-bg)] border border-[var(--zp-border)]"
            >
              {nonComboProducts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nameEn}
                </option>
              ))}
            </select>
            <select
              value={dispatchSize}
              onChange={(e) => setDispatchSize(e.target.value as BottleSize)}
              className="px-3 py-2 text-sm bg-[var(--zp-bg)] border border-[var(--zp-border)]"
            >
              <option value="100ml">100 ml</option>
              <option value="200ml">200 ml</option>
            </select>
            <input
              type="number"
              min={1}
              max={1000}
              value={dispatchQty}
              onChange={(e) => setDispatchQty(Number(e.target.value))}
              placeholder="Quantity"
              className="px-3 py-2 text-sm bg-[var(--zp-bg)] border border-[var(--zp-border)] tabular-nums"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-[var(--zp-ink-muted)]">
              Dispatch Payment Mode
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  { id: 'cash', label: 'Cash / Paid' },
                  { id: 'credit', label: 'Credit (കടം)' },
                  { id: 'sale_or_return', label: 'Sale-or-Return' },
                ] as const
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setDispatchMode(mode.id)}
                  className={`py-2 px-2 text-xs font-medium border cursor-pointer transition-colors ${
                    dispatchMode === mode.id
                      ? 'bg-[var(--zp-primary)] text-[#FAF8F4] border-[var(--zp-primary)]'
                      : 'bg-white border-[var(--zp-border)] text-[var(--zp-ink)]'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-[var(--zp-ink-muted)]">
              {dispatchMode === 'cash'
                ? 'Marked Paid immediately.'
                : dispatchMode === 'credit'
                  ? 'Full value added immediately to partner Pending Due.'
                  : '₹0 initial due. Rate added automatically each time partner taps -1 Sold.'}
            </p>
          </div>

          <input
            type="text"
            value={dispatchNote}
            onChange={(e) => setDispatchNote(e.target.value)}
            placeholder="Optional note"
            className="w-full px-3 py-2 text-sm bg-[var(--zp-bg)] border border-[var(--zp-border)]"
          />

          <button
            type="submit"
            className="w-full py-2.5 bg-[var(--zp-primary)] text-[#FAF8F4] text-sm font-medium hover:bg-[var(--zp-primary-hover)] cursor-pointer"
          >
            Confirm Dispatch
          </button>
        </form>

        <form
          onSubmit={handleCollectPayment}
          className="bg-white border border-[var(--zp-border)] p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Wallet className="w-4 h-4 text-[var(--zp-accent)]" />
            <h3 className="font-display text-2xl text-[var(--zp-primary)]">
              Collect Partner Payment
            </h3>
          </div>
          <select
            required
            value={payPartnerId}
            onChange={(e) => setPayPartnerId(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-[var(--zp-bg)] border border-[var(--zp-border)]"
          >
            <option value="">Select Partner</option>
            {partners.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} — Due {formatINR(p.pendingDue || 0)}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="number"
              required
              min={1}
              step="0.01"
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              placeholder="Amount (₹)"
              className="px-3 py-2 text-sm bg-[var(--zp-bg)] border border-[var(--zp-border)] tabular-nums"
            />
            <select
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value as 'cash' | 'upi' | 'bank')}
              className="px-3 py-2 text-sm bg-[var(--zp-bg)] border border-[var(--zp-border)]"
            >
              <option value="upi">GPay / UPI</option>
              <option value="cash">Cash</option>
              <option value="bank">Bank Transfer</option>
            </select>
          </div>
          <input
            type="text"
            value={payNote}
            onChange={(e) => setPayNote(e.target.value)}
            placeholder="Optional note / receipt ref"
            className="w-full px-3 py-2 text-sm bg-[var(--zp-bg)] border border-[var(--zp-border)]"
          />
          <button
            type="submit"
            className="w-full py-2.5 border border-[var(--zp-primary)] text-[var(--zp-primary)] text-sm font-medium hover:bg-[var(--zp-primary)] hover:text-[#FAF8F4] transition-colors cursor-pointer"
          >
            Record Payment
          </button>
        </form>
      </div>

      {/* Partner Directory */}
      <div className="bg-white border border-[var(--zp-border)] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-2xl text-[var(--zp-primary)]">
            Partners ({partners.length})
          </h3>
          <button
            type="button"
            onClick={() => setShowCreate((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--zp-primary)] text-[#FAF8F4] text-xs font-medium cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{showCreate ? 'Cancel' : 'Add Partner'}</span>
          </button>
        </div>

        {showCreate && (
          <form
            onSubmit={handleCreatePartner}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 p-4 bg-[var(--zp-bg)] border border-[var(--zp-border)]"
          >
            <input
              required
              value={pName}
              onChange={(e) => setPName(e.target.value)}
              placeholder="Partner / Shop Name"
              className="px-3 py-2 text-sm bg-white border border-[var(--zp-border)]"
            />
            <input
              value={pCode}
              onChange={(e) => setPCode(e.target.value)}
              placeholder="Code (e.g. ZP-S01)"
              className="px-3 py-2 text-sm bg-white border border-[var(--zp-border)]"
            />
            <input
              required
              value={pPhone}
              onChange={(e) => setPPhone(e.target.value)}
              placeholder="Phone Number"
              className="px-3 py-2 text-sm bg-white border border-[var(--zp-border)]"
            />
            <select
              value={pType}
              onChange={(e) => setPType(e.target.value as PartnerType)}
              className="px-3 py-2 text-sm bg-white border border-[var(--zp-border)]"
            >
              <option value="dealer">Dealer / Bulk Distributor (Dealer Rate)</option>
              <option value="shop">Shopkeeper / Retailer (Shop Rate)</option>
              <option value="home_reseller">Home Reseller / Homemaker (Shop Rate)</option>
            </select>
            <input
              value={pLocation}
              onChange={(e) => setPLocation(e.target.value)}
              placeholder="Town / District"
              className="px-3 py-2 text-sm bg-white border border-[var(--zp-border)]"
            />
            <input
              type="email"
              value={pEmail}
              onChange={(e) => setPEmail(e.target.value)}
              placeholder="Linked Google Email (optional)"
              className="px-3 py-2 text-sm bg-white border border-[var(--zp-border)]"
            />
            <input
              type="text"
              value={pPin}
              onChange={(e) => setPPin(e.target.value)}
              placeholder="4-Digit PIN (default 1234)"
              className="px-3 py-2 text-sm bg-white border border-[var(--zp-border)]"
            />
            <button
              type="submit"
              className="sm:col-span-2 lg:col-span-2 py-2 bg-[var(--zp-primary)] text-[#FAF8F4] text-sm font-medium cursor-pointer"
            >
              Save Partner Account
            </button>
          </form>
        )}

        {partners.length === 0 ? (
          <p className="text-sm text-[var(--zp-ink-muted)] py-6 text-center">
            No distribution partners added yet. Click “Add Partner” to register your first Dealer, Shopkeeper, or Home Reseller.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="border-b border-[var(--zp-border)] text-xs text-[var(--zp-ink-muted)]">
                <tr>
                  <th className="py-2 pr-4">Partner</th>
                  <th className="py-2 pr-4">Type</th>
                  <th className="py-2 pr-4 text-right">Stock</th>
                  <th className="py-2 pr-4 text-right">Sold</th>
                  <th className="py-2 pr-4 text-right">Paid</th>
                  <th className="py-2 pr-4 text-right">Pending Due</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--zp-border)]">
                {partners.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 pr-4">
                      <div className="font-medium">{p.name}</div>
                      <div className="text-xs text-[var(--zp-ink-muted)]">
                        {p.code} · {p.location || p.phone}
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-xs text-[var(--zp-ink-muted)]">
                      {p.type === 'dealer'
                        ? 'Dealer'
                        : p.type === 'home_reseller'
                          ? 'Home Reseller'
                          : 'Shopkeeper'}
                    </td>
                    <td className="py-3 pr-4 text-right tabular-nums">{totalPartnerBottles(p)}</td>
                    <td className="py-3 pr-4 text-right tabular-nums">{p.totalSoldUnits || 0}</td>
                    <td className="py-3 pr-4 text-right tabular-nums">
                      {formatINR(p.totalPaid || 0)}
                    </td>
                    <td className="py-3 pr-4 text-right tabular-nums font-semibold text-[var(--zp-primary)]">
                      {formatINR(p.pendingDue || 0)}
                    </td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenPartnerPreview(p)}
                        className="inline-flex items-center gap-1 text-xs text-[var(--zp-primary)] hover:underline whitespace-nowrap cursor-pointer"
                      >
                        <span>Open View</span>
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
