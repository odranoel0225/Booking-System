import type {
  AgreementOwner,
  AgreementTerm,
  Booking,
  CategoryRatesMap,
  ExpenseCategory,
  HeroBannerConfig,
  HeroBannerFont,
  PaymentPeriod,
  SampleImageKey,
  ServiceFees,
  Vehicle,
  VehicleCategory,
  WorkspaceState,
} from './types';
import { createDecember2026Bookings } from './decemberBookings';

export const BUSINESS_PROFILE = {
  name: 'RJEY Car Rental Services',
  tagline: 'Affordable, Reliable & Clean — Your Perfect Ride Awaits!',
  phone: '0924 101 5589',
  tel: '+639241015589',
  address: 'Bliss Home, Mayao Crossing, Lucena City, 4301',
  placeId: 'ChIJiwvX4wlLvTMRJwYamN3xvdI',
  publicBookingUrl: 'https://red-fleet-bookings.cherose-figuerra.chatgpt.site',
  dagpsPortalUrl: 'https://www.dagps.net',
  services: 'Self-drive · With driver · Pick up · Delivery',
  benefits: [
    'DTI and BIR registered',
    'Clean & well-maintained vehicles',
    'Trusted by repeat clients and referrals',
    'RFID ready',
    'Reliable customer service',
  ],
  uses: [
    'Business trips',
    'Staycations',
    'Daily transportation',
    'Airport pickups',
  ],
};

export const BUSINESS_MAPS_URL = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
  `${BUSINESS_PROFILE.name}, ${BUSINESS_PROFILE.address}, Quezon, Philippines`
)}&query_place_id=${BUSINESS_PROFILE.placeId}`;

export const BUSINESS_DIRECTIONS_URL = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
  `${BUSINESS_PROFILE.name}, ${BUSINESS_PROFILE.address}, Quezon, Philippines`
)}&destination_place_id=${BUSINESS_PROFILE.placeId}`;

export const BUSINESS_MAP_EMBED_URL = `https://maps.google.com/maps?q=${encodeURIComponent(
  `${BUSINESS_PROFILE.name}, ${BUSINESS_PROFILE.address}, Quezon, Philippines`
)}&z=16&output=embed`;

export const HERO_SHOWROOM_IMAGE_SRC =
  '/src/assets/images/hero_showroom_six_vehicles_1797997687421.jpg';

export const HERO_RENTAL_IMAGE_SRC =
  '/src/assets/images/hero_rental_car_1797977359873.jpg';

export const HERO_BANNER_PRESETS: Record<
  'showroom' | 'coastal',
  { src: string; label: string; alt: string }
> = {
  showroom: {
    src: HERO_SHOWROOM_IMAGE_SRC,
    label: 'Showroom lineup (6 vehicles)',
    alt: 'RJEY showroom lineup featuring Toyota Veloz, Toyota Vios, Kia Sonet, flat-nose Hiace Commuter, Mitsubishi Xpander GLX, and 2027 two-tone Mitsubishi Xpander Cross',
  },
  coastal: {
    src: HERO_RENTAL_IMAGE_SRC,
    label: 'Coastal highway',
    alt: 'Silver MPV cruising coastal highway in Quezon province at golden hour',
  },
};

export const HERO_BANNER_FONTS: Record<
  HeroBannerFont,
  { label: string; family: string; uppercase?: boolean }
> = {
  jakarta: {
    label: 'Plus Jakarta Sans (Modern)',
    family: '"Plus Jakarta Sans", system-ui, sans-serif',
  },
  montserrat: {
    label: 'Montserrat (Bold Promo)',
    family: '"Montserrat", system-ui, sans-serif',
  },
  poppins: {
    label: 'Poppins (Clean Rounded)',
    family: '"Poppins", system-ui, sans-serif',
  },
  playfair: {
    label: 'Playfair Display (Elegant Serif)',
    family: '"Playfair Display", Georgia, serif',
  },
  bebas: {
    label: 'Bebas Neue (Condensed Poster)',
    family: '"Bebas Neue", Impact, sans-serif',
    uppercase: true,
  },
};

