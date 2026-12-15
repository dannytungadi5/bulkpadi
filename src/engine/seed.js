// Demo data. Household names are fictional. Retail benchmarks come from public
// Nigerian market reporting (Nov–Dec 2026); the wholesale tiers are illustrative
// discounts, not a supplier quote. See README.md for sources.

const HOUSEHOLDS = [
  { id: 'amaka', name: 'Amaka', initials: 'AM', hue: 34 },
  { id: 'tunde', name: 'Tunde', initials: 'TU', hue: 150 },
  { id: 'ngozi', name: 'Ngozi', initials: 'NG', hue: 268 },
  { id: 'bola', name: 'Bola', initials: 'BO', hue: 12 },
  { id: 'chidi', name: 'Chidi', initials: 'CH', hue: 196 },
  { id: 'yemi', name: 'Yemi', initials: 'YE', hue: 92 },
];

const CAPS = {
  rice: { amaka: 60000, tunde: 60000, ngozi: 54000, bola: 60000, chidi: 58000, yemi: 58000 },
  beans: { amaka: 66000, tunde: 66000, ngozi: 61000, bola: 66000, chidi: 62000, yemi: 62000 },
  garri: { amaka: 19500, tunde: 19500, ngozi: 18000, bola: 19500, chidi: 18500, yemi: 18500 },
};

function householdsFor(lotId) {
  return HOUSEHOLDS.map((h) => ({
    ...h,
    qty: 0,
    status: 'active',
    capPerUnit: CAPS[lotId][h.id],
    baseCap: CAPS[lotId][h.id],
  }));
}

function makeLot(config) {
  return {
    ...config,
    members: householdsFor(config.id),
    lock: null,
    bills: [],
    activity: [],
    group: [],
    seq: 0,
    autoLock: true,
    updatedAt: null,
  };
}

export const LOTS = [
  makeLot({
    id: 'rice',
    name: 'Rice',
    detail: '50 kg bag',
    unit: 'bag',
    emoji: '🌾',
    targetQty: 8,
    retailUnitPrice: 62000,
    retailNote: 'One bag alone, market retail',
    retailSource: 'Public Nigerian market reports, Nov–Dec 2026',
    retailMedian: 58000,
    retailMedianNote: 'median for a 50 kg bag across 13 markets, early December 2026',
    retailRange: { min: 40000, max: 85000 },
    sources: [
      {
        label: 'Rice, beans and garri 50 kg prices, Nigerian markets, Nov–Dec 2026',
        href: 'https://www.legit.ng/business-economy/industry/1745209-rice-prices-surge-christmas-nigerian-dealers-raise-rates-50kg-bag-hits-n110000/',
      },
      {
        label: 'Median 50 kg rice price across 13 markets',
        href: 'https://arketdata.com/prices/nigerian-rice',
      },
      {
        label: 'Market checks on staples in Abuja and Lugbe, November 2026',
        href: 'https://thecabal.ng/food-prices-defy-inflation-relief-as-yuletide-2027-elections-approach/',
      },
    ],
    tiers: [
      { qty: 1, price: 62000 },
      { qty: 4, price: 58500 },
      { qty: 8, price: 55000 },
      { qty: 10, price: 52500 },
    ],
    groupName: 'Oja Street',
  }),
  makeLot({
    id: 'beans',
    name: 'Beans',
    detail: '50 kg bag, Oloyin',
    unit: 'bag',
    emoji: '🫘',
    targetQty: 6,
    retailUnitPrice: 68000,
    retailNote: 'One bag alone, market retail',
    retailSource: 'Public Nigerian market reports, Nov 2026',
    retailMedian: 67500,
    retailMedianNote: 'Lugbe market check, 25 November 2026',
    sources: [
      {
        label: 'Rice, beans and garri 50 kg prices, Nigerian markets, Nov–Dec 2026',
        href: 'https://www.legit.ng/business-economy/industry/1745209-rice-prices-surge-christmas-nigerian-dealers-raise-rates-50kg-bag-hits-n110000/',
      },
      {
        label: 'Market checks on staples in Abuja and Lugbe, November 2026',
        href: 'https://thecabal.ng/food-prices-defy-inflation-relief-as-yuletide-2027-elections-approach/',
      },
    ],
    tiers: [
      { qty: 1, price: 68000 },
      { qty: 4, price: 64000 },
      { qty: 6, price: 60000 },
      { qty: 8, price: 57000 },
    ],
    groupName: 'Oja Street',
  }),
  makeLot({
    id: 'garri',
    name: 'Garri',
    detail: '50 kg bag, white',
    unit: 'bag',
    emoji: '🥣',
    targetQty: 8,
    retailUnitPrice: 20000,
    retailNote: 'One bag alone, market retail',
    retailSource: 'Public Nigerian market reports, Nov 2026',
    retailMedian: 20000,
    retailMedianNote: 'Lugbe market check, 25 November 2026',
    sources: [
      {
        label: 'Rice, beans and garri 50 kg prices, Nigerian markets, Nov–Dec 2026',
        href: 'https://www.legit.ng/business-economy/industry/1745209-rice-prices-surge-christmas-nigerian-dealers-raise-rates-50kg-bag-hits-n110000/',
      },
      {
        label: 'Market checks on staples in Abuja and Lugbe, November 2026',
        href: 'https://thecabal.ng/food-prices-defy-inflation-relief-as-yuletide-2027-elections-approach/',
      },
    ],
    tiers: [
      { qty: 1, price: 20000 },
      { qty: 4, price: 19000 },
      { qty: 8, price: 17500 },
      { qty: 12, price: 16500 },
    ],
    groupName: 'Oja Street',
  }),
];

// Scripted demo beats, one per click of "Run demo". Each step is a real action
// against the engine, not a recorded animation.
export const DEMO_SCRIPT = [
  { memberId: 'amaka', qty: 2, note: 'Amaka orders 2 bags. First price step.' },
  { memberId: 'tunde', qty: 2, note: 'Tunde joins. 4 bags together.' },
  { memberId: 'ngozi', qty: 2, note: 'Ngozi joins with a hard cap of ₦54,000.' },
  { memberId: 'bola', qty: 2, note: 'Bola joins. Target full — but one cap is not met.' },
  { cancel: 'bola', note: 'Bola pulls out before lock. Price climbs back.' },
  { memberId: 'chidi', qty: 2, note: 'Chidi joins. Target full again, cap still short.' },
  { memberId: 'yemi', qty: 2, note: 'Yemi joins. 10 bags hits the next price break — lock.' },
];
