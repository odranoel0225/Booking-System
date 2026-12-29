export type NavTab =
  | 'Overview'
  | 'Fleet'
  | 'Bookings'
  | 'Block list'
  | 'GPS tracking'
  | 'Payments'
  | 'Expenses'
  | 'Settings';

export type VehicleCategory =
  | 'Sedan'
  | 'SUV'
  | 'MPV'
  | 'Van'
  | 'Hatchback'
  | 'Pickup'
  | 'Other';

export type VehicleOwnership = 'owned' | 'subcon';
export type VehicleCondition = 'Ready' | 'Maintenance';
export type VehicleRentalStatus =
  | 'Available'
  | 'On rent'
  | 'Reserved'
  | 'Unavailable'
  | 'Maintenance'
  | 'Draft';

export interface VehicleUnavailableRange {
  id: string;
  start: string;  // YYYY-MM-DDTHH:mm (Asia/Manila)
  end: string;    // YYYY-MM-DDTHH:mm (Asia/Manila)
  reason?: string;
}

export type SampleImageKey =
  | 'veloz'
  | 'xpander'
  | 'xpander-cross'
  | 'xpander-cross-white'
  | 'vios'
  | 'vios-2026'
  | 'honda-city'
  | 'veloz-black'
  | 'sonet'
  | 'hiace';

export interface Vehicle {
  id: string;
  name: string;
  plate: string;
  year?: string;
  color?: string;
  type: VehicleCategory | string;
  ownership: VehicleOwnership;
  seats?: string;
  rate12: number;
  rate: number;
  rateNorthBicol?: number;
  condition: VehicleCondition;
  maintenanceStart?: string;
  maintenanceEnd?: string;
  maintenanceNote?: string;
  unavailableDates?: VehicleUnavailableRange[];
  draft: boolean;
  onlineBooking: boolean;
  sampleImage?: SampleImageKey;
  photoDataUrl?: string;
  imei: string;
  traccarId: string;
  location: string;
  locationUpdated: string;
  lat?: number;
  lng?: number;
  speedKph?: number;
  notes: string;
  monthlyAmortization?: number;
  loanBank?: string;
  loanDueDay?: number;
  loanStartMonth?: string; // YYYY-MM
  loanEndMonth?: string;   // YYYY-MM
  monthlyGpsLoad?: number;
}

export type ExpenseCategory =
  | 'maintenance'
  | 'gps_load'
  | 'car_wash'
  | 'registration_insurance'
  | 'fuel_toll'
  | 'other';

export interface VehicleExpense {
  id: string;
  vehicleId: string; // Owned vehicle ID or 'fleet'
  category: ExpenseCategory;
  date: string; // YYYY-MM-DD (Asia/Manila)
  amount: number;
  title: string;
  vendor?: string;
  odometerKm?: number;
  notes: string;
  createdAt: string;
}

export interface SubconExpense extends VehicleExpense {
  subconUid: string;
}

export type BlockListReason =
  | 'rent_tangay'
  | 'rent_sangla'
  | 'unpaid_rental'
  | 'scam_fake_id'
  | 'unit_damage'
  | 'late_return'
  | 'other';

export type BlockListSeverity = 'high' | 'medium';

export interface BlockListEntry {
  id: string;
  fullName: string;
  aliases?: string;
  phone?: string;
  idNumber?: string;
  address?: string;
  reason: BlockListReason;
  severity: BlockListSeverity;
  incidentDate?: string; // YYYY-MM-DD
  sourceLabel?: string;  // e.g., RJEY Incident, PH Car Rental Watch FB Group
  proofLinks?: string[]; // Up to 10 validated http(s) URLs (Facebook post links, etc.)
  notes: string;
  createdBy?: string;
  createdAt: string;
}

export type BookingStatus = 'Reserved' | 'Active' | 'Completed' | 'Cancelled';
export type BookingSource = 'rjey' | 'online' | 'subcon';
export type DriveMode = 'self' | 'driver';
export type HandoffMode = 'pickup' | 'delivery';
export type DestinationMode = 'standard' | 'bicol' | 'north';
export type VerificationStatus = 'None' | 'Pending' | 'Verified' | 'Rejected';

export interface RentalOptions {
  drive: DriveMode;
  handoff?: HandoffMode;
  alternateDriver: boolean;
  destination: DestinationMode;
  pinLabel?: string;
  locationNote?: string;
}

export interface PartyDetails {
  address: string;
  validId: string;
  license: string;
  expiry: string;
}

export interface DriverDetails extends PartyDetails {
  name: string;
  contact: string;
}

export interface AgreementTerm {
  number: number;
  title: string;
  paragraphs: string[];
}

export interface AgreementOwner {
  name: string;
  address: string;
  contact: string;
  place: string;
}

