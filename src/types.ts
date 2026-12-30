export type Language = 'en' | 'ml';

export type ThemeId =
  | 'classic'
  | 'ramadan_eid'
  | 'kerala_piravi'
  | 'monsoon'
  | 'mega_sale'
  | 'custom';

export type BottleSize = '100ml' | '200ml';

export type PartnerType = 'dealer' | 'shop' | 'home_reseller';
export type PriceTier = 'dealer' | 'shop';
export type PaymentMode = 'cash' | 'credit' | 'sale_or_return';
export type CheckoutMethod = 'whatsapp' | 'upi' | 'cod';
export type OrderStatus = 'pending' | 'confirmed' | 'dispatched' | 'delivered' | 'cancelled';

export interface StoreConfig {
  brandName: string;
  activeTheme: ThemeId;
  customOfferEn: string;
  customOfferMl: string;
  bannerEnabled: boolean;
  whatsappOnly: boolean;
  upiEnabled: boolean;
  codEnabled: boolean;
  upiId: string;
  gpayNumber: string;
  whatsappNumber: string;
  logoUrl: string;
  bulkPhotoUrl: string;
  updatedAt?: unknown;
}

export interface ProductItem {
  id: string;
  nameEn: string;
  nameMl: string;
  taglineEn: string;
  taglineMl: string;
  ingredients: string;
  usageEn: string;
  usageMl: string;
  imageUrl: string;
  dealerRate100: number;
  shopRate100: number;
  mrp100: number;
  dealerRate200: number;
  shopRate200: number;
  mrp200: number;
  godownStock100: number;
  godownStock200: number;
  isCombo: boolean;
  active: boolean;
  sortOrder: number;
  updatedAt?: unknown;
}

export interface ProductCostEntry {
  mfgCost100: number;
  mfgCost200: number;
}

export interface AdminSecrets {
  adBufferPerBottle: number;
  costs: Record<string, ProductCostEntry>;
  updatedAt?: unknown;
}

export interface MediaAsset {
  slot: string;
  dataUrl: string;
  label?: string;
  updatedByAdmin?: string;
  updatedAt?: unknown;
}

export interface CartItem {
  productId: string;
  nameEn: string;
  nameMl: string;
  size: BottleSize;
  unitPrice: number;
  qty: number;
  imageUrl: string;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  customerName: string;
  phone: string;
  address: string;
  pincode?: string;
  items: Array<{
    productId: string;
    nameEn: string;
    size: BottleSize;
    qty: number;
    unitPrice: number;
  }>;
  totalAmount: number;
  totalUnits: number;
  paymentMethod: CheckoutMethod;
  status: OrderStatus;
  channel: 'direct';
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ReviewRecord {
  id: string;
  productId: string;
  productName?: string;
  customerName: string;
  location?: string;
  rating: number;
  comment: string;
  approved: boolean;
  featured: boolean;
  createdAt?: unknown;
}

export interface AdminAccount {
  id: 'admin_1' | 'admin_2' | 'admin_3';
  slot: 1 | 2 | 3;
  name: string;
  email: string;
  pinHash: string;
  role: 'admin';
  active: boolean;
  updatedAt?: unknown;
}

export interface PartnerRecord {
  id: string;
  code: string;
  name: string;
  phone: string;
  type: PartnerType;
  priceTier: PriceTier;
  location: string;
  linkedEmail: string;
  pinHash: string;
  active: boolean;
  stock100: Record<string, number>;
  stock200: Record<string, number>;
  saleOrReturnStock100: Record<string, number>;
  saleOrReturnStock200: Record<string, number>;
  totalTakenValue: number;
  totalPaid: number;
  pendingDue: number;
  totalSoldUnits: number;
  totalProfitEarned: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DispatchRecord {
  id: string;
  partnerId: string;
  partnerName: string;
  items: Array<{
    productId: string;
    productName: string;
    size: BottleSize;
    qty: number;
    unitRate: number;
  }>;
  paymentMode: PaymentMode;
  totalValue: number;
  amountPaidNow: number;
  pendingAdded: number;
  adminSlot: 1 | 2 | 3;
  adminName: string;
  notes?: string;
  createdAt?: unknown;
}

export interface PartnerSaleRecord {
  id: string;
  partnerId: string;
  partnerName: string;
  partnerType: PartnerType;
  linkedEmail?: string;
  productId: string;
  productName: string;
  size: BottleSize;
  qty: number;
  unitRate: number;
  mrp: number;
  partnerProfit: number;
  saleMode: 'standard' | 'sale_or_return';
  pendingAdded: number;
  createdAt?: unknown;
}

export interface PartnerPaymentRecord {
  id: string;
  partnerId: string;
  partnerName: string;
  linkedEmail?: string;
  amount: number;
  method: 'cash' | 'upi' | 'bank';
  adminSlot: 1 | 2 | 3;
  adminName: string;
  notes?: string;
  createdAt?: unknown;
}

export interface RestockRequestRecord {
  id: string;
  partnerId: string;
  partnerName: string;
  linkedEmail?: string;
  phone: string;
  message: string;
  status: 'pending' | 'fulfilled' | 'dismissed';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ExpenseRecord {
  id: string;
  title: string;
  category: 'packaging' | 'delivery' | 'marketing' | 'manufacturing' | 'other';
  amount: number;
  date: string;
  notes?: string;
  adminSlot: 1 | 2 | 3;
  adminName: string;
  createdAt?: unknown;
}

export interface AuditLogRecord {
  id: string;
  adminSlot: 1 | 2 | 3;
  adminName: string;
  action: string;
  entity: string;
  details: string;
  createdAt?: unknown;
}

export type ActiveView = 'storefront' | 'partner' | 'admin';
