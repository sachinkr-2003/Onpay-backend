const RECHARGE_OPERATORS = ['Jio', 'Airtel', 'Vi', 'BSNL'];
const RECHARGE_CIRCLES = ['Delhi NCR', 'Mumbai', 'Maharashtra & Goa', 'Karnataka', 'UP East', 'Tamil Nadu'];

const RECHARGE_PLANS = [
  { id: 'pln_199', amount: 199, validity: '14 Days', data: '1.5 GB/day', description: 'Unlimited Calls + 100 SMS/day', category: 'Popular' },
  { id: 'pln_299', amount: 299, validity: '28 Days', data: '1.5 GB/day', description: 'Unlimited 5G Data + OTT Access', category: 'Popular' },
  { id: 'pln_349', amount: 349, validity: '28 Days', data: '2 GB/day', description: 'True 5G Unlimited + OTT Pack', category: '5G Plans' },
  { id: 'pln_666', amount: 666, validity: '84 Days', data: '1.5 GB/day', description: 'Unlimited Calls + Free Roaming', category: 'Popular' },
  { id: 'pln_899', amount: 899, validity: '90 Days', data: '2 GB/day + 20 GB', description: 'True 5G Unlimited + 20 GB Extra', category: '5G Plans' },
  { id: 'pln_19', amount: 19, validity: '1 Day', data: '1 GB', description: 'High Speed Data Booster Pack', category: 'Data' },
  { id: 'pln_49', amount: 49, validity: '1 Day', data: 'Unlimited', description: 'Cricket & Streaming Data Pass', category: 'Data' },
  { id: 'pln_2999', amount: 2999, validity: '365 Days', data: '2.5 GB/day', description: 'Annual True 5G + Prime Lite', category: 'Annual' },
];

const BILL_PROVIDERS = {
  dth: {
    title: 'DTH Recharge',
    fieldLabel: 'Subscriber ID / Registered Mobile',
    sampleAmount: 349,
    providers: ['Tata Play', 'Airtel Digital TV', 'Dish TV', 'Sun Direct'],
  },
  electricity: {
    title: 'Electricity Bill',
    fieldLabel: 'CA / Consumer Number',
    sampleAmount: 1240,
    providers: ['BSES Rajdhani Power', 'Tata Power Delhi', 'Adani Electricity', 'BESCOM'],
  },
  water: {
    title: 'Water Bill',
    fieldLabel: 'K Number / Consumer ID',
    sampleAmount: 420,
    providers: ['Delhi Jal Board', 'BMC Water', 'BWSSB', 'HMWSSB'],
  },
  fastag: {
    title: 'FASTag Recharge',
    fieldLabel: 'Vehicle Registration Number',
    sampleAmount: 500,
    providers: ['HDFC Bank FASTag', 'ICICI Bank FASTag', 'SBI FASTag', 'Paytm / NHAI'],
  },
  gas: {
    title: 'Piped Gas Bill',
    fieldLabel: 'BP Number',
    sampleAmount: 680,
    providers: ['IGL (Indraprastha Gas)', 'Mahanagar Gas', 'Adani Total Gas'],
  },
  broadband: {
    title: 'Broadband & Fiber',
    fieldLabel: 'Account / Landline ID',
    sampleAmount: 799,
    providers: ['Airtel Xstream Fiber', 'JioFiber', 'ACT Fibernet', 'BSNL'],
  },
};

const GIFT_CARD_BRANDS = [
  { id: 'amazon', brand: 'Amazon Pay', offer: 'Flat 2% Cashback', amounts: [250, 500, 1000, 2000, 5000] },
  { id: 'flipkart', brand: 'Flipkart', offer: 'Instant 3% Off', amounts: [250, 500, 1000, 2000, 5000] },
  { id: 'zomato', brand: 'Zomato', offer: 'Flat 5% Off', amounts: [250, 500, 1000, 2000] },
  { id: 'swiggy', brand: 'Swiggy', offer: 'Flat 4% Off', amounts: [250, 500, 1000, 2000] },
  { id: 'bookmyshow', brand: 'BookMyShow', offer: 'Up to ₹100 Off', amounts: [250, 500, 1000] },
  { id: 'uber', brand: 'Uber', offer: 'Instant Voucher', amounts: [250, 500, 1000, 2000] },
];

const INSURANCE_PLANS = [
  { id: 'ins_bike', name: 'Bike Insurance', subtitle: 'Comprehensive cover starting ₹499/yr', amount: 499, highlight: 'Zero paperwork • Instant policy' },
  { id: 'ins_car', name: 'Car Insurance', subtitle: 'Zero-dep & roadside assistance', amount: 2499, highlight: '6,500+ cashless garages' },
  { id: 'ins_health', name: 'Health Shield', subtitle: '₹5 Lakh family floater coverage', amount: 999, highlight: 'Tax benefits u/s 80D' },
  { id: 'ins_life', name: 'Term Life Cover', subtitle: '₹1 Crore life cover protection', amount: 799, highlight: '99.2% claim settlement' },
];

const PLUS_PLANS = [
  { id: 'monthly', name: 'OnePay Plus Monthly', price: 99, durationDays: 30, badge: 'Starter' },
  { id: 'annual', name: 'OnePay Plus Annual', price: 799, durationDays: 365, badge: 'Best Value • Save 33%' },
];

const SUPPORTED_BANKS = [
  { name: 'HDFC Bank', ifscPrefix: 'HDFC', accentColorHex: '#004C8F' },
  { name: 'State Bank of India', ifscPrefix: 'SBIN', accentColorHex: '#1A6AC9' },
  { name: 'ICICI Bank', ifscPrefix: 'ICIC', accentColorHex: '#B02A30' },
  { name: 'Axis Bank', ifscPrefix: 'UTIB', accentColorHex: '#97144D' },
  { name: 'Kotak Mahindra Bank', ifscPrefix: 'KKBK', accentColorHex: '#ED1C24' },
  { name: 'Punjab National Bank', ifscPrefix: 'PUNB', accentColorHex: '#A20C33' },
];

const SERVICE_CATALOG = [
  {
    category: 'Recharges & Telecom',
    items: [
      { key: 'mobile_recharge', name: 'Mobile Recharge', route: '/services/recharge' },
      { key: 'dth', name: 'DTH Recharge', route: '/services/bills/pay?category=dth' },
      { key: 'broadband', name: 'Broadband', route: '/services/bills/pay?category=broadband' },
    ],
  },
  {
    category: 'Household Utilities',
    items: [
      { key: 'electricity', name: 'Electricity', route: '/services/bills/pay?category=electricity' },
      { key: 'water', name: 'Water Bill', route: '/services/bills/pay?category=water' },
      { key: 'gas', name: 'Piped Gas', route: '/services/bills/pay?category=gas' },
    ],
  },
  {
    category: 'Transit, Vouchers & Protection',
    items: [
      { key: 'fastag', name: 'FASTag', route: '/services/bills/pay?category=fastag' },
      { key: 'gift_cards', name: 'Gift Cards', route: '/services/gift-cards' },
      { key: 'insurance', name: 'Insurance', route: '/services/insurance/plans' },
    ],
  },
];

module.exports = {
  RECHARGE_OPERATORS,
  RECHARGE_CIRCLES,
  RECHARGE_PLANS,
  BILL_PROVIDERS,
  GIFT_CARD_BRANDS,
  INSURANCE_PLANS,
  PLUS_PLANS,
  SUPPORTED_BANKS,
  SERVICE_CATALOG,
};
