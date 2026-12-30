import { AdminSecrets, ProductItem, StoreConfig, ThemeId } from '../types';

export const BRAND_INFO = {
  name: 'ZERO PEST',
  fullName: 'Zero Pest Kerala',
  address: '#6A, Madhur, Kasaragod, Kerala - 671 124',
  phoneDisplay: '+91 70341 32343',
  whatsappDigits: '917034132343',
  instagram: '@zeropest.kerala',
  instagramUrl: 'https://instagram.com/zeropest.kerala',
  email: 'zeropest.kerala@gmail.com',
  website: 'www.zeropest.kerala.com',
  manufacturer: 'Hyginius Hygiene Care, Morayur, Malappuram, Kerala - 673 642',
  mfgLicense: 'KLMSME-2940/2025',
  ownerBootstrapEmail: 'sajjadsajju2626@gmail.com',
  adBufferPerBottle: 2.5,
};

export const GENERATED_IMAGES = {
  hero: '/src/assets/images/hero_botanical_showcase_1798637784368.jpg',
  fly: '/src/assets/images/product_fly_remover_1798637784651.jpg',
  cockroach: '/src/assets/images/product_cockroach_remover_1798637783911.jpg',
  termite: '/src/assets/images/product_termite_remover_1798637786137.jpg',
  ant: '/src/assets/images/product_ant_remover_1798637791947.jpg',
  combo: '/src/assets/images/product_combo_bulk_1798637785144.jpg',
};

export const TRUST_BADGES = [
  { en: 'Lab Tested', ml: 'ലാബ് പരിശോധിച്ചത്' },
  { en: '100% Allergen Free', ml: '100% അലർജി വിമുക്തം' },
  { en: 'Ready to Use', ml: 'നേരിട്ട് ഉപയോഗിക്കാം' },
  { en: 'Fast Acting Formula', ml: 'വേഗത്തിലുള്ള ഫലം' },
  { en: '100% Satisfaction Guaranteed', ml: '100% സംതൃപ്തി ഉറപ്പ്' },
  { en: 'Made in India', ml: 'മെയ്ഡ് ഇൻ ഇന്ത്യ' },
  { en: 'Best Before 24 Months', ml: '24 മാസം കാലാവധി' },
];

export const DEFAULT_STORE_CONFIG: StoreConfig = {
  brandName: 'ZERO PEST',
  activeTheme: 'classic',
  customOfferEn: 'Free guidance & direct WhatsApp ordering across Kerala · Lab-tested organic protection',
  customOfferMl: 'കേരളത്തിലുടനീളം നേരിട്ട് വാട്ട്‌സ്ആപ്പ് ഓർഡർ സൗകര്യം · ലാബ് പരിശോധിച്ച പ്രകൃതിദത്ത സംരക്ഷണം',
  bannerEnabled: true,
  whatsappOnly: true,
  upiEnabled: false,
  codEnabled: false,
  upiId: 'zeropest.kerala@okaxis',
  gpayNumber: '+91 70341 32343',
  whatsappNumber: '917034132343',
  logoUrl: '',
  bulkPhotoUrl: GENERATED_IMAGES.combo,
};