export const DEFAULT_HERO_BANNER: HeroBannerConfig = {
  presetImage: 'showroom',
  eyebrow: 'Lucena City, Quezon',
  badgeText: '',
  headlineLine1: 'Your perfect',
  headlineLine2: 'ride',
  accentWord: 'awaits.',
  subtitle: 'Affordable, reliable & clean.',
  featureText: 'Self-drive rentals',
  ctaText: 'With driver? Inquire now',
  font: 'jakarta',
  headlineSize: 'standard',
  align: 'center',
  layout: 'top',
  textColor: '#ffffff',
  accentColor: '#ff9b54',
  overlayOpacity: 40,
  showImageCaption: false,
};

export function normalizeHeroBanner(
  banner?: Partial<HeroBannerConfig>
): HeroBannerConfig {
  if (!banner) return { ...DEFAULT_HERO_BANNER };
  return {
    ...DEFAULT_HERO_BANNER,
    ...banner,
  };
}

export const SAMPLE_IMAGE_PATHS: Record<SampleImageKey, { src: string; label: string }> = {
  veloz: {
    src: '/src/assets/images/veloz_v_white_1798006660807.jpg',
    label: 'Toyota Veloz V (White)',
  },
  xpander: {
    src: '/src/assets/images/unified_xpander_glx_gray_1797983896334.jpg',
    label: 'Mitsubishi Xpander',
  },
  'xpander-cross': {
    src: '/src/assets/images/unified_xpander_cross_gray_1797984004227.jpg',
    label: 'Xpander Cross',
  },
  'xpander-cross-white': {
    src: '/src/assets/images/unified_xpander_cross_2027_white_1797996961117.jpg',
    label: 'Xpander Cross White',
  },
  vios: {
    src: '/src/assets/images/unified_vios_2023_xle_mags_1797984837594.jpg',
    label: 'Toyota Vios',
  },
  'vios-2026': {
    src: '/src/assets/images/unified_vios_2026_xle_mags_1797984838869.jpg',
    label: 'Vios 2026',
  },
  'honda-city': {
    src: '/src/assets/images/unified_honda_city_gray_1797984004462.jpg',
    label: 'Honda City',
  },
  'veloz-black': {
    src: '/src/assets/images/veloz_v_black_1798006663886.jpg',
    label: 'Toyota Veloz V (Black)',
  },
  sonet: {
    src: '/src/assets/images/unified_kia_sonet_white_1797983896986.jpg',
    label: 'Kia Sonet',
  },
  hiace: {
    src: '/src/assets/images/unified_hiace_commuter_flatnose_1797984696452.jpg',
    label: 'Toyota Hiace',
  },
};

export const VEHICLE_CATEGORIES: VehicleCategory[] = [
  'Sedan',
  'SUV',
  'MPV',
  'Van',
  'Hatchback',
  'Pickup',
  'Other',
];

export const NORTH_BICOL_RATE_OFFSET = 700;

export const DEFAULT_CATEGORY_RATES: CategoryRatesMap = {
  Sedan: { rate12: 1488, rate: 1888, rateNorthBicol: 2588 },
  SUV: { rate12: 1488, rate: 1888, rateNorthBicol: 2588 },
  MPV: { rate12: 1888, rate: 2888, rateNorthBicol: 3588 },
  Van: { rate12: 2488, rate: 3288, rateNorthBicol: 3988 },
  Hatchback: { rate12: 0, rate: 0, rateNorthBicol: 0 },
  Pickup: { rate12: 0, rate: 0, rateNorthBicol: 0 },
  Other: { rate12: 0, rate: 0, rateNorthBicol: 0 },
};

export const DRIVER_FEE_PER_DAY = 2000;
export const NORTH_LUZON_SURCHARGE_PER_DAY = 0;
export const DEFAULT_DELIVERY_FEE = 300;
export const RESERVATION_FEE_AMOUNT = 500;
export const SUBCON_COMMISSION_RATE = 0.08;

