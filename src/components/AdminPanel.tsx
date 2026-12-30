import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ImagePlus,
  LogOut,
  Plus,
  RefreshCw,
  Shield,
  Star,
  Trash2,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import {
  AdminAccount,
  AdminSecrets,
  AuditLogRecord,
  ExpenseRecord,
  OrderRecord,
  OrderStatus,
  PartnerRecord,
  PartnerSaleRecord,
  ProductItem,
  RestockRequestRecord,
  ReviewRecord,
  StoreConfig,
} from '../types';
import {
  DEFAULT_ADMIN_SECRETS,
  formatINR,
  GENERATED_IMAGES,
} from '../data/catalog';
import {
  buildSafeDocId,
  compressImageToDataUrl,
  db,
  handleFirestoreError,
  hashPin,
  OperationType,
} from '../lib/firebase';
import { ProductImage } from './ProductImage';
import { AdminPartnersTab } from './admin/AdminPartnersTab';
import { AdminSettingsTab } from './admin/AdminSettingsTab';

type AdminTab =
  | 'overview'
  | 'orders'
  | 'products'
  | 'partners'
  | 'reviews'
  | 'finance'
  | 'settings';

interface Props {
  user: User | null;
  authReady: boolean;
  config: StoreConfig;
  products: ProductItem[];
  mediaMap: Record<string, string>;
  onRefreshPublic: () => Promise<void>;
  onOpenPartnerPreview: (partner: PartnerRecord) => void;
  onBackToStore: () => void;
}

