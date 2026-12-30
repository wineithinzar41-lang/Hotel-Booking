export type UserType = 'CUSTOMER' | 'STAFF';
export type BookingStatus = 'PENDING' | 'CONFIRMED' | 'CHECKED_IN' | 'CHECKED_OUT' | 'CANCELLED' | 'NO_SHOW';
export type PaymentStatus = 'UNPAID' | 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED' | 'PARTIALLY_REFUNDED';
export type PaymentMethod = 'PAY_AT_HOTEL' | 'ONLINE';
export type RoomStatus = 'AVAILABLE' | 'MAINTENANCE' | 'CLEANING' | 'OUT_OF_ORDER';

export interface PermissionOverride {
  permissionKey: string;
  effect: 'GRANT' | 'DENY';
}

export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  userType: UserType;
  jobTitle: string | null;
  isActive: boolean;
  isOwner: boolean;
  roles: string[];
  permissions: string[];
  permissionOverrides: PermissionOverride[];
  createdAt: string;
  lastLoginAt: string | null;
}

export interface AuthSession {
  user: User;
  accessToken: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiEnvelope<T, M = undefined> {
  success: boolean;
  data: T;
  meta: M;
}

export interface Amenity {
  id: string;
  key: string;
  name: string;
  nameMm: string | null;
  icon: string;
}

export interface RoomImage {
  id: string;
  url: string;
  altEn: string | null;
  altMm: string | null;
  isPrimary: boolean;
  sortOrder: number;
}

export interface PriceBreakdown {
  nightlyRate: string;
  nights: number;
  rooms: number;
  subtotal: string;
  taxAmount: string;
  serviceCharge: string;
  discountAmount: string;
  totalAmount: string;
}

export interface RoomTypePublic {
  id: string;
  name: string;
  nameMm: string | null;
  slug: string;
  category: string | null;
  descriptionEn: string;
  descriptionMm: string | null;
  basePrice: string;
  maxGuests: number;
  bedType: string;
  sizeSqm: number | null;
  sortOrder: number;
  isActive: boolean;
  images: RoomImage[];
  amenities: Amenity[];
  bookableRooms: number;
  availableRooms: number | null;
  price: PriceBreakdown | null;
  rating: { average: number | null; count: number };
}

export interface RoomTypeDetail extends RoomTypePublic {
  capacitySufficient: boolean | null;
  reviews: Array<{ id: string; rating: number; title: string | null; comment: string; createdAt: string; guestName: string }>;
}

export interface AvailabilityResult extends RoomTypePublic {
  capacitySufficient: boolean;
  canBook: boolean;
}

export interface AvailabilityResponse {
  checkIn: string;
  checkOut: string;
  nights: number;
  adults: number;
  children: number;
  rooms: number;
  results: AvailabilityResult[];
}

export interface RoomCalendar {
  roomTypeId: string;
  from: string;
  days: number;
  basePrice: string;
  bookableRooms: number;
  calendar: Array<{ date: string; availableRooms: number; isToday: boolean }>;
}

export interface GuestInfo {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  country: string | null;
  notes: string | null;
}

export interface PaymentEvent {
  id: string;
  type: string;
  amount: string | null;
  note: string | null;
  data: unknown;
  actorId: string | null;
  actorName: string | null;
  createdAt: string;
}

export interface Payment {
  id: string;
  bookingId: string;
  amount: string;
  currency: string;
  method: PaymentMethod;
  provider: string;
  status: PaymentStatus;
  providerRef: string | null;
  checkoutUrl: string | null;
  failureReason: string | null;
  refundedAmount: string;
  refundableAmount: string;
  paidAt: string | null;
  recordedBy: { id: string; name: string } | null;
  metadata: unknown;
  createdAt: string;
  updatedAt: string;
  events: PaymentEvent[];
}

export interface AdminPayment extends Payment {
  booking: {
    id: string;
    reference: string;
    status: BookingStatus;
    roomTypeName: string;
    customer: { id: string; firstName: string; lastName: string; email: string };
  };
}

export interface BookingRoomLine {
  id: string;
  roomId: string;
  roomNumber: string;
  floor: number;
  isActive: boolean;
  ratePerNight: string;
  nights: number;
  lineTotal: string;
}

export interface Booking {
  id: string;
  reference: string;
  status: BookingStatus;
  checkInDate: string;
  checkOutDate: string;
  nights: number;
  adults: number;
  children: number;
  roomsCount: number;
  roomTypeId: string;
  roomTypeName: string;
  subtotal: string;
  taxAmount: string;
  serviceCharge: string;
  discountAmount: string;
  totalAmount: string;
  currency: string;
  specialRequests: string | null;
  source: string;
  cancelledAt: string | null;
  cancellationReason: string | null;
  refundAmount: string;
  checkedInAt: string | null;
  checkedOutAt: string | null;
  createdAt: string;
  updatedAt: string;
  customer: { id: string; firstName: string; lastName: string; email: string; phone: string | null };
  guest: GuestInfo;
  rooms: BookingRoomLine[];
  payments: Payment[];
  latestPayment: Payment | null;
  paymentStatus: PaymentStatus;
  paymentSummary: { amountPaid: string; amountRefunded: string; netPaid: string; balanceDue: string };
  review: { id: string; rating: number; title: string | null; comment: string; createdAt: string } | null;
}

export interface PublicSettings {
  id: string;
  name: string;
  tagline: string | null;
  descriptionEn: string;
  descriptionMm: string | null;
  starRating: number;
  email: string;
  phone: string;
  address: string;
  city: string;
  country: string;
  logoUrl: string | null;
  coverImageUrl: string | null;
  currency: string;
  checkInTime: string;
  checkOutTime: string;
  taxRatePercent: number;
  serviceChargePercent: number;
  freeCancellationHours: number;
  cancellationFeePercent: number;
  cancellationPolicyEn: string;
  cancellationPolicyMm: string | null;
  latitude: number | null;
  longitude: number | null;
  updatedAt: string;
}

export interface AdminSettings {
  hotel: PublicSettings;
  settings: Record<string, unknown>;
}

export interface Review {
  id: string;
  rating: number;
  title: string | null;
  comment: string;
  createdAt: string;
  guestName: string;
  roomType: { id: string; name: string; nameMm: string | null; slug: string };
}

export interface ReviewSummary {
  totalReviews: number;
  averageRating: number;
  distribution: Record<string, number>;
}

export interface EligibleBooking {
  bookingId: string;
  reference: string;
  roomTypeId: string;
  roomTypeName: string;
  checkInDate: string;
  checkOutDate: string;
}

export interface AppNotification {
  id: string;
  type: string;
  title: string;
  message: string;
  link: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface ContactPayload {
  name: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
}

export interface BookingCreatePayload {
  roomTypeId: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  rooms: number;
  specialRequests?: string | null;
  paymentMethod: PaymentMethod;
  guest: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    country?: string | null;
    notes?: string | null;
  };
}

export interface AdminRoomType {
  id: string;
  name: string;
  nameMm: string | null;
  slug: string;
  category: string | null;
  descriptionEn: string;
  descriptionMm: string | null;
  basePrice: string;
  maxGuests: number;
  bedType: string;
  sizeSqm: number | null;
  sortOrder: number;
  isActive: boolean;
  isArchived: boolean;
  roomsCount: number;
  images: Array<RoomImage & { publicId: string | null }>;
  amenities: Amenity[];
  createdAt: string;
  updatedAt: string;
}

export interface AdminRoom {
  id: string;
  roomNumber: string;
  roomTypeId: string;
  roomType: { id: string; name: string; slug: string; basePrice: string; maxGuests: number };
  floor: number;
  status: RoomStatus;
  isActive: boolean;
  isArchived: boolean;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  currentStay: { bookingId: string; reference: string; status: BookingStatus; checkOutDate: string; guestName: string } | null;
}

export interface Role {
  id: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  isProtected: boolean;
  isCustom: boolean;
  usersCount: number;
  permissionKeys: string[];
  permissions: Array<{ key: string; group: string; description: string }>;
  createdAt: string;
  updatedAt: string;
}

export interface Permission {
  id: string;
  key: string;
  group: string;
  description: string;
}

export interface StaffMember {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  jobTitle: string | null;
  userType: UserType;
  isActive: boolean;
  isOwner: boolean;
  roles: Array<{ id: string; name: string; isProtected: boolean; isSystem: boolean }>;
  roleIds: string[];
  permissionOverrides: PermissionOverride[];
  effectivePermissions: string[];
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerListItem {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  totalBookings: number;
  completedStays: number;
  cancelled: number;
  upcoming: number;
  totalPaid: string;
}

export interface CustomerDetail {
  customer: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    phone: string | null;
    isActive: boolean;
    emailVerifiedAt: string | null;
    lastLoginAt: string | null;
    createdAt: string;
    updatedAt: string;
  };
  stats: {
    totalBookings: number;
    completedStays: number;
    cancelled: number;
    totalPaid: string;
    totalRefunded: string;
    netRevenue: string;
  };
  bookings: Booking[];
}

export interface AuditLog {
  id: string;
  action: string;
  resourceType: string;
  resourceId: string;
  summary: string | null;
  actor: { id: string | null; email: string | null; name: string | null };
  before: unknown;
  after: unknown;
  ip: string | null;
  userAgent: string | null;
  createdAt: string;
}

export interface RevenueReport {
  from: string;
  to: string;
  groupBy: 'day' | 'month';
  currency: string;
  totals: { gross: number; refunds: number; net: number; transactions: number; averageNet: number };
  byMethod: Record<'PAY_AT_HOTEL' | 'ONLINE', { gross: number; refunds: number; net: number; transactions: number }>;
  series: Array<{ period: string; gross: number; refunds: number; net: number; transactions: number }>;
}

export interface BookingsReport {
  from: string;
  to: string;
  groupBy: 'day' | 'month';
  currency: string;
  totals: {
    totalBookings: number;
    netBookings: number;
    cancelled: number;
    cancellationRate: number;
    roomNights: number;
    bookedValue: number;
    averageBookingValue: number;
  };
  byStatus: Record<string, number>;
  byRoomType: Array<{ roomTypeId: string; roomTypeName: string; bookings: number; roomNights: number; value: number }>;
  series: Array<{ period: string; bookings: number; cancelled: number; roomNights: number; value: number }>;
}

export interface OccupancyReport {
  from: string;
  to: string;
  groupBy: 'day' | 'month';
  totalRooms: number;
  summary: { days: number; occupiedRoomNights: number; availableRoomNights: number; occupancyRate: number };
  series: Array<{ period: string; occupiedRoomNights: number; availableRoomNights: number; occupancyRate: number; days?: number }>;
}

export interface DashboardData {
  date: string;
  currency: string;
  stats: {
    arrivalsToday: number;
    departuresToday: number;
    inHouse: number;
    totalRooms: number;
    occupiedRoomsTonight: number;
    availableRoomsTonight: number;
    occupancyRate: number;
    pendingPaymentsCount: number;
    pendingPaymentsAmount: number;
    revenueGross: number;
    refundsTotal: number;
    revenueNet: number;
    monthRevenue: number;
    bookingsToday: number;
  };
  arrivals: Booking[];
  departures: Booking[];
  recentBookings: Booking[];
  revenueSeries: Array<{ period: string; gross: number; refunds: number; net: number }>;
}