export const DEFAULT_SERVICE_FEES: ServiceFees = {
  driver: DRIVER_FEE_PER_DAY,
  delivery: DEFAULT_DELIVERY_FEE,
  northLuzon: NORTH_LUZON_SURCHARGE_PER_DAY,
};

export const PAYMENT_PERIOD_OPTIONS: Array<[PaymentPeriod, string]> = [
  ['all', 'All dates'],
  ['today', 'Today'],
  ['week', 'This Week'],
  ['month', 'This Month'],
  ['year', 'This Year'],
  ['date', 'Specific date'],
  ['range', 'Date range'],
];

export const ANALYTICS_PERIOD_OPTIONS: Array<[PaymentPeriod, string]> = [
  ['today', 'Today'],
  ['week', 'This Week'],
  ['month', 'By Month'],
  ['year', 'By Year'],
  ['date', 'Specific Date'],
  ['range', 'Custom Range'],
  ['all', 'All Time'],
];

export const EXPENSE_CATEGORY_OPTIONS: Array<{
  key: ExpenseCategory;
  label: string;
  shortLabel: string;
  placeholder: string;
}> = [
  {
    key: 'maintenance',
    label: 'Maintenance & Repair',
    shortLabel: 'Maintenance',
    placeholder: 'e.g. 10k PMS, synthetic oil change, brake pads, tires',
  },
  {
    key: 'gps_load',
    label: 'GPS Tracker Data Load',
    shortLabel: 'GPS Load',
    placeholder: 'e.g. Smart / Globe SIM data load for GPS tracker',
  },
  {
    key: 'car_wash',
    label: 'Car Wash & Detailing',
    shortLabel: 'Car Wash',
    placeholder: 'e.g. Full wash, interior vacuum, bac-to-zero',
  },
  {
    key: 'registration_insurance',
    label: 'Registration & Insurance',
    shortLabel: 'Reg & Insurance',
    placeholder: 'e.g. LTO renewal, comprehensive insurance, CTPL',
  },
  {
    key: 'fuel_toll',
    label: 'Fuel / RFID Toll',
    shortLabel: 'Fuel & Toll',
    placeholder: 'e.g. Garage transfer gas, Autosweep / Easytrip top-up',
  },
  {
    key: 'other',
    label: 'Other Owned Expense',
    shortLabel: 'Other',
    placeholder: 'e.g. Dashcam, tint, accessories, parking fee',
  },
];

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  maintenance: 'Maintenance & Repair',
  gps_load: 'GPS Data Load',
  car_wash: 'Car Wash & Detailing',
  registration_insurance: 'Registration & Insurance',
  fuel_toll: 'Fuel / RFID Toll',
  other: 'Other Expense',
};

export const DEFAULT_AGREEMENT_OWNER: AgreementOwner = {
  name: 'ODRANOEL S. CADIENTE',
  address:
    '4005 Katipunan St., Phase 2, Calmar Homes, Brgy. Kanlurang Mayao, Lucena City Quezon',
  contact: '+639241015589 / (042) 731 3904',
  place: 'Lucena City, Quezon, Philippines',
};