export const DEFAULT_PRODUCTS: ProductItem[] = [
  {
    id: 'fly_remover',
    nameEn: 'Fly Remover',
    nameMl: 'ഈച്ച',
    taglineEn: 'Fast botanical control for houseflies and kitchen moths.',
    taglineMl: 'ഈച്ചകളെയും അടുക്കളയിലെ ശലഭങ്ങളെയും മിനിറ്റുകൾക്കുള്ളിൽ അകറ്റുന്നു.',
    ingredients:
      'Hemidesmus indicus, Glycyrrhiza glabra, Withania somnifera, Persea macrantha, Natrum Sulphuricum, Food Colour, Water.',
    usageEn:
      'Shake well and spray directly over areas prevalent with moths and houseflies. Results seen within minutes. NB: Avoid wet surfaces or chemical-exposed areas.',
    usageMl:
      'നന്നായി കുലുക്കി ഈച്ചകളും ശലഭങ്ങളും കാണുന്ന ഭാഗങ്ങളിൽ നേരിട്ട് സ്പ്രേ ചെയ്യുക. മിനിറ്റുകൾക്കുള്ളിൽ ഫലം ലഭിക്കും. ശ്രദ്ധിക്കുക: നനഞ്ഞ പ്രതലങ്ങളും രാസവസ്തുക്കൾ പുരണ്ട ഭാഗങ്ങളും ഒഴിവാക്കുക.',
    imageUrl: GENERATED_IMAGES.fly,
    dealerRate100: 72.6,
    shopRate100: 82.5,
    mrp100: 110,
    dealerRate200: 103.85,
    shopRate200: 118.01,
    mrp200: 165,
    godownStock100: 150,
    godownStock200: 120,
    isCombo: false,
    active: true,
    sortOrder: 1,
  },
  {
    id: 'cockroach_remover',
    nameEn: 'Cockroach Remover',
    nameMl: 'കൂറ',
    taglineEn: 'Deep corner protection with neem, betel leaf, and camphor basil.',
    taglineMl: 'വേപ്പ്, വെറ്റില, തുളസി സത്തുകളാൽ കൂറകൾക്ക് ഉത്തമ പരിഹാരം.',
    ingredients:
      'Allium sativum, Piper betle, Azadirachta indica, Ocimum kilimandscharicum, Aegle marmelos, Food Colour, Water, Sugar.',
    usageEn:
      'Shake well and spray into corners, hidden areas, or around waste outlets. NB: Best sprayed at night; avoid wet surfaces or chemical-exposed areas.',
    usageMl:
      'നന്നായി കുലുക്കി മൂലകളിലും മറഞ്ഞിരിക്കുന്ന ഇടങ്ങളിലും മാലിന്യക്കുഴലുകൾക്ക് ചുറ്റും സ്പ്രേ ചെയ്യുക. ശ്രദ്ധിക്കുക: രാത്രിയിൽ ഉപയോഗിക്കുന്നതാണ് കൂടുതൽ ഉത്തമം; നനഞ്ഞ പ്രതലങ്ങൾ ഒഴിവാക്കുക.',
    imageUrl: GENERATED_IMAGES.cockroach,
    dealerRate100: 75.9,
    shopRate100: 86.25,
    mrp100: 115,
    dealerRate200: 110.46,
    shopRate200: 125.52,
    mrp200: 175,
    godownStock100: 150,
    godownStock200: 120,
    isCombo: false,
    active: true,
    sortOrder: 2,
  },
  {
    id: 'termite_remover',
    nameEn: 'Termite Remover',
    nameMl: 'ചിതൽ',
    taglineEn: 'Targeted herbal shield for wood, furniture, and termite nests.',
    taglineMl: 'തടി, ഫർണിച്ചർ, ചിതൽ കൂടുകൾ എന്നിവയ്ക്കായി ശക്തമായ പ്രകൃതിദത്ത സംരക്ഷണം.',
    ingredients:
      'Carteria lacca, Tectona grandis, Piper longum, Coscinium fenestratum, Azadirachta indica, Ferula foetida, Hydnocarpus pentandra, Water.',
    usageEn:
      'Shake well and spray directly over termites or their nests. Results seen within 24 hours. NB: Avoid wet surfaces or chemical-exposed areas.',
    usageMl:
      'നന്നായി കുലുക്കി ചിതലുകളിലോ അവയുടെ കൂടുകളിലോ നേരിട്ട് സ്പ്രേ ചെയ്യുക. 24 മണിക്കൂറിനുള്ളിൽ ഫലം കാണാം. ശ്രദ്ധിക്കുക: നനഞ്ഞ പ്രതലങ്ങളും രാസവസ്തുക്കൾ പുരണ്ട ഭാഗങ്ങളും ഒഴിവാക്കുക.',
    imageUrl: GENERATED_IMAGES.termite,
    dealerRate100: 79.2,
    shopRate100: 90.0,
    mrp100: 120,
    dealerRate200: 117.06,
    shopRate200: 133.02,
    mrp200: 180,
    godownStock100: 140,
    godownStock200: 100,
    isCombo: false,
    active: true,
    sortOrder: 3,
  },
  {
    id: 'ant_remover',
    nameEn: 'Ant Remover',
    nameMl: 'ഉറുമ്പ്',
    taglineEn: 'Refreshing mint, ginger, and guava botanical defense for ants.',
    taglineMl: 'പുതിന, ഇഞ്ചി, പേരയില എന്നിവയാൽ ഉറുമ്പുകളെ സുരക്ഷിതമായി അകറ്റുന്നു.',
    ingredients:
      'Psidium guajava, Zingiber officinale, Sodium Chloride, Mentha arvensis, Murraya koenigii, Withania somnifera, Food Colour, Water.',
    usageEn:
      'Shake well and spray directly over areas infested with ants or nests. Results seen within 3–4 hours. NB: Avoid wet surfaces or chemical-exposed areas.',
    usageMl:
      'നന്നായി കുലുക്കി ഉറുമ്പുകളും കൂടുകളും ഉള്ള സ്ഥലങ്ങളിൽ നേരിട്ട് സ്പ്രേ ചെയ്യുക. 3–4 മണിക്കൂറിനുള്ളിൽ ഫലം കാണാം. ശ്രദ്ധിക്കുക: നനഞ്ഞ പ്രതലങ്ങളും രാസവസ്തുക്കൾ പുരണ്ട ഭാഗങ്ങളും ഒഴിവാക്കുക.',
    imageUrl: GENERATED_IMAGES.ant,
    dealerRate100: 85.8,
    shopRate100: 97.5,
    mrp100: 130,
    dealerRate200: 130.26,
    shopRate200: 148.02,
    mrp200: 195,
    godownStock100: 160,
    godownStock200: 110,
    isCombo: false,
    active: true,
    sortOrder: 4,
  },
  {
    id: 'combo_pack',
    nameEn: '4-in-1 Home Protection Combo',
    nameMl: '4-ഇൻ-1 സമ്പൂർണ്ണ സംരക്ഷണ കോംബോ',
    taglineEn: 'Complete set: Fly, Cockroach, Termite & Ant Removers together.',
    taglineMl: 'ഈച്ച, കൂറ, ചിതൽ, ഉറുമ്പ് റിമൂവറുകൾ എല്ലാം ഒരുമിച്ച് ഒരു പാക്കിൽ.',
    ingredients: 'Includes 1 bottle each of Fly Remover, Cockroach Remover, Termite Remover, and Ant Remover.',
    usageEn:
      'Follow individual bottle directions. Shake well before spraying. Keep surfaces dry and avoid chemical-exposed areas.',
    usageMl:
      'ഓരോ കുപ്പിയിലെയും നിർദ്ദേശങ്ങൾ പാലിച്ച് നന്നായി കുലുക്കി സ്പ്രേ ചെയ്യുക. നനഞ്ഞ പ്രതലങ്ങൾ ഒഴിവാക്കുക.',
    imageUrl: GENERATED_IMAGES.combo,
    dealerRate100: 313.5,
    shopRate100: 356.25,
    mrp100: 475,
    dealerRate200: 461.63,
    shopRate200: 524.57,
    mrp200: 715,
    godownStock100: 50,
    godownStock200: 40,
    isCombo: true,
    active: true,
    sortOrder: 5,
  },
];

