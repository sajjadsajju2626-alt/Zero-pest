import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  where,
} from 'firebase/firestore';
import {
  ActiveView,
  BottleSize,
  CartItem,
  Language,
  MediaAsset,
  PartnerRecord,
  ProductItem,
  ReviewRecord,
  StoreConfig,
} from './types';
import {
  DEFAULT_PRODUCTS,
  DEFAULT_STORE_CONFIG,
  GENERATED_IMAGES,
} from './data/catalog';
import { auth, db, testConnection } from './lib/firebase';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Storefront } from './components/Storefront';
import { SideMenuDrawer } from './components/SideMenuDrawer';
import { CartCheckoutDrawer } from './components/CartCheckoutDrawer';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PartnerPortal } from './components/PartnerPortal';
import { AdminPanel } from './components/AdminPanel';

const CART_STORAGE_KEY = 'zp_kerala_cart_v1';
const LANG_STORAGE_KEY = 'zp_kerala_lang_v1';

export default function App() {
  const [view, setView] = useState<ActiveView>('storefront');
  const [lang, setLang] = useState<Language>(() => {
    try {
      return localStorage.getItem(LANG_STORAGE_KEY) === 'ml' ? 'ml' : 'en';
    } catch {
      return 'en';
    }
  });
  const [config, setConfig] = useState<StoreConfig>(DEFAULT_STORE_CONFIG);
  const [products, setProducts] = useState<ProductItem[]>(DEFAULT_PRODUCTS);
  const [mediaMap, setMediaMap] = useState<Record<string, string>>({});
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [menuOpen, setMenuOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [previewPartner, setPreviewPartner] = useState<PartnerRecord | null>(null);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors
    }
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // Ignore
    }
  }, [lang]);

  // Apply active seasonal theme attribute to document root
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', config.activeTheme || 'classic');
  }, [config.activeTheme]);

  // Startup connection check & Auth readiness gate
  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Load live public catalog, config, custom media photos, and approved reviews
  const loadPublicStorefront = useCallback(async () => {
    try {
      const [cfgSnap, prodSnap, mediaSnap, revSnap] = await Promise.all([
        getDoc(doc(db, 'store_config', 'public')),
        getDocs(query(collection(db, 'products'), limit(50))),
        getDocs(query(collection(db, 'media'), limit(30))),
        getDocs(query(collection(db, 'reviews'), where('approved', '==', true), limit(50))),
      ]);

      if (cfgSnap.exists()) {
        setConfig({ ...DEFAULT_STORE_CONFIG, ...(cfgSnap.data() as Partial<StoreConfig>) });
      }
      if (!prodSnap.empty) {
        const fetched = prodSnap.docs
          .map((d) => d.data() as ProductItem)
          .sort((a, b) => a.sortOrder - b.sortOrder);
        setProducts(fetched);
      }
      if (!mediaSnap.empty) {
        const map: Record<string, string> = {};
        mediaSnap.docs.forEach((d) => {
          const data = d.data() as MediaAsset;
          if (data.slot && data.dataUrl) map[data.slot] = data.dataUrl;
        });
        setMediaMap(map);
      }
      setReviews(
        revSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReviewRecord, 'id'>) })),
      );
    } catch {
      // Gracefully keep official bundled defaults when offline or before first catalog sync
    }
  }, []);

  useEffect(() => {
    loadPublicStorefront();
  }, [loadPublicStorefront]);

  const handleAddToCart = (product: ProductItem, size: BottleSize) => {
    const unitPrice = size === '100ml' ? product.mrp100 : product.mrp200;
    const imageUrl = mediaMap[product.id] || product.imageUrl || GENERATED_IMAGES.combo;
    setCart((prev) => {
      const existing = prev.find((i) => i.productId === product.id && i.size === size);
      if (existing) {
        return prev.map((i) =>
          i.productId === product.id && i.size === size ? { ...i, qty: i.qty + 1 } : i,
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          nameEn: product.nameEn,
          nameMl: product.nameMl,
          size,
          unitPrice,
          qty: 1,
          imageUrl,
        },
      ];
    });
  };

  const handleUpdateQty = (productId: string, size: BottleSize, delta: number) => {
    setCart((prev) =>
      prev
        .map((i) =>
          i.productId === productId && i.size === size
            ? { ...i, qty: i.qty + delta }
            : i,
        )
        .filter((i) => i.qty > 0),
    );
  };

  const handleRemoveItem = (productId: string, size: BottleSize) => {
    setCart((prev) => prev.filter((i) => !(i.productId === productId && i.size === size)));
  };

  const handleScrollTo = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <ErrorBoundary>
      {view === 'storefront' && (
        <Storefront
          lang={lang}
          onToggleLang={setLang}
          config={config}
          products={products}
          mediaMap={mediaMap}
          reviews={reviews}
          cart={cart}
          onAddToCart={handleAddToCart}
          onOpenCart={() => setCartOpen(true)}
          onOpenMenu={() => setMenuOpen(true)}
          onNavigateView={setView}
        />
      )}

      {view === 'partner' && (
        <PartnerPortal
          lang={lang}
          onToggleLang={setLang}
          user={user}
          authReady={authReady}
          products={products}
          mediaMap={mediaMap}
          previewPartner={previewPartner}
          onClearPreview={() => setPreviewPartner(null)}
          onBackToStore={() => setView('storefront')}
        />
      )}

      {view === 'admin' && (
        <AdminPanel
          user={user}
          authReady={authReady}
          config={config}
          products={products}
          mediaMap={mediaMap}
          onRefreshPublic={loadPublicStorefront}
          onOpenPartnerPreview={(partner) => {
            setPreviewPartner(partner);
            setView('partner');
          }}
          onBackToStore={() => setView('storefront')}
        />
      )}

      <SideMenuDrawer
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        lang={lang}
        onToggleLang={setLang}
        onNavigateView={setView}
        onScrollTo={handleScrollTo}
      />

      <CartCheckoutDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        items={cart}
        lang={lang}
        config={config}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onClearCart={() => setCart([])}
      />

      <OfflineIndicator lang={lang} />
    </ErrorBoundary>
  );
}