export const AdminPanel: React.FC<Props> = ({
  user,
  authReady,
  config,
  products,
  mediaMap,
  onRefreshPublic,
  onOpenPartnerPreview,
  onBackToStore,
}) => {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [unlocked, setUnlocked] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('zp_admin_unlocked_v1') === '1';
    } catch {
      return false;
    }
  });
  const [passcodeInput, setPasscodeInput] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginErr, setLoginErr] = useState('');
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Admin-only synced state
  const [admins, setAdmins] = useState<AdminAccount[]>([]);
  const [secrets, setSecrets] = useState<AdminSecrets>(DEFAULT_ADMIN_SECRETS);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [partners, setPartners] = useState<PartnerRecord[]>([]);
  const [partnerSales, setPartnerSales] = useState<PartnerSaleRecord[]>([]);
  const [restockRequests, setRestockRequests] = useState<RestockRequestRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);

  // Active admin identity for audit attribution
  const [activeAdminSlot, setActiveAdminSlot] = useState<1 | 2 | 3>(1);
  const [showPinSwitch, setShowPinSwitch] = useState(false);
  const [switchSlot, setSwitchSlot] = useState<1 | 2 | 3>(1);
  const [switchPin, setSwitchPin] = useState('');

  // Product editor + photo uploader state
  const [editingProdId, setEditingProdId] = useState<string | null>(null);
  const [prodDraft, setProdDraft] = useState<Partial<ProductItem> & { mfg100?: number; mfg200?: number }>({});
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [newProdNameEn, setNewProdNameEn] = useState('');
  const [newProdNameMl, setNewProdNameMl] = useState('');
  const [newProdMrp100, setNewProdMrp100] = useState('120');
  const [newProdMrp200, setNewProdMrp200] = useState('180');
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);

  // Expense form
  const [expTitle, setExpTitle] = useState('');
  const [expCat, setExpCat] = useState<ExpenseRecord['category']>('packaging');
  const [expAmt, setExpAmt] = useState('');
  const [expDate, setExpDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expNote, setExpNote] = useState('');

  const activeAdmin = useMemo(() => {
    const found = admins.find((a) => a.slot === activeAdminSlot);
    return {
      slot: activeAdminSlot,
      name: found?.name || (activeAdminSlot === 1 ? 'Owner (Admin 1)' : `Admin ${activeAdminSlot}`),
    };
  }, [admins, activeAdminSlot]);

  const sortByTimeDesc = <T extends { createdAt?: unknown }>(arr: T[]) =>
    [...arr].sort((a, b) => {
      const as = (a.createdAt as { seconds?: number })?.seconds || 0;
      const bs = (b.createdAt as { seconds?: number })?.seconds || 0;
      return bs - as;
    });

  const loadAllAdminData = useCallback(async () => {
    if (!unlocked) return;
    setLoading(true);
    setErr('');
    try {
      const [
        adminsSnap,
        secretsSnap,
        ordersSnap,
        reviewsSnap,
        partnersSnap,
        salesSnap,
        restocksSnap,
        expensesSnap,
        logsSnap,
      ] = await Promise.all([
        getDocs(query(collection(db, 'admins'), limit(5))),
        getDoc(doc(db, 'admin_secrets', 'product_costs')),
        getDocs(query(collection(db, 'orders'), limit(100))),
        getDocs(query(collection(db, 'reviews'), limit(100))),
        getDocs(query(collection(db, 'partners'), limit(100))),
        getDocs(query(collection(db, 'partner_sales'), limit(200))),
        getDocs(query(collection(db, 'restock_requests'), limit(100))),
        getDocs(query(collection(db, 'expenses'), limit(100))),
        getDocs(query(collection(db, 'audit_logs'), limit(100))),
      ]);

      const loadedAdmins = adminsSnap.docs
        .map((d) => ({ id: d.id as 'admin_1' | 'admin_2' | 'admin_3', ...(d.data() as Omit<AdminAccount, 'id'>) }))
        .sort((a, b) => a.slot - b.slot);
      setAdmins(loadedAdmins);

      // Auto-select matching admin slot by email if a Google session exists
      if (user?.email) {
        const emailMatch = loadedAdmins.find(
          (a) => a.email && a.email.toLowerCase() === user.email?.toLowerCase(),
        );
        if (emailMatch) setActiveAdminSlot(emailMatch.slot);
      }

      if (secretsSnap.exists()) {
        setSecrets(secretsSnap.data() as AdminSecrets);
      }

      setOrders(
        sortByTimeDesc(
          ordersSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<OrderRecord, 'id'>) })),
        ),
      );
      setReviews(
        sortByTimeDesc(
          reviewsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReviewRecord, 'id'>) })),
        ),
      );
      setPartners(
        partnersSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PartnerRecord, 'id'>) })),
      );
      setPartnerSales(
        sortByTimeDesc(
          salesSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PartnerSaleRecord, 'id'>) })),
        ),
      );
      setRestockRequests(
        sortByTimeDesc(
          restocksSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<RestockRequestRecord, 'id'>),
          })),
        ),
      );
      setExpenses(
        sortByTimeDesc(
          expensesSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ExpenseRecord, 'id'>) })),
        ),
      );
      setAuditLogs(
        sortByTimeDesc(
          logsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLogRecord, 'id'>) })),
        ),
      );
    } catch (error) {
      const m = error instanceof Error ? error.message.toLowerCase() : '';
      if (m.includes('permission') || m.includes('insufficient')) {
        setErr('Firestore permission denied. Please verify deployed security rules.');
      } else {
        setErr('Could not load admin dashboard data. Check your network connection.');
      }
    } finally {
      setLoading(false);
    }
  }, [unlocked, user?.email]);

  useEffect(() => {
    if (unlocked) {
      loadAllAdminData();
    }
  }, [unlocked, loadAllAdminData]);

  const handleLogAudit = async (action: string, entity: string, details: string) => {
    const logId = buildSafeDocId('log');
    try {
      await setDoc(doc(db, 'audit_logs', logId), {
        adminSlot: activeAdmin.slot,
        adminName: activeAdmin.name.slice(0, 80),
        action: action.slice(0, 80),
        entity: entity.slice(0, 80),
        details: details.slice(0, 300),
        createdAt: serverTimestamp(),
      });
    } catch {
      // Non-blocking audit log fallback
    }
  };

  const handlePasscodeLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginErr('');
    const entered = passcodeInput.trim();
    if (!entered) {
      setLoginErr('Please enter your admin passcode.');
      return;
    }
    setLoginBusy(true);
    try {
      const [enteredHash, expectedHash] = await Promise.all([
        hashPin(entered),
        hashPin('456'),
      ]);
      if (enteredHash !== expectedHash) {
        setLoginErr('Incorrect passcode. Please try again.');
        return;
      }
      try {
        sessionStorage.setItem('zp_admin_unlocked_v1', '1');
      } catch {
        // Ignore storage errors
      }
      setPasscodeInput('');
      setUnlocked(true);
    } finally {
      setLoginBusy(false);
    }
  };

  const handleLockPanel = () => {
    try {
      sessionStorage.removeItem('zp_admin_unlocked_v1');
    } catch {
      // Ignore storage errors
    }
    setUnlocked(false);
    setPasscodeInput('');
    setLoginErr('');
    setShowPinSwitch(false);
  };

  const handleSwitchActiveAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    const target = admins.find((a) => a.slot === switchSlot);
    if (!target) {
      setActiveAdminSlot(switchSlot);
      setShowPinSwitch(false);
      return;
    }
    const hashed = await hashPin(switchPin);
    if (target.pinHash !== hashed) {
      setErr(`Incorrect PIN for Admin ${switchSlot}.`);
      return;
    }
    setActiveAdminSlot(switchSlot);
    setSwitchPin('');
    setShowPinSwitch(false);
    setMsg(`Switched active admin to ${target.name} (Admin ${switchSlot}).`);
  };

  // Computed Business Analytics
  const analytics = useMemo(() => {
    const godownUnits = products.reduce(
      (sum, p) => sum + Number(p.godownStock100 || 0) + Number(p.godownStock200 || 0),
      0,
    );
    const marketUnits = partners.reduce((sum, p) => {
      const addObj = (o?: Record<string, number>) =>
        Object.values(o || {}).reduce((a, b) => a + Number(b || 0), 0);
      return (
        sum +
        addObj(p.stock100) +
        addObj(p.stock200) +
        addObj(p.saleOrReturnStock100) +
        addObj(p.saleOrReturnStock200)
      );
    }, 0);
    const pendingDues = partners.reduce((sum, p) => sum + Number(p.pendingDue || 0), 0);
    const totalExpenses = expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);

    const getCost = (productId: string, size: '100ml' | '200ml') => {
      const entry = secrets.costs?.[productId];
      if (!entry) return 0;
      return size === '100ml' ? Number(entry.mfgCost100 || 0) : Number(entry.mfgCost200 || 0);
    };

    const validOrders = orders.filter((o) => o.status !== 'cancelled');
    const directRevenue = validOrders.reduce((sum, o) => sum + Number(o.totalAmount || 0), 0);
    let directUnits = 0;
    let directCost = 0;
    validOrders.forEach((o) => {
      (o.items || []).forEach((it) => {
        const q = Number(it.qty || 0);
        directUnits += q;
        directCost += getCost(it.productId, it.size) * q;
      });
    });

    let dealerRevenue = 0;
    let dealerCost = 0;
    let shopRevenue = 0;
    let shopCost = 0;
    let resellerRevenue = 0;
    let resellerCost = 0;
    let partnerUnitsSold = 0;

    partnerSales.forEach((s) => {
      const q = Number(s.qty || 1);
      const rev = Number(s.unitRate || 0) * q;
      const cst = getCost(s.productId, s.size) * q;
      partnerUnitsSold += q;
      if (s.partnerType === 'dealer') {
        dealerRevenue += rev;
        dealerCost += cst;
      } else if (s.partnerType === 'home_reseller') {
        resellerRevenue += rev;
        resellerCost += cst;
      } else {
        shopRevenue += rev;
        shopCost += cst;
      }
    });

    const totalRevenue = directRevenue + dealerRevenue + shopRevenue + resellerRevenue;
    const totalCogs = directCost + dealerCost + shopCost + resellerCost;
    const netProfit = totalRevenue - totalCogs - totalExpenses;
    const adBufferFund = (directUnits + partnerUnitsSold) * Number(secrets.adBufferPerBottle || 2.5);

    const chartData = [
      { channel: 'Direct Web', revenue: Math.round(directRevenue) },
      { channel: 'Dealers', revenue: Math.round(dealerRevenue) },
      { channel: 'Shops', revenue: Math.round(shopRevenue) },
      { channel: 'Resellers', revenue: Math.round(resellerRevenue) },
    ];

    return {
      godownUnits,
      marketUnits,
      pendingDues,
      totalExpenses,
      totalRevenue,
      netProfit,
      adBufferFund,
      totalUnitsSold: directUnits + partnerUnitsSold,
      chartData,
    };
  }, [products, partners, orders, partnerSales, expenses, secrets]);

  // Handlers
  const handleOrderStatus = async (orderId: string, status: OrderStatus) => {
    try {
      await updateDoc(doc(db, 'orders', orderId), {
        status,
        updatedAt: serverTimestamp(),
      });
      await handleLogAudit('ORDER_STATUS', `orders/${orderId}`, `Updated order status to ${status}`);
      setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status } : o)));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
    }
  };

  const handleReviewAction = async (
    review: ReviewRecord,
    updates: { approved?: boolean; featured?: boolean },
  ) => {
    try {
      await updateDoc(doc(db, 'reviews', review.id), updates);
      await handleLogAudit(
        'MODERATE_REVIEW',
        `reviews/${review.id}`,
        `Updated review by ${review.customerName}: ${JSON.stringify(updates)}`,
      );
      setReviews((prev) => prev.map((r) => (r.id === review.id ? { ...r, ...updates } : r)));
      await onRefreshPublic();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `reviews/${review.id}`);
    }
  };

  const handleDeleteReview = async (reviewId: string) => {
    try {
      await deleteDoc(doc(db, 'reviews', reviewId));
      await handleLogAudit('DELETE_REVIEW', `reviews/${reviewId}`, 'Deleted customer review');
      setReviews((prev) => prev.filter((r) => r.id !== reviewId));
      await onRefreshPublic();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `reviews/${reviewId}`);
    }
  };

  const handlePhotoUpload = async (slot: string, label: string, file?: File) => {
    if (!file) return;
    setUploadingSlot(slot);
    setMsg('');
    setErr('');
    try {
      const dataUrl = await compressImageToDataUrl(file, 640, 0.78);
      await setDoc(doc(db, 'media', slot), {
        slot,
        dataUrl,
        label: label.slice(0, 100),
        updatedByAdmin: activeAdmin.name.slice(0, 80),
        updatedAt: serverTimestamp(),
      });
      await handleLogAudit('UPLOAD_PHOTO', `media/${slot}`, `Uploaded new photo for ${label}`);
      setMsg(`Photo updated live for ${label}.`);
      await onRefreshPublic();
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.WRITE, `media/${slot}`);
      } catch {
        setErr('Could not upload photo. Try a smaller image.');
      }
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleSaveProductEdit = async (product: ProductItem) => {
    setMsg('');
    setErr('');
    try {
      const updated = {
        ...product,
        mrp100: Number(prodDraft.mrp100 ?? product.mrp100),
        mrp200: Number(prodDraft.mrp200 ?? product.mrp200),
        shopRate100: Number(prodDraft.shopRate100 ?? product.shopRate100),
        shopRate200: Number(prodDraft.shopRate200 ?? product.shopRate200),
        dealerRate100: Number(prodDraft.dealerRate100 ?? product.dealerRate100),
        dealerRate200: Number(prodDraft.dealerRate200 ?? product.dealerRate200),
        godownStock100: Number(prodDraft.godownStock100 ?? product.godownStock100),
        godownStock200: Number(prodDraft.godownStock200 ?? product.godownStock200),
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'products', product.id), updated);

      // Update confidential mfg cost strictly in admin_secrets/product_costs
      const nextCosts = {
        ...(secrets.costs || {}),
        [product.id]: {
          mfgCost100: Number(prodDraft.mfg100 ?? secrets.costs?.[product.id]?.mfgCost100 ?? 0),
          mfgCost200: Number(prodDraft.mfg200 ?? secrets.costs?.[product.id]?.mfgCost200 ?? 0),
        },
      };
      await setDoc(doc(db, 'admin_secrets', 'product_costs'), {
        adBufferPerBottle: secrets.adBufferPerBottle || 2.5,
        costs: nextCosts,
        updatedAt: serverTimestamp(),
      });
      setSecrets((prev) => ({ ...prev, costs: nextCosts }));

      await handleLogAudit(
        'UPDATE_PRODUCT',
        `products/${product.id}`,
        `Updated prices/stock for ${product.nameEn}`,
      );
      setEditingProdId(null);
      setMsg(`Saved changes for ${product.nameEn}.`);
      await onRefreshPublic();
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.WRITE, `products/${product.id}`);
      } catch {
        setErr('Failed to update product.');
      }
    }
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProdNameEn.trim()) return;
    const id = newProdNameEn
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 48);
    try {
      await setDoc(doc(db, 'products', id), {
        id,
        nameEn: newProdNameEn.trim(),
        nameMl: newProdNameMl.trim() || newProdNameEn.trim(),
        taglineEn: 'Organic botanical formulation from Zero Pest Kerala.',
        taglineMl: 'സീറോ പെസ്റ്റ് കേരളയുടെ പ്രകൃതിദത്ത ഉൽപ്പന്നം.',
        ingredients: 'Botanical herbal extracts, Water.',
        usageEn: 'Shake well and spray directly on target areas. Avoid wet surfaces.',
        usageMl: 'നന്നായി കുലുക്കി ആവശ്യമായ ഭാഗങ്ങളിൽ സ്പ്രേ ചെയ്യുക.',
        imageUrl: GENERATED_IMAGES.combo,
        dealerRate100: Math.round(Number(newProdMrp100) * 0.66 * 100) / 100,
        shopRate100: Math.round(Number(newProdMrp100) * 0.75 * 100) / 100,
        mrp100: Number(newProdMrp100),
        dealerRate200: Math.round(Number(newProdMrp200) * 0.63 * 100) / 100,
        shopRate200: Math.round(Number(newProdMrp200) * 0.72 * 100) / 100,
        mrp200: Number(newProdMrp200),
        godownStock100: 50,
        godownStock200: 50,
        isCombo: false,
        active: true,
        sortOrder: products.length + 1,
        updatedAt: serverTimestamp(),
      });
      await handleLogAudit('ADD_PRODUCT', `products/${id}`, `Added new product: ${newProdNameEn.trim()}`);
      setNewProdNameEn('');
      setNewProdNameMl('');
      setShowAddProduct(false);
      setMsg(`Added ${newProdNameEn.trim()} to catalog.`);
      await onRefreshPublic();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `products/${id}`);
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(expAmt);
    if (!expTitle.trim() || !amount || amount <= 0) return;
    const expId = buildSafeDocId('exp');
    try {
      await setDoc(doc(db, 'expenses', expId), {
        title: expTitle.trim().slice(0, 120),
        category: expCat,
        amount,
        date: expDate,
        notes: expNote.trim().slice(0, 240),
        adminSlot: activeAdmin.slot,
        adminName: activeAdmin.name,
        createdAt: serverTimestamp(),
      });
      await handleLogAudit('ADD_EXPENSE', `expenses/${expId}`, `${expTitle.trim()} · ${formatINR(amount)}`);
      setExpTitle('');
      setExpAmt('');
      setExpNote('');
      await loadAllAdminData();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `expenses/${expId}`);
    }
  };

  const formatTimestamp = (ts: unknown) => {
    const secs = (ts as { seconds?: number })?.seconds;
    if (!secs) return 'Just now';
    return new Date(secs * 1000).toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  };

  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#1C241E]">
      {/* Admin Top Header */}
      <header className="sticky top-0 z-30 bg-white border-b border-[var(--zp-border)]">
        <div className="max-w-7xl mx-auto px-5 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <button
              type="button"
              onClick={onBackToStore}
              className="inline-flex items-center gap-1.5 text-sm text-[var(--zp-ink-muted)] hover:text-[var(--zp-primary)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Storefront</span>
            </button>
            <span className="text-[var(--zp-border)]">|</span>
            <h1 className="font-display text-xl md:text-2xl text-[var(--zp-primary)] truncate">
              Admin Control
            </h1>
          </div>

          {unlocked && (
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setSwitchSlot(activeAdminSlot);
                  setShowPinSwitch((p) => !p);
                }}
                className="px-3 py-1.5 text-xs border border-[var(--zp-border)] bg-[var(--zp-bg)] text-[var(--zp-primary)] font-medium whitespace-nowrap cursor-pointer"
              >
                {activeAdmin.name} (Slot {activeAdmin.slot}/3)
              </button>
              <button
                type="button"
                onClick={() => loadAllAdminData()}
                aria-label="Refresh"
                className="p-2 border border-[var(--zp-border)] hover:bg-[var(--zp-surface-muted)] cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={handleLockPanel}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[var(--zp-border)] hover:bg-[var(--zp-surface-muted)] cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-5 py-8">
        {!unlocked ? (
          <div className="max-w-md mx-auto bg-white border border-[var(--zp-border)] p-8 text-center space-y-5 mt-8">
            <Shield className="w-8 h-8 mx-auto text-[var(--zp-accent)]" />
            <div>
              <h2 className="font-display text-3xl text-[var(--zp-primary)]">
                3-Admin Control Login
              </h2>
              <p className="text-sm text-[var(--zp-ink-muted)] mt-2 leading-relaxed">
                Enter your admin passcode to manage stock, orders, pricing, photos, themes, and partners.
              </p>
            </div>
            <form onSubmit={handlePasscodeLogin} className="space-y-4 text-left">
              <div>
                <label
                  htmlFor="admin-passcode"
                  className="block text-xs font-medium text-[var(--zp-ink-muted)] mb-1.5"
                >
                  Admin Passcode
                </label>
                <input
                  id="admin-passcode"
                  type="password"
                  inputMode="numeric"
                  autoFocus
                  value={passcodeInput}
                  onChange={(e) => {
                    setPasscodeInput(e.target.value);
                    if (loginErr) setLoginErr('');
                  }}
                  placeholder="Enter passcode"
                  className="w-full px-4 py-3 text-sm bg-[var(--zp-bg)] border border-[var(--zp-border)] focus:outline-none focus:border-[var(--zp-primary)]"
                />
              </div>
              {loginErr && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 p-2.5 text-center">
                  {loginErr}
                </p>
              )}
              <button
                type="submit"
                disabled={loginBusy}
                className="w-full py-3 bg-[var(--zp-primary)] text-[#FAF8F4] text-sm font-medium hover:bg-[var(--zp-primary-hover)] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {loginBusy ? 'Checking...' : 'Login'}
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Active Admin PIN Switcher */}
            {showPinSwitch && (
              <form
                onSubmit={handleSwitchActiveAdmin}
                className="bg-white border border-[var(--zp-primary)]/30 p-4 flex flex-wrap items-center gap-3"
              >
                <span className="text-xs font-medium text-[var(--zp-ink-muted)]">
                  Verify Active Admin for Audit Log:
                </span>
                <select
                  value={switchSlot}
                  onChange={(e) => setSwitchSlot(Number(e.target.value) as 1 | 2 | 3)}
                  className="px-3 py-1.5 text-sm bg-[var(--zp-bg)] border border-[var(--zp-border)]"
                >
                  {[1, 2, 3].map((slot) => {
                    const a = admins.find((x) => x.slot === slot);
                    return (
                      <option key={slot} value={slot}>
                        Admin {slot}: {a?.name || `Admin ${slot}`}
                      </option>
                    );
                  })}
                </select>
                <input
                  type="password"
                  inputMode="numeric"
                  placeholder="PIN"
                  value={switchPin}
                  onChange={(e) => setSwitchPin(e.target.value)}
                  className="w-28 px-3 py-1.5 text-sm bg-[var(--zp-bg)] border border-[var(--zp-border)]"
                />
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-[var(--zp-primary)] text-white text-xs font-medium cursor-pointer"
                >
                  Switch
                </button>
              </form>
            )}

            {/* Admin Tabs */}
            <div className="flex items-center gap-1 overflow-x-auto border-b border-[var(--zp-border)] pb-px">
              {(
                [
                  { id: 'overview', label: 'Analytics' },
                  { id: 'orders', label: `Orders (${orders.length})` },
                  { id: 'products', label: 'Products & Photos' },
                  { id: 'partners', label: `Partners (${partners.length})` },
                  { id: 'reviews', label: `Reviews (${reviews.length})` },
                  { id: 'finance', label: 'Expenses & Audit' },
                  { id: 'settings', label: 'Settings & 3 Admins' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`px-4 py-3 text-xs font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                    tab === item.id
                      ? 'border-[var(--zp-primary)] text-[var(--zp-primary)]'
                      : 'border-transparent text-[var(--zp-ink-muted)] hover:text-[var(--zp-ink)]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {msg && (
              <div className="bg-white border border-[var(--zp-primary)]/30 px-4 py-3 text-sm text-[var(--zp-primary)] flex items-center gap-2">
                <Check className="w-4 h-4 shrink-0" />
                <span>{msg}</span>
              </div>
            )}
            {err && (
              <div className="bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
                {err}
              </div>
            )}

            {/* OVERVIEW & ANALYTICS */}
            {tab === 'overview' && (
              <div className="space-y-6">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  {[
                    { label: 'Godown Stock', value: `${analytics.godownUnits} bottles` },
                    { label: 'Market Stock (Partners)', value: `${analytics.marketUnits} bottles` },
                    { label: 'Total Sales Revenue', value: formatINR(analytics.totalRevenue) },
                    { label: 'Pending Partner Dues', value: formatINR(analytics.pendingDues) },
                    { label: 'Net Profit (Secret Mfg Cost)', value: formatINR(analytics.netProfit) },
                    { label: 'Marketing Buffer (₹2.50/btl)', value: formatINR(analytics.adBufferFund) },
                    { label: 'Recorded Expenses', value: formatINR(analytics.totalExpenses) },
                    { label: 'Total Units Sold', value: String(analytics.totalUnitsSold) },
                  ].map((kpi) => (
                    <div key={kpi.label} className="bg-white border border-[var(--zp-border)] p-5">
                      <p className="text-xs text-[var(--zp-ink-muted)]">{kpi.label}</p>
                      <p className="text-xl md:text-2xl font-semibold text-[var(--zp-primary)] mt-1.5 tabular-nums">
                        {kpi.value}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="bg-white border border-[var(--zp-border)] p-6">
                  <h3 className="font-display text-2xl text-[var(--zp-primary)] mb-5">
                    Channel-wise Sales Revenue (₹)
                  </h3>
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analytics.chartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(20,51,38,0.08)" />
                        <XAxis dataKey="channel" tick={{ fontSize: 12, fill: '#5A645D' }} />
                        <YAxis tick={{ fontSize: 12, fill: '#5A645D' }} />
                        <Tooltip
                          formatter={(val) => formatINR(Number(val ?? 0))}
                          contentStyle={{
                            backgroundColor: '#FFFFFF',
                            border: '1px solid rgba(20,51,38,0.12)',
                            fontSize: 12,
                          }}
                        />
                        <Bar dataKey="revenue" fill="#143326" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            )}

            {/* ORDERS */}
            {tab === 'orders' && (
              <div className="bg-white border border-[var(--zp-border)] p-6">
                <h3 className="font-display text-2xl text-[var(--zp-primary)] mb-4">
                  Direct Customer Orders
                </h3>
                {orders.length === 0 ? (
                  <p className="text-sm text-[var(--zp-ink-muted)] py-8 text-center">
                    No customer orders placed yet. Orders placed via WhatsApp / UPI / COD checkout appear here live.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="border-b border-[var(--zp-border)] text-xs text-[var(--zp-ink-muted)]">
                        <tr>
                          <th className="py-2 pr-4">Order ID</th>
                          <th className="py-2 pr-4">Customer</th>
                          <th className="py-2 pr-4">Items</th>
                          <th className="py-2 pr-4">Payment</th>
                          <th className="py-2 pr-4 text-right">Total</th>
                          <th className="py-2 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--zp-border)]">
                        {orders.map((order) => (
                          <tr key={order.id}>
                            <td className="py-3 pr-4 font-medium tabular-nums">
                              #{order.orderNumber}
                            </td>
                            <td className="py-3 pr-4">
                              <div className="font-medium">{order.customerName}</div>
                              <div className="text-xs text-[var(--zp-ink-muted)]">
                                {order.phone} · {order.address}
                              </div>
                            </td>
                            <td className="py-3 pr-4 text-xs text-[var(--zp-ink-muted)]">
                              {(order.items || [])
                                .map((i) => `${i.nameEn} (${i.size}) × ${i.qty}`)
                                .join(', ')}
                            </td>
                            <td className="py-3 pr-4 text-xs uppercase">{order.paymentMethod}</td>
                            <td className="py-3 pr-4 text-right tabular-nums font-semibold">
                              {formatINR(order.totalAmount)}
                            </td>
                            <td className="py-3 text-right">
                              <select
                                value={order.status}
                                onChange={(e) =>
                                  handleOrderStatus(order.id, e.target.value as OrderStatus)
                                }
                                className="px-2 py-1 text-xs bg-[var(--zp-bg)] border border-[var(--zp-border)]"
                              >
                                <option value="pending">Pending</option>
                                <option value="confirmed">Confirmed</option>
                                <option value="dispatched">Dispatched</option>
                                <option value="delivered">Delivered</option>
                                <option value="cancelled">Cancelled</option>
                              </select>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* PRODUCTS & MOBILE PHOTO UPLOADER */}
            {tab === 'products' && (
              <div className="space-y-6">
                {/* Brand Logo & Bulk Stock Photo Uploader */}
                <div className="bg-white border border-[var(--zp-border)] p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
                  {[
                    { slot: 'brand_logo', label: 'Brand Logo', current: mediaMap['brand_logo'] || config.logoUrl },
                    {
                      slot: 'bulk_stock',
                      label: 'Real Bulk Stock Photo',
                      current: mediaMap['bulk_stock'] || config.bulkPhotoUrl || GENERATED_IMAGES.combo,
                    },
                  ].map((item) => (
                    <div key={item.slot} className="flex items-center gap-4 border border-[var(--zp-border)] p-4 bg-[var(--zp-bg)]">
                      <div className="w-20 h-16 bg-white border border-[var(--zp-border)] shrink-0 overflow-hidden">
                        <ProductImage
                          src={item.current}
                          alt={item.label}
                          fallbackTitle={item.label}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold">{item.label}</div>
                        <label className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs bg-[var(--zp-primary)] text-[#FAF8F4] cursor-pointer">
                          <ImagePlus className="w-3.5 h-3.5" />
                          <span>{uploadingSlot === item.slot ? 'Uploading...' : 'Upload Photo'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => handlePhotoUpload(item.slot, item.label, e.target.files?.[0])}
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between">
                  <h3 className="font-display text-2xl text-[var(--zp-primary)]">
                    Products, Secret Mfg Costs & Bottle Photos
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowAddProduct((p) => !p)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--zp-primary)] text-[#FAF8F4] text-xs font-medium cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{showAddProduct ? 'Cancel' : 'Add Future Product'}</span>
                  </button>
                </div>

                {showAddProduct && (
                  <form
                    onSubmit={handleAddProduct}
                    className="bg-white border border-[var(--zp-border)] p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3"
                  >
                    <input
                      required
                      value={newProdNameEn}
                      onChange={(e) => setNewProdNameEn(e.target.value)}
                      placeholder="English Name"
                      className="px-3 py-2 text-sm bg-[var(--zp-bg)] border border-[var(--zp-border)]"
                    />
                    <input
                      value={newProdNameMl}
                      onChange={(e) => setNewProdNameMl(e.target.value)}
                      placeholder="Malayalam Name"
                      className="px-3 py-2 text-sm bg-[var(--zp-bg)] border border-[var(--zp-border)]"
                    />
                    <input
                      type="number"
                      value={newProdMrp100}
                      onChange={(e) => setNewProdMrp100(e.target.value)}
                      placeholder="MRP 100ml"
                      className="px-3 py-2 text-sm bg-[var(--zp-bg)] border border-[var(--zp-border)]"
                    />
                    <input
                      type="number"
                      value={newProdMrp200}
                      onChange={(e) => setNewProdMrp200(e.target.value)}
                      placeholder="MRP 200ml"
                      className="px-3 py-2 text-sm bg-[var(--zp-bg)] border border-[var(--zp-border)]"
                    />
                    <button
                      type="submit"
                      className="py-2 bg-[var(--zp-primary)] text-white text-xs font-medium cursor-pointer"
                    >
                      Save Product
                    </button>
                  </form>
                )}

                <div className="space-y-4">
                  {products.map((product) => {
                    const cost = secrets.costs?.[product.id] || { mfgCost100: 0, mfgCost200: 0 };
                    const isEditing = editingProdId === product.id;
                    return (
                      <div
                        key={product.id}
                        className="bg-white border border-[var(--zp-border)] p-5 flex flex-col lg:flex-row gap-5"
                      >
                        <div className="lg:w-40 shrink-0 space-y-2">
                          <div className="aspect-[4/3] bg-[#EFECE5] overflow-hidden">
                            <ProductImage
                              src={mediaMap[product.id] || product.imageUrl}
                              alt={product.nameEn}
                              fallbackTitle={product.nameEn}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <label className="w-full inline-flex items-center justify-center gap-1.5 px-2 py-1.5 text-[11px] border border-[var(--zp-border)] hover:bg-[var(--zp-bg)] cursor-pointer">
                            <ImagePlus className="w-3.5 h-3.5" />
                            <span>{uploadingSlot === product.id ? 'Uploading...' : 'Replace Photo'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) =>
                                handlePhotoUpload(product.id, product.nameEn, e.target.files?.[0])
                              }
                            />
                          </label>
                        </div>

                        <div className="flex-1 space-y-3">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <h4 className="font-display text-2xl text-[var(--zp-primary)]">
                                {product.nameEn} ({product.nameMl})
                              </h4>
                              <p className="text-xs text-[var(--zp-ink-muted)] tabular-nums">
                                Godown Stock: {product.godownStock100} (100 ml) · {product.godownStock200} (200 ml)
                              </p>
                            </div>
                            {!isEditing ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingProdId(product.id);
                                  setProdDraft({
                                    ...product,
                                    mfg100: cost.mfgCost100,
                                    mfg200: cost.mfgCost200,
                                  });
                                }}
                                className="px-3.5 py-1.5 text-xs border border-[var(--zp-border)] hover:bg-[var(--zp-bg)] cursor-pointer"
                              >
                                Edit Prices & Stock
                              </button>
                            ) : (
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleSaveProductEdit(product)}
                                  className="px-3.5 py-1.5 text-xs bg-[var(--zp-primary)] text-white cursor-pointer"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingProdId(null)}
                                  className="px-3.5 py-1.5 text-xs border border-[var(--zp-border)] cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            )}
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                            {(['100', '200'] as const).map((sz) => (
                              <div key={sz} className="p-3 bg-[var(--zp-bg)] border border-[var(--zp-border)] space-y-2">
                                <div className="font-semibold text-[var(--zp-primary)]">
                                  {sz} ml Pricing
                                </div>
                                {isEditing ? (
                                  <div className="grid grid-cols-2 gap-2">
                                    <label>
                                      Mfg Cost (Admin)
                                      <input
                                        type="number"
                                        step="0.01"
                                        value={sz === '100' ? prodDraft.mfg100 : prodDraft.mfg200}
                                        onChange={(e) =>
                                          setProdDraft((p) => ({
                                            ...p,
                                            [sz === '100' ? 'mfg100' : 'mfg200']: Number(e.target.value),
                                          }))
                                        }
                                        className="w-full mt-0.5 px-2 py-1 bg-white border border-[var(--zp-border)]"
                                      />
                                    </label>
                                    <label>
                                      Dealer Rate
                                      <input
                                        type="number"
                                        step="0.01"
                                        value={sz === '100' ? prodDraft.dealerRate100 : prodDraft.dealerRate200}
                                        onChange={(e) =>
                                          setProdDraft((p) => ({
                                            ...p,
                                            [sz === '100' ? 'dealerRate100' : 'dealerRate200']: Number(e.target.value),
                                          }))
                                        }
                                        className="w-full mt-0.5 px-2 py-1 bg-white border border-[var(--zp-border)]"
                                      />
                                    </label>
                                    <label>
                                      Shop Rate
                                      <input
                                        type="number"
                                        step="0.01"
                                        value={sz === '100' ? prodDraft.shopRate100 : prodDraft.shopRate200}
                                        onChange={(e) =>
                                          setProdDraft((p) => ({
                                            ...p,
                                            [sz === '100' ? 'shopRate100' : 'shopRate200']: Number(e.target.value),
                                          }))
                                        }
                                        className="w-full mt-0.5 px-2 py-1 bg-white border border-[var(--zp-border)]"
                                      />
                                    </label>
                                    <label>
                                      MRP
                                      <input
                                        type="number"
                                        step="0.01"
                                        value={sz === '100' ? prodDraft.mrp100 : prodDraft.mrp200}
                                        onChange={(e) =>
                                          setProdDraft((p) => ({
                                            ...p,
                                            [sz === '100' ? 'mrp100' : 'mrp200']: Number(e.target.value),
                                          }))
                                        }
                                        className="w-full mt-0.5 px-2 py-1 bg-white border border-[var(--zp-border)]"
                                      />
                                    </label>
                                    <label className="col-span-2">
                                      Godown Stock ({sz} ml)
                                      <input
                                        type="number"
                                        value={sz === '100' ? prodDraft.godownStock100 : prodDraft.godownStock200}
                                        onChange={(e) =>
                                          setProdDraft((p) => ({
                                            ...p,
                                            [sz === '100' ? 'godownStock100' : 'godownStock200']: Number(e.target.value),
                                          }))
                                        }
                                        className="w-full mt-0.5 px-2 py-1 bg-white border border-[var(--zp-border)]"
                                      />
                                    </label>
                                  </div>
                                ) : (
                                  <div className="tabular-nums text-[var(--zp-ink-muted)] space-y-0.5">
                                    <div>
                                      Secret Mfg Cost:{' '}
                                      <strong className="text-[var(--zp-ink)]">
                                        {formatINR(sz === '100' ? cost.mfgCost100 : cost.mfgCost200)}
                                      </strong>
                                    </div>
                                    <div>
                                      Dealer: {formatINR(sz === '100' ? product.dealerRate100 : product.dealerRate200)} · Shop:{' '}
                                      {formatINR(sz === '100' ? product.shopRate100 : product.shopRate200)} · MRP:{' '}
                                      <strong>{formatINR(sz === '100' ? product.mrp100 : product.mrp200)}</strong>
                                    </div>
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* PARTNERS & DISPATCH */}
            {tab === 'partners' && (
              <AdminPartnersTab
                partners={partners}
                products={products}
                restockRequests={restockRequests}
                activeAdmin={activeAdmin}
                onLogAudit={handleLogAudit}
                onOpenPartnerPreview={onOpenPartnerPreview}
                onReloadAll={loadAllAdminData}
              />
            )}

            {/* REVIEWS MODERATION */}
            {tab === 'reviews' && (
              <div className="bg-white border border-[var(--zp-border)] p-6">
                <h3 className="font-display text-2xl text-[var(--zp-primary)] mb-4">
                  Customer Reviews Moderation
                </h3>
                {reviews.length === 0 ? (
                  <p className="text-sm text-[var(--zp-ink-muted)] py-8 text-center">
                    No customer reviews submitted yet.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--zp-border)]">
                    {reviews.map((rev) => (
                      <div key={rev.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-semibold text-[var(--zp-ink)]">{rev.customerName}</span>
                            {rev.location && <span className="text-[var(--zp-ink-muted)]">· {rev.location}</span>}
                            <span className="inline-flex items-center text-[var(--zp-accent)]">
                              <Star className="w-3.5 h-3.5 fill-[#B69352]" /> {rev.rating}
                            </span>
                            <span className="text-[var(--zp-ink-muted)]">
                              · {rev.approved ? 'Approved' : 'Pending'}
                              {rev.featured ? ' · Featured' : ''}
                            </span>
                          </div>
                          <p className="text-sm text-[var(--zp-ink)]">“{rev.comment}”</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleReviewAction(rev, { approved: !rev.approved })}
                            className="px-3 py-1.5 text-xs bg-[var(--zp-primary)] text-white cursor-pointer"
                          >
                            {rev.approved ? 'Hide' : 'Approve'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleReviewAction(rev, { approved: true, featured: !rev.featured })
                            }
                            className="px-3 py-1.5 text-xs border border-[var(--zp-border)] cursor-pointer"
                          >
                            {rev.featured ? 'Unfeature' : 'Feature'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteReview(rev.id)}
                            aria-label="Delete review"
                            className="p-1.5 text-[var(--zp-ink-muted)] hover:text-red-700 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* EXPENSES & IMMUTABLE 3-ADMIN AUDIT LOG */}
            {tab === 'finance' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-5 bg-white border border-[var(--zp-border)] p-6 space-y-4">
                  <h3 className="font-display text-2xl text-[var(--zp-primary)]">
                    Business Expenses
                  </h3>
                  <form onSubmit={handleAddExpense} className="space-y-3 pb-5 border-b border-[var(--zp-border)]">
                    <input
                      required
                      value={expTitle}
                      onChange={(e) => setExpTitle(e.target.value)}
                      placeholder="Expense title (e.g. Bottle labels)"
                      className="w-full px-3 py-2 text-sm bg-[var(--zp-bg)] border border-[var(--zp-border)]"
                    />
                    <div className="grid grid-cols-2 gap-3">
                      <select
                        value={expCat}
                        onChange={(e) => setExpCat(e.target.value as ExpenseRecord['category'])}
                        className="px-3 py-2 text-sm bg-[var(--zp-bg)] border border-[var(--zp-border)]"
                      >
                        <option value="packaging">Packaging</option>
                        <option value="delivery">Delivery / Courier</option>
                        <option value="marketing">Marketing / Ads</option>
                        <option value="manufacturing">Manufacturing</option>
                        <option value="other">Other</option>
                      </select>
                      <input
                        type="number"
                        required
                        min={1}
                        step="0.01"
                        value={expAmt}
                        onChange={(e) => setExpAmt(e.target.value)}
                        placeholder="Amount ₹"
                        className="px-3 py-2 text-sm bg-[var(--zp-bg)] border border-[var(--zp-border)] tabular-nums"
                      />
                    </div>
                    <input
                      type="date"
                      value={expDate}
                      onChange={(e) => setExpDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-[var(--zp-bg)] border border-[var(--zp-border)]"
                    />
                    <button
                      type="submit"
                      className="w-full py-2.5 bg-[var(--zp-primary)] text-white text-sm font-medium cursor-pointer"
                    >
                      Record Expense
                    </button>
                  </form>

                  <div className="divide-y divide-[var(--zp-border)] max-h-80 overflow-y-auto">
                    {expenses.map((exp) => (
                      <div key={exp.id} className="py-2.5 flex justify-between gap-3 text-sm">
                        <div>
                          <div className="font-medium">{exp.title}</div>
                          <div className="text-xs text-[var(--zp-ink-muted)]">
                            {exp.date} · {exp.category} · by {exp.adminName}
                          </div>
                        </div>
                        <div className="font-semibold tabular-nums">{formatINR(exp.amount)}</div>
                      </div>
                    ))}
                    {expenses.length === 0 && (
                      <p className="text-xs text-[var(--zp-ink-muted)] py-4">No expenses logged yet.</p>
                    )}
                  </div>
                </div>

                <div className="lg:col-span-7 bg-white border border-[var(--zp-border)] p-6 space-y-4">
                  <h3 className="font-display text-2xl text-[var(--zp-primary)]">
                    Immutable 3-Admin Audit Log
                  </h3>
                  <div className="divide-y divide-[var(--zp-border)] max-h-[520px] overflow-y-auto">
                    {auditLogs.map((log) => (
                      <div key={log.id} className="py-3 text-xs space-y-0.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-[var(--zp-primary)]">
                            {log.adminName} (Admin {log.adminSlot}) · {log.action}
                          </span>
                          <span className="text-[var(--zp-ink-muted)] tabular-nums">
                            {formatTimestamp(log.createdAt)}
                          </span>
                        </div>
                        <p className="text-[var(--zp-ink)]">{log.details}</p>
                      </div>
                    ))}
                    {auditLogs.length === 0 && (
                      <p className="text-xs text-[var(--zp-ink-muted)] py-4">
                        Every admin update, dispatch, payment, and setting change is logged permanently here.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* SETTINGS & 3 LOCKED ADMINS */}
            {tab === 'settings' && (
              <AdminSettingsTab
                config={config}
                admins={admins}
                activeAdmin={activeAdmin}
                onLogAudit={handleLogAudit}
                onReloadAll={async () => {
                  await loadAllAdminData();
                  await onRefreshPublic();
                }}
              />
            )}
          </div>
        )}
      </main>
    </div>
  );
};