// Strictly Admin-Only Manufacturing Costs (each includes ₹2.50/bottle Marketing & Ad Buffer)
export const DEFAULT_ADMIN_SECRETS: AdminSecrets = {
  adBufferPerBottle: 2.5,
  costs: {
    fly_remover: { mfgCost100: 44.01, mfgCost200: 46.67 },
    cockroach_remover: { mfgCost100: 46.14, mfgCost200: 50.94 },
    termite_remover: { mfgCost100: 46.54, mfgCost200: 51.74 },
    ant_remover: { mfgCost100: 55.34, mfgCost200: 69.34 },
    combo_pack: { mfgCost100: 192.03, mfgCost200: 218.69 },
  },
};

export interface ThemeMeta {
  id: ThemeId;
  labelEn: string;
  labelMl: string;
  descEn: string;
  bannerEn: string;
  bannerMl: string;
  swatchPrimary: string;
  swatchAccent: string;
}

// STRICT EXCLUSION APPLIED: No Onam, Vishu, Christmas, or non-Islamic religious festival themes.
export const SEASONAL_THEMES: ThemeMeta[] = [
  {
    id: 'classic',
    labelEn: 'Default Classic',
    labelMl: 'ക്ലാസിക്',
    descEn: 'Year-round luxury ivory, herbal green & antique gold',
    bannerEn: 'Direct WhatsApp Ordering across Kerala · Lab-Tested Botanical Protection',
    bannerMl: 'കേരളത്തിലുടനീളം വാട്ട്‌സ്ആപ്പ് ഓർഡർ സൗകര്യം · ലാബ് പരിശോധിച്ച പ്രകൃതിദത്ത സംരക്ഷണം',
    swatchPrimary: '#143326',
    swatchAccent: '#B69352',
  },
  {
    id: 'ramadan_eid',
    labelEn: 'Ramadan & Eid',
    labelMl: 'റമദാൻ & ഈദ്',
    descEn: 'Ramadan Kareem / Eid Mubarak greetings & festive combo offers',
    bannerEn: 'Ramadan Kareem & Eid Mubarak · Special 4-in-1 Home Protection Combo Offers',
    bannerMl: 'റമദാൻ കരീം & ഈദ് മുബാറക് · പ്രത്യേക 4-ഇൻ-1 ഹോം പ്രൊട്ടക്ഷൻ കോംബോ ഓഫറുകൾ',
    swatchPrimary: '#0F382E',
    swatchAccent: '#C59B3F',
  },
  {
    id: 'kerala_piravi',
    labelEn: 'Kerala Piravi',
    labelMl: 'കേരളപ്പിറവി',
    descEn: 'Natural Kerala celebration & regional home-care specials',
    bannerEn: 'Kerala Piravi Greetings · Celebrate Pure, Allergen-Free Kerala Homes',
    bannerMl: 'കേരളപ്പിറവി ആശംസകൾ · ശുദ്ധവും അലർജി വിമുക്തവുമായ കേരളീയ ഭവനങ്ങൾക്കായി',
    swatchPrimary: '#18422C',
    swatchAccent: '#C29635',
  },
  {
    id: 'monsoon',
    labelEn: 'Monsoon Protection',
    labelMl: 'മഴക്കാല സംരക്ഷണം',
    descEn: 'Rainy season pest-control care for ants, flies & termites',
    bannerEn: 'Monsoon Home Shield · Fast-Acting Botanical Protection Against Rainy Season Pests',
    bannerMl: 'മഴക്കാല സുരക്ഷ · ഈച്ച, ഉറുമ്പ്, ചിതൽ എന്നിവയിൽ നിന്ന് വേഗത്തിലുള്ള സംരക്ഷണം',
    swatchPrimary: '#1A3A3A',
    swatchAccent: '#6A8B82',
  },
  {
    id: 'mega_sale',
    labelEn: 'Mega Sale / Flash Offer',
    labelMl: 'മെഗാ സെയിൽ ഓഫർ',
    descEn: 'Pure seasonal discount banners with zero religious greetings',
    bannerEn: 'Seasonal Flash Offer · Save on 200 ml Packs & 4-in-1 Home Protection Combos',
    bannerMl: 'സീസണൽ ഫ്ലാഷ് ഓഫർ · 200 ml പാക്കുകളിലും കോംബോ പാക്കുകളിലും പ്രത്യേക ലാഭം',
    swatchPrimary: '#1B2A24',
    swatchAccent: '#A65A38',
  },
  {
    id: 'custom',
    labelEn: 'Custom Offer Strip',
    labelMl: 'കസ്റ്റം ഓഫർ',
    descEn: 'Display your own custom English & Malayalam offer text',
    bannerEn: 'Special Offer — Edit your message in Admin Settings',
    bannerMl: 'പ്രത്യേക ഓഫർ — അഡ്മിൻ സെറ്റിംഗ്സിൽ മാറ്റാം',
    swatchPrimary: '#143326',
    swatchAccent: '#B69352',
  },
];

export function formatINR(amount: number): string {
  return `₹${amount.toLocaleString('en-IN', {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function generateOrderNumber(): string {
  const year = new Date().getFullYear();
  const num = Math.floor(1000 + Math.random() * 9000);
  return `ZP-${year}-${num}`;
}