export const DEFAULT_AGREEMENT_TERMS: AgreementTerm[] = [
  {
    number: 3,
    title: 'SELF-DRIVE TERMS',
    paragraphs: [
      'Only the User or authorized driver with a valid Philippine driver’s license may operate the vehicle.',
      'Driving under the influence of alcohol or illegal drugs is strictly prohibited.',
      'The vehicle shall not be used for illegal activities, racing, off-road driving, overloading, towing, or subleasing (CARPOOL).',
      'The User and the driver are responsible for all traffic violations, penalties, towing, impounding fees, and damages during the borrow period.',
    ],
  },
  {
    number: 4,
    title: 'FUEL POLICY',
    paragraphs: [
      'The vehicle must be returned with the Same Fuel Level as when released. Fuel shortage will be paid upon return of the vehicle.',
    ],
  },
  {
    number: 5,
    title: 'VEHICLE CONDITION',
    paragraphs: [
      'The vehicle is released in good, clean, and roadworthy condition. Any damage, accident, or mechanical issue must be reported immediately.',
    ],
  },
  {
    number: 6,
    title: 'DAILY PENALTIES & CHARGES',
    paragraphs: [
      'The User agrees to the following penalties, which may be paid upon the return of the vehicle.',
      'Late Return: PHP 200 per hour (charged after the agreed return time)',
      'Excessive Cleaning Fee: PHP 300.00 (for extremely dirty interior/exterior, sand, mud, spills, or vomit)',
      'Smoking Penalty: PHP 500.00 (smoking inside the vehicle is strictly prohibited)',
      'Pets Penalty: PHP 1,500.00 (pets are not allowed unless prior approval is given)',
      'Any damage caused by smoking, pets, or improper use shall be charged separately.',
    ],
  },
  {
    number: 7,
    title: 'ACCIDENTS, DAMAGES & LIABILITY',
    paragraphs: [
      'The User/Driver shall pay for all repair costs not covered by insurance, including insurance deductibles and participation fees. If negligence results in a total loss, the User and Driver shall be jointly and severally liable for all damages. The User shall remain primarily responsible for all obligations under this Agreement, even if another person drives the vehicle.',
      'In case of damage requiring repairs, the Renter and Driver shall compensate the Owner for the vehicle’s downtime, lost or affected advance bookings, and inconvenience caused while the unit is being repaired. They shall also cover any reasonable losses resulting from the vehicle’s unavailability until it is repaired and returned to the Owner.',
    ],
  },
  {
    number: 8,
    title: 'INSURANCE',
    paragraphs: [
      'The vehicle is covered by a private motor vehicle insurance policy subject to its terms and conditions. The User and Driver acknowledge that certain losses may not be covered by insurance, including deductibles, participation fees, depreciation, exclusions, or denied claims, and agree to shoulder all such amounts. Insurance coverage shall depend on the actual use of the vehicle and compliance with the insurance policy conditions.',
    ],
  },
  {
    number: 9,
    title: 'GOVERNING LAW',
    paragraphs: [
      'This Agreement shall be governed by the laws of the Republic of the Philippines.',
    ],
  },
  {
    number: 10,
    title: 'ENTIRE AGREEMENT',
    paragraphs: [
      'This document constitutes the entire agreement between the parties.',
    ],
  },
];

export const AGREEMENT_RED_PHRASES = [
  'alcohol or illegal drugs',
  'illegal activities, racing, off-road driving, overloading, towing, or subleasing (CARPOOL).',
  'Same Fuel Level',
  'Any damage, accident, or mechanical issue must be reported immediately.',
  'PHP 200 per hour',
  'Cleaning Fee: PHP',
  'Smoking Penalty: PHP',
  'User and Driver shall be jointly and severally liable for all damages.',
  'compensate the Owner for the vehicle’s downtime, lost or affected advance bookings, and inconvenience caused while the unit is being repaired.',
  'certain losses may not be covered by insurance, including deductibles, participation fees, depreciation, exclusions, or denied claims, and agree to shoulder all such amounts.',
];

export const AGREEMENT_BOLD_PHRASES = [
  'User or authorized driver with a valid Philippine driver’s license',
  'PHP 200 per hour',
];

