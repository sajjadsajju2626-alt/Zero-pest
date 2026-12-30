import React, { useState } from 'react';
import { Check, Database, Shield } from 'lucide-react';
import { doc, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { AdminAccount, StoreConfig, ThemeId } from '../../types';
import {
  BRAND_INFO,
  DEFAULT_ADMIN_SECRETS,
  DEFAULT_PRODUCTS,
  DEFAULT_STORE_CONFIG,
  SEASONAL_THEMES,
} from '../../data/catalog';
import { db, handleFirestoreError, hashPin, OperationType } from '../../lib/firebase';

interface Props {
  config: StoreConfig;
  admins: AdminAccount[];
  activeAdmin: { slot: 1 | 2 | 3; name: string };
  onLogAudit: (action: string, entity: string, details: string) => Promise<void>;
  onReloadAll: () => Promise<void>;
}

export const AdminSettingsTab: React.FC<Props> = ({
  config,
  admins,
  activeAdmin,
  onLogAudit,
  onReloadAll,
}) => {
  const [draftConfig, setDraftConfig] = useState<StoreConfig>(config);
  const [savingConfig, setSavingConfig] = useState(false);
  const [initializing, setInitializing] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Locked 3-admin slot editors
  const [adminDrafts, setAdminDrafts] = useState<
    Record<'admin_1' | 'admin_2' | 'admin_3', { name: string; email: string; newPin: string; active: boolean }>
  >(() => {
    const getSlot = (id: 'admin_1' | 'admin_2' | 'admin_3', fallbackName: string, fallbackEmail: string) => {
      const found = admins.find((a) => a.id === id);
      return {
        name: found?.name || fallbackName,
        email: found?.email || fallbackEmail,
        newPin: '',
        active: found ? found.active : true,
      };
    };
    return {
      admin_1: getSlot('admin_1', 'Owner (Admin 1)', BRAND_INFO.ownerBootstrapEmail),
      admin_2: getSlot('admin_2', 'Partner Admin 2', ''),
      admin_3: getSlot('admin_3', 'Partner Admin 3', ''),
    };
  });

  const handleSaveConfig = async (override?: Partial<StoreConfig>, logLabel?: string) => {
    setSavingConfig(true);
    setMsg('');
    setErr('');
    const next: StoreConfig = { ...draftConfig, ...(override || {}) };
    setDraftConfig(next);
    try {
      await setDoc(doc(db, 'store_config', 'public'), {
        brandName: next.brandName.slice(0, 80),
        activeTheme: next.activeTheme,
        customOfferEn: (next.customOfferEn || '').slice(0, 180),
        customOfferMl: (next.customOfferMl || '').slice(0, 220),
        bannerEnabled: Boolean(next.bannerEnabled),
        whatsappOnly: Boolean(next.whatsappOnly),
        upiEnabled: Boolean(next.upiEnabled),
        codEnabled: Boolean(next.codEnabled),
        upiId: (next.upiId || '').slice(0, 100),
        gpayNumber: (next.gpayNumber || '').slice(0, 25),
        whatsappNumber: (next.whatsappNumber || BRAND_INFO.whatsappDigits).slice(0, 25),
        logoUrl: (next.logoUrl || '').slice(0, 260),
        bulkPhotoUrl: (next.bulkPhotoUrl || '').slice(0, 260),
        updatedAt: serverTimestamp(),
      });
      await onLogAudit(
        'UPDATE_SETTINGS',
        'store_config/public',
        logLabel || `Updated storefront settings (Theme: ${next.activeTheme})`,
      );
      setMsg('Store settings saved live across website and mobile app.');
      await onReloadAll();
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.WRITE, 'store_config/public');
      } catch {
        setErr('Failed to save settings.');
      }
    } finally {
      setSavingConfig(false);
    }
  };

  const handleSaveAdminSlot = async (slotId: 'admin_1' | 'admin_2' | 'admin_3', slotNum: 1 | 2 | 3) => {
    setMsg('');
    setErr('');
    const draft = adminDrafts[slotId];
    const existing = admins.find((a) => a.id === slotId);
    if (!draft.name.trim()) {
      setErr('Admin name is required.');
      return;
    }
    try {
      const pinHash = draft.newPin.trim()
        ? await hashPin(draft.newPin.trim())
        : existing?.pinHash || (await hashPin('1234'));
      await setDoc(doc(db, 'admins', slotId), {
        slot: slotNum,
        name: draft.name.trim().slice(0, 80),
        email: draft.email.trim().toLowerCase().slice(0, 120),
        pinHash,
        role: 'admin',
        active: draft.active,
        updatedAt: serverTimestamp(),
      });
      await onLogAudit(
        'UPDATE_ADMIN_SLOT',
        `admins/${slotId}`,
        `Updated Admin ${slotNum}: ${draft.name.trim()}${draft.newPin.trim() ? ' (PIN changed)' : ''}`,
      );
      setAdminDrafts((prev) => ({ ...prev, [slotId]: { ...prev[slotId], newPin: '' } }));
      setMsg(`Admin ${slotNum} saved successfully.`);
      await onReloadAll();
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.WRITE, `admins/${slotId}`);
      } catch {
        setErr('Failed to update admin account.');
      }
    }
  };

  const handleInitializeDatabase = async () => {
    setInitializing(true);
    setMsg('');
    setErr('');
    try {
      const batch = writeBatch(db);
      // 1. Store Config
      batch.set(doc(db, 'store_config', 'public'), {
        ...DEFAULT_STORE_CONFIG,
        updatedAt: serverTimestamp(),
      });
      // 2. Official 4 Products + 4-in-1 Combo Pack
      DEFAULT_PRODUCTS.forEach((product) => {
        batch.set(doc(db, 'products', product.id), {
          ...product,
          updatedAt: serverTimestamp(),
        });
      });
      // 3. Confidential Manufacturing Costs (Admin Only)
      batch.set(doc(db, 'admin_secrets', 'product_costs'), {
        ...DEFAULT_ADMIN_SECRETS,
        updatedAt: serverTimestamp(),
      });
      // 4. Locked 3 Admin Slots (default PIN: 1234 — change immediately after login!)
      const defaultPinHash = await hashPin('1234');
      batch.set(doc(db, 'admins', 'admin_1'), {
        slot: 1,
        name: adminDrafts.admin_1.name || 'Owner (Admin 1)',
        email: BRAND_INFO.ownerBootstrapEmail,
        pinHash: defaultPinHash,
        role: 'admin',
        active: true,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'admins', 'admin_2'), {
        slot: 2,
        name: 'Admin 2',
        email: '',
        pinHash: defaultPinHash,
        role: 'admin',
        active: true,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'admins', 'admin_3'), {
        slot: 3,
        name: 'Admin 3',
        email: '',
        pinHash: defaultPinHash,
        role: 'admin',
        active: true,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      await onLogAudit(
        'INIT_DATABASE',
        'system',
        `Initialized official products, confidential mfg costs, config, and 3 admin slots (by ${activeAdmin.name})`,
      );
      setMsg('Official Zero Pest Kerala catalog, prices, mfg costs, and 3 admin slots initialized in Firestore.');
      await onReloadAll();
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.WRITE, 'batch_init');
      } catch {
        setErr('Failed to initialize Firestore data.');
      }
    } finally {
      setInitializing(false);
    }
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

      {/* Database Bootstrap Button */}
      <div className="bg-white border border-[var(--zp-border)] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="font-display text-2xl text-[var(--zp-primary)]">
            Official Data Setup
          </h3>
          <p className="text-xs text-[var(--zp-ink-muted)] mt-1 max-w-[60ch]">
            Sync the official 4 products + 4-in-1 Combo Pack, exact manufacturing costs (admin-only), public settings, and 3 locked admin slots into Firestore.
          </p>
        </div>
        <button
          type="button"
          disabled={initializing}
          onClick={handleInitializeDatabase}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-[var(--zp-primary)] text-[#FAF8F4] text-xs font-medium hover:bg-[var(--zp-primary-hover)] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Database className="w-4 h-4" />
          <span>{initializing ? 'Initializing...' : 'Sync Official Catalog'}</span>
        </button>
      </div>

      {/* One-Click Payment Method Switches */}
      <section className="bg-white border border-[var(--zp-border)] p-6 space-y-5">
        <div>
          <h3 className="font-display text-2xl text-[var(--zp-primary)]">
            Checkout Payment Switches
          </h3>
          <p className="text-xs text-[var(--zp-ink-muted)] mt-1">
            Default launch mode keeps Direct UPI QR and Cash on Delivery hidden to build trust through WhatsApp confirmation. Toggle them on anytime.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <label className="flex items-start justify-between gap-3 p-4 border border-[var(--zp-border)] bg-[var(--zp-bg)] cursor-pointer">
            <div>
              <div className="text-sm font-semibold text-[var(--zp-ink)]">WhatsApp-Only Mode</div>
              <p className="text-xs text-[var(--zp-ink-muted)] mt-0.5">
                Hides UPI & COD on checkout. Customers confirm orders on WhatsApp.
              </p>
            </div>
            <input
              type="checkbox"
              checked={draftConfig.whatsappOnly}
              onChange={(e) => {
                const val = e.target.checked;
                setDraftConfig((prev) => ({
                  ...prev,
                  whatsappOnly: val,
                  upiEnabled: val ? false : prev.upiEnabled,
                  codEnabled: val ? false : prev.codEnabled,
                }));
              }}
              className="mt-1 h-4 w-4 accent-[#143326]"
            />
          </label>

          <label className="flex items-start justify-between gap-3 p-4 border border-[var(--zp-border)] bg-[var(--zp-bg)] cursor-pointer">
            <div>
              <div className="text-sm font-semibold text-[var(--zp-ink)]">Direct GPay / UPI QR</div>
              <p className="text-xs text-[var(--zp-ink-muted)] mt-0.5">
                Shows your UPI ID with Copy button on checkout.
              </p>
            </div>
            <input
              type="checkbox"
              checked={!draftConfig.whatsappOnly && draftConfig.upiEnabled}
              onChange={(e) => {
                const val = e.target.checked;
                setDraftConfig((prev) => ({
                  ...prev,
                  whatsappOnly: val ? false : !prev.codEnabled,
                  upiEnabled: val,
                }));
              }}
              className="mt-1 h-4 w-4 accent-[#143326]"
            />
          </label>

          <label className="flex items-start justify-between gap-3 p-4 border border-[var(--zp-border)] bg-[var(--zp-bg)] cursor-pointer">
            <div>
              <div className="text-sm font-semibold text-[var(--zp-ink)]">Cash on Delivery (COD)</div>
              <p className="text-xs text-[var(--zp-ink-muted)] mt-0.5">
                Allows customers to pay cash upon delivery.
              </p>
            </div>
            <input
              type="checkbox"
              checked={!draftConfig.whatsappOnly && draftConfig.codEnabled}
              onChange={(e) => {
                const val = e.target.checked;
                setDraftConfig((prev) => ({
                  ...prev,
                  whatsappOnly: val ? false : !prev.upiEnabled,
                  codEnabled: val,
                }));
              }}
              className="mt-1 h-4 w-4 accent-[#143326]"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
          <div>
            <label className="block text-xs text-[var(--zp-ink-muted)] mb-1">UPI ID</label>
            <input
              type="text"
              value={draftConfig.upiId}
              onChange={(e) => setDraftConfig((p) => ({ ...p, upiId: e.target.value }))}
              placeholder="name@okaxis"
              className="w-full px-3 py-2 text-sm bg-[var(--zp-bg)] border border-[var(--zp-border)] focus:outline-none focus:border-[var(--zp-primary)]"
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--zp-ink-muted)] mb-1">GPay / PhonePe Number</label>
            <input
              type="text"
              value={draftConfig.gpayNumber}
              onChange={(e) => setDraftConfig((p) => ({ ...p, gpayNumber: e.target.value }))}
              className="w-full px-3 py-2 text-sm bg-[var(--zp-bg)] border border-[var(--zp-border)] focus:outline-none focus:border-[var(--zp-primary)]"
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--zp-ink-muted)] mb-1">Order WhatsApp Number</label>
            <input
              type="text"
              value={draftConfig.whatsappNumber}
              onChange={(e) => setDraftConfig((p) => ({ ...p, whatsappNumber: e.target.value }))}
              className="w-full px-3 py-2 text-sm bg-[var(--zp-bg)] border border-[var(--zp-border)] focus:outline-none focus:border-[var(--zp-primary)]"
            />
          </div>
        </div>

        <button
          type="button"
          disabled={savingConfig}
          onClick={() => handleSaveConfig(undefined, 'Updated checkout payment switches')}
          className="px-6 py-2.5 bg-[var(--zp-primary)] text-[#FAF8F4] text-sm font-medium hover:bg-[var(--zp-primary-hover)] disabled:opacity-60 cursor-pointer"
        >
          {savingConfig ? 'Saving...' : 'Save Payment Settings'}
        </button>
      </section>

      {/* One-Click Seasonal Theme & Offer Switcher */}
      <section className="bg-white border border-[var(--zp-border)] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-2xl text-[var(--zp-primary)]">
              Seasonal Theme & Offer Switcher
            </h3>
            <p className="text-xs text-[var(--zp-ink-muted)] mt-1">
              Changes storefront accents and top offer strip cleanly while preserving luxury styling.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-[var(--zp-ink)] cursor-pointer">
            <input
              type="checkbox"
              checked={draftConfig.bannerEnabled}
              onChange={(e) => setDraftConfig((p) => ({ ...p, bannerEnabled: e.target.checked }))}
              className="accent-[#143326]"
            />
            <span>Show top offer banner</span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {SEASONAL_THEMES.map((theme) => {
            const active = draftConfig.activeTheme === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() =>
                  handleSaveConfig(
                    { activeTheme: theme.id as ThemeId },
                    `Switched theme to ${theme.labelEn}`,
                  )
                }
                className={`text-left p-4 border transition-colors cursor-pointer ${
                  active
                    ? 'border-[var(--zp-primary)] bg-[var(--zp-bg)]'
                    : 'border-[var(--zp-border)] bg-white hover:bg-[var(--zp-bg)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-sm font-semibold text-[var(--zp-ink)]">{theme.labelEn}</span>
                  <div className="flex items-center gap-1">
                    <span
                      className="w-4 h-4 border border-black/10"
                      style={{ backgroundColor: theme.swatchPrimary }}
                    />
                    <span
                      className="w-4 h-4 border border-black/10"
                      style={{ backgroundColor: theme.swatchAccent }}
                    />
                  </div>
                </div>
                <p className="text-xs text-[var(--zp-ink-muted)] leading-relaxed">{theme.descEn}</p>
                {active && (
                  <span className="inline-block mt-2 text-[11px] font-medium text-[var(--zp-primary)]">
                    Active Theme
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-[var(--zp-border)]">
          <div>
            <label className="block text-xs text-[var(--zp-ink-muted)] mb-1">
              Custom Offer Text (English)
            </label>
            <input
              type="text"
              value={draftConfig.customOfferEn}
              onChange={(e) => setDraftConfig((p) => ({ ...p, customOfferEn: e.target.value }))}
              className="w-full px-3 py-2 text-sm bg-[var(--zp-bg)] border border-[var(--zp-border)] focus:outline-none focus:border-[var(--zp-primary)]"
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--zp-ink-muted)] mb-1">
              Custom Offer Text (മലയാളം)
            </label>
            <input
              type="text"
              value={draftConfig.customOfferMl}
              onChange={(e) => setDraftConfig((p) => ({ ...p, customOfferMl: e.target.value }))}
              className="w-full px-3 py-2 text-sm bg-[var(--zp-bg)] border border-[var(--zp-border)] focus:outline-none focus:border-[var(--zp-primary)]"
            />
          </div>
        </div>
        <button
          type="button"
          disabled={savingConfig}
          onClick={() => handleSaveConfig(undefined, 'Updated custom offer banner text')}
          className="px-6 py-2.5 border border-[var(--zp-primary)] text-[var(--zp-primary)] text-sm font-medium hover:bg-[var(--zp-primary)] hover:text-[#FAF8F4] transition-colors cursor-pointer"
        >
          Save Offer Text
        </button>
      </section>

      {/* Locked 3-Admin Account Management */}
      <section className="bg-white border border-[var(--zp-border)] p-6 space-y-5">
        <div className="flex items-start gap-3">
          <Shield className="w-5 h-5 text-[var(--zp-accent)] shrink-0 mt-0.5" />
          <div>
            <h3 className="font-display text-2xl text-[var(--zp-primary)]">
              3-Admin Accounts (Hard-Locked)
            </h3>
            <p className="text-xs text-[var(--zp-ink-muted)] mt-1">
              Database rules strictly allow only <strong>admin_1</strong>, <strong>admin_2</strong>, and <strong>admin_3</strong>. A 4th admin account cannot be created. Default initial PIN is <span className="font-mono">1234</span> until changed.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {(['admin_1', 'admin_2', 'admin_3'] as const).map((slotId, index) => {
            const slotNum = (index + 1) as 1 | 2 | 3;
            const draft = adminDrafts[slotId];
            return (
              <div key={slotId} className="border border-[var(--zp-border)] bg-[var(--zp-bg)] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-[var(--zp-primary)]">
                    Admin {slotNum} ({slotId})
                  </span>
                  <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.active}
                      onChange={(e) =>
                        setAdminDrafts((prev) => ({
                          ...prev,
                          [slotId]: { ...prev[slotId], active: e.target.checked },
                        }))
                      }
                      className="accent-[#143326]"
                    />
                    Active
                  </label>
                </div>

                <div>
                  <label className="block text-[11px] text-[var(--zp-ink-muted)] mb-1">Display Name</label>
                  <input
                    type="text"
                    value={draft.name}
                    onChange={(e) =>
                      setAdminDrafts((prev) => ({
                        ...prev,
                        [slotId]: { ...prev[slotId], name: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 text-sm bg-white border border-[var(--zp-border)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--zp-ink-muted)] mb-1">
                    Verified Google Email
                  </label>
                  <input
                    type="email"
                    value={draft.email}
                    onChange={(e) =>
                      setAdminDrafts((prev) => ({
                        ...prev,
                        [slotId]: { ...prev[slotId], email: e.target.value },
                      }))
                    }
                    placeholder="name@gmail.com"
                    className="w-full px-3 py-2 text-sm bg-white border border-[var(--zp-border)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--zp-ink-muted)] mb-1">
                    New PIN (leave blank to keep)
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={8}
                    value={draft.newPin}
                    onChange={(e) =>
                      setAdminDrafts((prev) => ({
                        ...prev,
                        [slotId]: { ...prev[slotId], newPin: e.target.value },
                      }))
                    }
                    placeholder="••••"
                    className="w-full px-3 py-2 text-sm bg-white border border-[var(--zp-border)]"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => handleSaveAdminSlot(slotId, slotNum)}
                  className="w-full py-2 bg-[var(--zp-primary)] text-[#FAF8F4] text-xs font-medium hover:bg-[var(--zp-primary-hover)] cursor-pointer"
                >
                  Save Admin {slotNum}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