export interface AgreementRecord {
  version: 1;
  documentDate: string;
  driving: 'self' | 'designated' | 'provided';
  customer: string;
  phone: string;
  start: string;
  end: string;
  vehicle: {
    name: string;
    plate: string;
    year: string;
    color: string;
  };
  owner: AgreementOwner;
  details: {
    user: PartyDetails;
    driver: DriverDetails;
  };
  terms: AgreementTerm[];
  updatedAt: string;
}

export interface Booking {
  id: string;
  reference: string;
  vehicleId: string;
  customer: string;
  phone: string;
  address: string;
  start: string; // YYYY-MM-DDTHH:mm (Asia/Manila)
  end: string;   // YYYY-MM-DDTHH:mm (Asia/Manila)
  status: BookingStatus;
  options: RentalOptions;
  baseRate: number;
  driverFee: number;
  deliveryFee: number;
  northLuzonFee: number;
  priceOverride?: number;
  driverFeeOverride?: number;
  total: number;
  paid: number;
  verification: VerificationStatus;
  reservationFeePaid: boolean;
  receiptName?: string;
  notes: string;
  agreement?: AgreementRecord;
  bookingSource?: BookingSource;
  createdByUid?: string;
  createdAt: string;
}

export interface CategoryRate {
  rate12: number;
  rate: number;
  rateNorthBicol?: number;
}

export type CategoryRatesMap = Record<string, CategoryRate>;

export interface ServiceFees {
  driver: number;
  delivery: number;
  northLuzon: number;
}

export interface TraccarConfig {
  serverUrl: string;
  connected: boolean;
  lastChecked?: string;
}

export interface PaymentQrConfig {
  configured: boolean;
  imageDataUrl?: string;
  updatedAt?: string;
}

export type UserRole = 'admin' | 'employee';

export type PermissionKey =
  | 'overview'
  | 'fleetView'
  | 'fleetEdit'
  | 'bookingsCreateEdit'
  | 'bookingsCancelDelete'
  | 'gpsTracking'
  | 'payments'
  | 'expenses'
  | 'settings';

export interface UserAccount {
  id: string;
  name: string;
  username: string;
  role: UserRole;
  pinSalt: string;
  pinHash: string;
  hasPin: boolean;
  active: boolean;
  permissions: Record<PermissionKey, boolean>;
  createdAt: string;
}

export interface AccessControlState {
  users: UserAccount[];
  activeUserId: string;
}

export interface StaffAccount {
  id: string;           // Firebase Auth UID (Firestore document ID)
  username: string;     // normalized login username (no email verification needed)
  name: string;         // employee display name
  active: boolean;      // pause or grant access immediately
  permissions: Record<PermissionKey, boolean>;
  createdAt: string;
}

export interface SubconAccount {
  id: string;           // Firebase Auth UID (Firestore document ID)
  username: string;     // normalized login username or email (no verification needed)
  name: string;         // subcon owner display name
  vehicleIds: string[]; // assigned vehicle IDs (1..30)
  active: boolean;      // pause or grant access immediately
  notes?: string;
  createdAt: string;
}

export type HeroBannerFont =
  | 'jakarta'
  | 'montserrat'
  | 'poppins'
  | 'playfair'
  | 'bebas';

export type HeroBannerSize = 'compact' | 'standard' | 'large';
export type HeroBannerAlign = 'left' | 'center';
export type HeroBannerPreset = 'showroom' | 'coastal' | 'custom';
export type HeroBannerLayout = 'top' | 'middle';

export interface HeroBannerConfig {
  presetImage: HeroBannerPreset;
  customImageDataUrl?: string;
  eyebrow: string;
  badgeText: string;
  headlineLine1: string;
  headlineLine2: string;
  accentWord: string;
  subtitle: string;
  featureText: string;
  ctaText: string;
  font: HeroBannerFont;
  headlineSize: HeroBannerSize;
  align: HeroBannerAlign;
  layout: HeroBannerLayout;
  textColor: string;
  accentColor: string;
  overlayOpacity: number;
  showImageCaption: boolean;
}

export interface WorkspaceState {
  vehicles: Vehicle[];
  bookings: Booking[];
  expenses?: VehicleExpense[];
  blockList?: BlockListEntry[];
  categoryRates: CategoryRatesMap;
  serviceFees: ServiceFees;
  onlineBookingEnabled: boolean;
  traccar: TraccarConfig;
  paymentQr: PaymentQrConfig;
  heroBanner?: HeroBannerConfig;
  accessControl?: AccessControlState;
  staffAccounts?: StaffAccount[];
  subconAccounts?: SubconAccount[];
  usingSampleData: boolean;
}

export type PaymentPeriod =
  | 'all'
  | 'today'
  | 'week'
  | 'month'
  | 'year'
  | 'date'
  | 'range';

export interface AnalyticsPeriodFilter {
  period: PaymentPeriod;
  month: string;      // YYYY-MM
  year: string;       // YYYY
  customDate: string; // YYYY-MM-DD
  rangeFrom: string;  // YYYY-MM-DD
  rangeTo: string;    // YYYY-MM-DD
}