function getRelativeManilaISO(dayOffset: number, time: string): string {
  const now = new Date();
  const manilaDate = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  const base = new Date(`${manilaDate}T12:00:00Z`);
  base.setUTCDate(base.getUTCDate() + dayOffset);
  const y = base.getUTCFullYear();
  const m = String(base.getUTCMonth() + 1).padStart(2, '0');
  const d = String(base.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}T${time}`;
}

export function createSampleWorkspace(): WorkspaceState {
  const vehicles: Vehicle[] = [
    {
      id: 'veh-veloz-01',
      name: 'Veloz White',
      plate: 'DBQ 4821',
      year: '2024',
      color: 'Pearl White',
      type: 'MPV',
      ownership: 'owned',
      seats: '7',
      rate12: 1888,
      rate: 2888,
      rateNorthBicol: 3588,
      condition: 'Ready',
      draft: false,
      onlineBooking: true,
      sampleImage: 'veloz',
      imei: '864209051234011',
      traccarId: 'GT02-01',
      location: 'Mayao Crossing, Lucena City',
      locationUpdated: getRelativeManilaISO(0, '09:42'),
      lat: 13.9414,
      lng: 121.6234,
      speedKph: 0,
      notes: 'Tuesday coding · RFID Autosweep + Easytrip active.',
    },
    {
      id: 'veh-xpander-02',
      name: 'X-Pander GLX',
      plate: 'NGA 7390',
      year: '2023',
      color: 'Graphite Gray Metallic',
      type: 'MPV',
      ownership: 'owned',
      seats: '7',
      rate12: 1888,
      rate: 2888,
      rateNorthBicol: 3588,
      condition: 'Ready',
      draft: false,
      onlineBooking: true,
      sampleImage: 'xpander',
      imei: '864209051234022',
      traccarId: 'GT02-02',
      location: 'SLEX Southbound, Sto. Tomas',
      locationUpdated: getRelativeManilaISO(0, '10:15'),
      lat: 14.1079,
      lng: 121.1414,
      speedKph: 74,
      notes: 'Friday coding · Popular for family trips and airport transfers.',
    },
    {
      id: 'veh-cross-03',
      name: 'Mitsubishi Xpander Cross',
      plate: 'CBC 2104',
      year: '2023',
      color: 'Graphite Gray Metallic',
      type: 'MPV',
      ownership: 'owned',
      seats: '7',
      rate12: 1888,
      rate: 2888,
      rateNorthBicol: 3588,
      condition: 'Ready',
      draft: false,
      onlineBooking: true,
      sampleImage: 'xpander-cross',
      imei: '864209051234033',
      traccarId: 'GT02-03',
      location: 'SM City Lucena Parking',
      locationUpdated: getRelativeManilaISO(0, '08:50'),
      lat: 13.9401,
      lng: 121.6253,
      speedKph: 0,
      notes: 'Equipped with dashcam and roof rail rack.',
    },
    {
      id: 'veh-vios-04',
      name: 'Toyota Vios XLE',
      plate: 'DAE 9012',
      year: '2023',
      color: 'Silver Metallic',
      type: 'Sedan',
      ownership: 'owned',
      seats: '5',
      rate12: 1488,
      rate: 1888,
      rateNorthBicol: 2588,
      condition: 'Ready',
      draft: false,
      onlineBooking: true,
      sampleImage: 'vios',
      imei: '864209051234044',
      traccarId: 'GT02-04',
      location: 'Maharlika Hwy, Pagbilao',
      locationUpdated: getRelativeManilaISO(0, '10:05'),
      lat: 13.9728,
      lng: 121.6852,
      speedKph: 52,
      notes: 'Monday coding · Fuel-efficient city and business sedan.',
    },
    {
      id: 'veh-sonet-05',
      name: 'Kia Sonet SX',
      plate: 'NHP 5518',
      year: '2025',
      color: 'White Pearl',
      type: 'SUV',
      ownership: 'owned',
      seats: '5',
      rate12: 1488,
      rate: 1888,
      rateNorthBicol: 2588,
      condition: 'Ready',
      draft: false,
      onlineBooking: true,
      sampleImage: 'sonet',
      imei: '',
      traccarId: '',
      location: 'Calmar Homes, Kanlurang Mayao',
      locationUpdated: getRelativeManilaISO(-1, '17:30'),
      lat: 13.9488,
      lng: 121.6165,
      speedKph: 0,
      notes: 'New compact SUV unit. GPS tracker installation queued.',
    },
    {
      id: 'veh-hiace-06',
      name: 'Toyota Hiace Commuter',
      plate: 'ZAB 6407',
      year: '2022',
      color: 'White',
      type: 'Van',
      ownership: 'subcon',
      seats: '12-15',
      rate12: 2488,
      rate: 3288,
      rateNorthBicol: 3988,
      condition: 'Ready',
      draft: false,
      onlineBooking: true,
      sampleImage: 'hiace',
      imei: '864209051234066',
      traccarId: 'GT02-06',
      location: 'Quezon Ave, Lucena City',
      locationUpdated: getRelativeManilaISO(0, '07:45'),
      lat: 13.9372,
      lng: 121.617,
      speedKph: 0,
      notes: 'Tuesday coding · Group trips, airport transfers, and provincial hires.',
    },
    {
      id: 'veh-vios-2026-07',
      name: 'Vios 2026',
      plate: '',
      year: '2026',
      color: 'Silver Metallic',
      type: 'Sedan',
      ownership: 'owned',
      seats: '5',
      rate12: 1488,
      rate: 1888,
      rateNorthBicol: 2588,
      condition: 'Ready',
      draft: false,
      onlineBooking: true,
      sampleImage: 'vios-2026',
      imei: '',
      traccarId: '',
      location: 'Mayao Crossing, Lucena City',
      locationUpdated: getRelativeManilaISO(0, '09:00'),
      lat: 13.9422,
      lng: 121.6218,
      speedKph: 0,
      notes: 'Added from December 2026 booking sheet. Update plate number and coding day in Fleet.',
    },
    {
      id: 'veh-city-08',
      name: 'Honda City',
      plate: '',
      year: '2024',
      color: 'Meteoroid Gray Metallic',
      type: 'Sedan',
      ownership: 'owned',
      seats: '5',
      rate12: 1488,
      rate: 1888,
      rateNorthBicol: 2588,
      condition: 'Ready',
      draft: false,
      onlineBooking: true,
      sampleImage: 'honda-city',
      imei: '',
      traccarId: '',
      location: 'Mayao Crossing, Lucena City',
      locationUpdated: getRelativeManilaISO(0, '09:00'),
      lat: 13.9445,
      lng: 121.6202,
      speedKph: 0,
      notes: 'Added from December 2026 booking sheet. Update plate number and coding day in Fleet.',
    },
    {
      id: 'veh-veloz-black-09',
      name: 'Veloz Black',
      plate: '',
      year: '2024',
      color: 'Jet Black',
      type: 'MPV',
      ownership: 'owned',
      seats: '7',
      rate12: 1888,
      rate: 2888,
      rateNorthBicol: 3588,
      condition: 'Ready',
      draft: false,
      onlineBooking: true,
      sampleImage: 'veloz-black',
      imei: '',
      traccarId: '',
      location: 'Mayao Crossing, Lucena City',
      locationUpdated: getRelativeManilaISO(0, '09:00'),
      lat: 13.9394,
      lng: 121.6261,
      speedKph: 0,
      notes: 'Added from December 2026 booking sheet. Update plate number and coding day in Fleet.',
    },
  ];

  const bookings: Booking[] = createDecember2026Bookings();

  return {
    vehicles,
    bookings,
    expenses: [],
    categoryRates: { ...DEFAULT_CATEGORY_RATES },
    serviceFees: { ...DEFAULT_SERVICE_FEES },
    onlineBookingEnabled: true,
    traccar: {
      serverUrl: '',
      connected: false,
    },
    paymentQr: {
      configured: false,
    },
    usingSampleData: false,
  };
}

export function createEmptyWorkspace(): WorkspaceState {
  return {
    vehicles: [],
    bookings: [],
    expenses: [],
    categoryRates: { ...DEFAULT_CATEGORY_RATES },
    serviceFees: { ...DEFAULT_SERVICE_FEES },
    onlineBookingEnabled: true,
    traccar: {
      serverUrl: '',
      connected: false,
    },
    paymentQr: {
      configured: false,
    },
    usingSampleData: false,
  };
}

export const PREVIOUS_STORAGE_KEY = 'rjey_car_rental_workspace_v2';
export const STORAGE_KEY = 'rjey_car_rental_workspace_v3';
