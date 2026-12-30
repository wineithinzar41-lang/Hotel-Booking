import { PrismaClient, type RoomStatus } from '@prisma/client';
import { hashPassword } from '../src/lib/security';
import { env } from '../src/config/env';
import { DEFAULT_ROLE_DESCRIPTIONS, DEFAULT_ROLE_PERMISSIONS, PERMISSIONS } from '../src/modules/rbac/permissions';
import { calculateBookingPrice } from '../src/modules/bookings/pricing';
import { addDays, formatDateOnly, hotelTodayDate, nightsBetween, parseDateOnly } from '../src/lib/dates';

const prisma = new PrismaClient();

const img = (id: string, width = 1600) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=80`;

const AMENITIES: Array<{ key: string; name: string; nameMm: string; icon: string }> = [
  { key: 'wifi', name: 'High-speed Wi-Fi', nameMm: 'မြန်နှုန်းမြင့် Wi-Fi', icon: 'Wifi' },
  { key: 'breakfast', name: 'Gourmet breakfast', nameMm: 'မနက်စာ ဂုဏ်သတင်း', icon: 'Coffee' },
  { key: 'smart-tv', name: '65" Smart TV', nameMm: '65 လက်မ Smart TV', icon: 'Tv' },
  { key: 'minibar', name: 'Curated minibar', nameMm: 'Minibar', icon: 'Wine' },
  { key: 'air-conditioning', name: 'Climate control', nameMm: 'အပူချိန် ထိန်းချုပ်မှု', icon: 'Snowflake' },
  { key: 'safe', name: 'In-room safe', nameMm: 'ခဲလုံခြုံသေတ္တာ', icon: 'ShieldCheck' },
  { key: 'coffee-machine', name: 'Espresso machine', nameMm: 'Espresso စက်', icon: 'Coffee' },
  { key: 'bathtub', name: 'Soaking bathtub', nameMm: 'ရေစိမ်စည်ကန်', icon: 'Bath' },
  { key: 'balcony', name: 'Private balcony', nameMm: 'ကိုယ်ပိုင် လသာဆောင်', icon: 'Sun' },
  { key: 'city-view', name: 'City skyline view', nameMm: 'မြို့ရှုခင်း', icon: 'Building2' },
  { key: 'pool-access', name: 'Infinity pool access', nameMm: 'Infinity pool အသုံးပြုခွင့်', icon: 'Waves' },
  { key: 'lounge-access', name: 'Executive lounge access', nameMm: 'Executive Lounge အသုံးပြုခွင့်', icon: 'Armchair' },
  { key: 'jacuzzi', name: 'Private jacuzzi', nameMm: 'ကိုယ်ပိုင် Jacuzzi', icon: 'Droplets' },
  { key: 'butler-service', name: '24-hour butler service', nameMm: '24 နာရီ Butler ဝန်ဆောင်မှု', icon: 'BellRing' },
  { key: 'workspace', name: 'Executive workspace', nameMm: 'အလုပ်လုပ်ရန် စားပွဲ', icon: 'Laptop' },
  { key: 'soundproofing', name: 'Soundproof windows', nameMm: 'အသံလုံ ပြတင်းပေါက်', icon: 'VolumeX' },
];

interface RoomTypeSeed {
  name: string;
  nameMm: string;
  slug: string;
  category: string;
  descriptionEn: string;
  descriptionMm: string;
  basePrice: string;
  maxGuests: number;
  bedType: string;
  sizeSqm: number;
  sortOrder: number;
  amenities: string[];
  images: string[];
  rooms: Array<{ roomNumber: string; floor: number; status?: RoomStatus }>;
}

const ROOM_TYPES: RoomTypeSeed[] = [
  {
    name: 'Standard Room',
    nameMm: 'Standard အခန်း',
    slug: 'standard-room',
    category: 'Standard',
    descriptionEn:
      'A serene sanctuary of quiet comfort. Our Standard Rooms pair warm ivory linens with floor-to-ceiling windows, a plush queen bed and a marble rain shower — everything you need for a restorative stay in the heart of Yangon.',
    descriptionMm:
      'အေးချမ်းသက်သာမှုကို ပေးစွမ်းသော အခန်းဖြစ်ပါသည်။ နွေးထွေးသော အခင်းအကျင်းများ၊ မြင့်မားသော ပြတင်းပေါက်များ၊ Queen Bed နှင့် စကျင်ကျောက် Rain Shower တို့ဖြင့် ရန်ကုန်မြို့လယ်တွင် သက်တောင့်သက်သာ အနားယူနိုင်ပါသည်။',
    basePrice: '180.00',
    maxGuests: 2,
    bedType: 'Queen Bed',
    sizeSqm: 32,
    sortOrder: 1,
    amenities: ['wifi', 'smart-tv', 'air-conditioning', 'safe', 'workspace', 'soundproofing'],
    images: [img('photo-1631049307264-da0ec9d70304'), img('photo-1595576508898-0ad5c879a061'), img('photo-1560185007-cde436f6a4d0')],
    rooms: [
      { roomNumber: '101', floor: 1 },
      { roomNumber: '102', floor: 1 },
      { roomNumber: '103', floor: 1 },
      { roomNumber: '104', floor: 1 },
      { roomNumber: '105', floor: 1 },
      { roomNumber: '106', floor: 1, status: 'CLEANING' },
    ],
  },
  {
    name: 'Deluxe Room',
    nameMm: 'Deluxe အခန်း',
    slug: 'deluxe-room',
    category: 'Deluxe',
    descriptionEn:
      'Generously proportioned and bathed in natural light, the Deluxe Room features a signature king bed dressed in Egyptian cotton, a sitting nook by the window and an indulgent rain shower with premium bath amenities.',
    descriptionMm:
      'ကျယ်ဝန်းပြီး သဘာဝအလင်းရောင် ကောင်းစွာရရှိသော Deluxe အခန်းတွင် King Bed၊ ပြတင်းပေါက်အနီး ထိုင်ခုံနှင့် ဇိမ်ခံရေချိုးခန်း တို့ပါဝင်ပါသည်။',
    basePrice: '260.00',
    maxGuests: 3,
    bedType: 'King Bed',
    sizeSqm: 42,
    sortOrder: 2,
    amenities: ['wifi', 'breakfast', 'smart-tv', 'minibar', 'air-conditioning', 'safe', 'coffee-machine', 'city-view', 'workspace', 'soundproofing'],
    images: [img('photo-1611892440504-42a792e24d32'), img('photo-1590490360182-c33d57733427'), img('photo-1618773928121-c32242e63f39')],
    rooms: [
      { roomNumber: '201', floor: 2 },
      { roomNumber: '202', floor: 2 },
      { roomNumber: '203', floor: 2 },
      { roomNumber: '204', floor: 2 },
      { roomNumber: '205', floor: 2 },
    ],
  },
  {
    name: 'Executive Room',
    nameMm: 'Executive အခန်း',
    slug: 'executive-room',
    category: 'Executive',
    descriptionEn:
      'Designed for the discerning traveller, the Executive Room offers an expansive king bed, a dedicated work lounge and complimentary access to the Executive Lounge with evening canapés and panoramic views over the city.',
    descriptionMm:
      'ခရီးသွားဧည့်သည်များအတွက် သီးသန့်ဖန်တီးထားသော Executive အခန်းတွင် King Bed၊ အလုပ်လုပ်ရန် နေရာနှင့် Executive Lounge အသုံးပြုခွင့် (ညနေစာ အပါအဝင်) တို့ ပါဝင်ပါသည်။',
    basePrice: '340.00',
    maxGuests: 3,
    bedType: 'King Bed',
    sizeSqm: 55,
    sortOrder: 3,
    amenities: ['wifi', 'breakfast', 'smart-tv', 'minibar', 'air-conditioning', 'safe', 'coffee-machine', 'bathtub', 'city-view', 'lounge-access', 'workspace', 'soundproofing'],
    images: [img('photo-1618221195710-dd6b41faaea6'), img('photo-1600210492486-724fe5c67fb0'), img('photo-1600566753086-00f18fb6b3ea')],
    rooms: [
      { roomNumber: '301', floor: 3 },
      { roomNumber: '302', floor: 3 },
      { roomNumber: '303', floor: 3 },
      { roomNumber: '304', floor: 3 },
    ],
  },
  {
    name: 'Signature Suite',
    nameMm: 'Signature Suite',
    slug: 'signature-suite',
    category: 'Suite',
    descriptionEn:
      'A residence in the sky. Our Signature Suite unfolds across a separate living room, dining area and bedroom, with a deep soaking tub, private balcony and bespoke butler service around the clock.',
    descriptionMm:
      'ကောင်းကင်ပေါ်ရှိ နေအိမ်တစ်ခုကဲ့သို့ ကျယ်ဝန်းသော Signature Suite တွင် သီးသန့် ဧည့်ခန်း၊ စားပွဲခန်း၊ အိပ်ခန်း၊ ရေစိမ်စည်ကန်၊ ကိုယ်ပိုင်လသာဆောင်နှင့် 24 နာရီ Butler ဝန်ဆောင်မှုတို့ ပါဝင်ပါသည်။',
    basePrice: '520.00',
    maxGuests: 4,
    bedType: 'King Bed + Sofa Bed',
    sizeSqm: 85,
    sortOrder: 4,
    amenities: ['wifi', 'breakfast', 'smart-tv', 'minibar', 'air-conditioning', 'safe', 'coffee-machine', 'bathtub', 'balcony', 'city-view', 'pool-access', 'lounge-access', 'butler-service', 'workspace'],
    images: [img('photo-1582719508461-905c673771fd'), img('photo-1584132967334-10e028bd69f7'), img('photo-1600607687939-ce8a6c25118c')],
    rooms: [
      { roomNumber: '401', floor: 4 },
      { roomNumber: '402', floor: 4 },
      { roomNumber: '403', floor: 4 },
    ],
  },
  {
    name: 'Presidential Suite',
    nameMm: 'Presidential Suite',
    slug: 'presidential-suite',
    category: 'Presidential Suite',
    descriptionEn:
      'The pinnacle of LuxeStay. Occupying the entire penthouse level, the Presidential Suite offers a grand salon, private dining for eight, a jacuzzi terrace, a study and dedicated butler quarters — an address reserved for heads of state and those who travel like them.',
    descriptionMm:
      'LuxeStay ၏ အမြင့်ဆုံးသော အခန်းဖြစ်ပါသည်။ Penthouse အလွှာတစ်ခုလုံးကို နေရာယူထားပြီး ဧည့်ခန်းကြီး၊ သီးသန့် စားပွဲခန်း၊ Jacuzzi လသာဆောင်၊ စာဖတ်ခန်းနှင့် သီးသန့် Butler တို့ ပါဝင်ပါသည်။',
    basePrice: '1200.00',
    maxGuests: 4,
    bedType: 'California King',
    sizeSqm: 160,
    sortOrder: 5,
    amenities: ['wifi', 'breakfast', 'smart-tv', 'minibar', 'air-conditioning', 'safe', 'coffee-machine', 'bathtub', 'balcony', 'city-view', 'pool-access', 'lounge-access', 'jacuzzi', 'butler-service', 'workspace', 'soundproofing'],
    images: [img('photo-1616594039964-ae9021a400a0'), img('photo-1615874959474-d609969a20ed'), img('photo-1600585154340-be6161a56a0c')],
    rooms: [{ roomNumber: 'PH1', floor: 5 }],
  },
];

async function seedPermissionsAndRoles() {
  for (const permission of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { key: permission.key },
      update: { group: permission.group, description: permission.description },
      create: permission,
    });
  }
  const allPermissions = await prisma.permission.findMany();
  const permissionIdByKey = new Map(allPermissions.map((p) => [p.key, p.id]));

  for (const roleName of ['OWNER', 'MANAGER', 'RECEPTIONIST', 'ACCOUNTANT']) {
    const existing = await prisma.role.findUnique({ where: { name: roleName }, include: { permissions: true } });
    const role = existing ?? (await prisma.role.create({
      data: {
        name: roleName,
        description: DEFAULT_ROLE_DESCRIPTIONS[roleName],
        isSystem: true,
        isProtected: roleName === 'OWNER',
      },
    }));
    if (existing) {
      await prisma.role.update({
        where: { id: role.id },
        data: {
          description: existing.description ?? DEFAULT_ROLE_DESCRIPTIONS[roleName],
          isSystem: true,
          isProtected: roleName === 'OWNER',
          deletedAt: null,
        },
      });
    }
    if (!existing || existing.permissions.length === 0) {
      const keys = DEFAULT_ROLE_PERMISSIONS[roleName] ?? [];
      for (const key of keys) {
        const permissionId = permissionIdByKey.get(key);
        if (!permissionId) continue;
        await prisma.rolePermission.upsert({
          where: { roleId_permissionId: { roleId: role.id, permissionId } },
          update: {},
          create: { roleId: role.id, permissionId },
        });
      }
    }
  }
  console.log('✓ permissions and default roles');
}

async function seedUser(input: {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  userType: 'CUSTOMER' | 'STAFF';
  phone?: string;
  jobTitle?: string;
  roleNames?: string[];
}) {
  const email = input.email.toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });
  let user = existing;
  if (!user) {
    user = await prisma.user.create({
      data: {
        email,
        passwordHash: await hashPassword(input.password),
        firstName: input.firstName,
        lastName: input.lastName,
        phone: input.phone,
        userType: input.userType,
        jobTitle: input.jobTitle,
        emailVerifiedAt: new Date(),
      },
    });
  }
  for (const roleName of input.roleNames ?? []) {
    const role = await prisma.role.findUnique({ where: { name: roleName } });
    if (!role) continue;
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: user.id, roleId: role.id } },
      update: {},
      create: { userId: user.id, roleId: role.id },
    });
  }
  return user;
}

async function seedHotel() {
  const existing = await prisma.hotel.findFirst();
  if (existing) return existing;
  const hotel = await prisma.hotel.create({
    data: {
      name: 'LuxeStay Grand Yangon',
      tagline: 'Where timeless elegance meets modern luxury',
      descriptionEn:
        'Rising above the golden skyline of Yangon, LuxeStay Grand is an urban resort of 19 meticulously designed rooms and suites. From handcrafted interiors and a rooftop infinity pool to a Michelin-inspired restaurant and a serene spa, every detail is composed for guests who expect the extraordinary.',
      descriptionMm:
        'ရန်ကုန်မြို့၏ ရွှေရောင်ကောင်းကင်ယံထက်တွင် တည်ရှိသော LuxeStay Grand သည် ဂရုတစိုက် ဖန်တီးထားသည့် အခန်းနှင့် Suite 19 ခန်းပါဝင်သော မြို့တော်အလယ်ရှိ အပန်းဖြေစခန်းတစ်ခုဖြစ်ပါသည်။ လက်မှုပညာဖြင့် ပြင်ဆင်ထားသော အတွင်းခန်းများ၊ အမိုးပေါ် Infinity Pool၊ ထူးခြားသော စားသောက်ဆိုင်နှင့် ငြိမ်းချမ်းသော Spa တို့ဖြင့် ဧည့်သည်များကို ထူးခြားသော အတွေ့အကြုံကို ပေးစွမ်းပါသည်။',
      starRating: 5,
      email: 'reservations@luxestay.com',
      phone: '+95 1 234 5678',
      address: '18 Kaba Aye Pagoda Road, Golden Valley',
      city: 'Yangon',
      country: 'Myanmar',
      coverImageUrl: img('photo-1566073771259-6a8506099945', 2000),
      currency: 'USD',
      checkInTime: '14:00',
      checkOutTime: '12:00',
      taxRatePercent: '10.00',
      serviceChargePercent: '5.00',
      freeCancellationHours: 48,
      cancellationFeePercent: '50.00',
      cancellationPolicyEn:
        'Free cancellation up to 48 hours before check-in. Cancellations made within 48 hours of check-in are subject to a fee equal to 50% of the total booking value. No-shows are charged in full.',
      cancellationPolicyMm:
        'Check-in မပြုလုပ်မီ ၄၈ နာရီအလိုအထိ အခကြေးငွေမယူဘဲ ပယ်ဖျက်နိုင်ပါသည်။ ၄၈ နာရီအတွင်း ပယ်ဖျက်ပါက စုစုပေါင်းကျသင့်ငွေ၏ ၅၀% ကို ကောက်ခံပါမည်။ No-show ဖြစ်ပါက အပြည့်အဝ ကောက်ခံပါမည်။',
      latitude: 16.8205,
      longitude: 96.1735,
    },
  });
  console.log('✓ hotel profile');
  return hotel;
}

async function seedRooms() {
  for (const amenity of AMENITIES) {
    await prisma.amenity.upsert({ where: { key: amenity.key }, update: { name: amenity.name, nameMm: amenity.nameMm, icon: amenity.icon }, create: amenity });
  }
  const amenities = await prisma.amenity.findMany();
  const amenityIdByKey = new Map(amenities.map((a) => [a.key, a.id]));

  const roomTypeBySlug = new Map<string, { id: string; name: string; basePrice: string; maxGuests: number }>();
  const roomIdByNumber = new Map<string, string>();

  for (const seed of ROOM_TYPES) {
    let roomType = await prisma.roomType.findUnique({ where: { slug: seed.slug } });
    if (!roomType) {
      roomType = await prisma.roomType.create({
        data: {
          name: seed.name,
          nameMm: seed.nameMm,
          slug: seed.slug,
          category: seed.category,
          descriptionEn: seed.descriptionEn,
          descriptionMm: seed.descriptionMm,
          basePrice: seed.basePrice,
          maxGuests: seed.maxGuests,
          bedType: seed.bedType,
          sizeSqm: seed.sizeSqm,
          sortOrder: seed.sortOrder,
        },
      });
    }
    roomTypeBySlug.set(seed.slug, { id: roomType.id, name: seed.name, basePrice: seed.basePrice, maxGuests: seed.maxGuests });

    for (const key of seed.amenities) {
      const amenityId = amenityIdByKey.get(key);
      if (!amenityId) continue;
      await prisma.roomAmenity.upsert({
        where: { roomTypeId_amenityId: { roomTypeId: roomType.id, amenityId } },
        update: {},
        create: { roomTypeId: roomType.id, amenityId },
      });
    }

    const existingImages = await prisma.roomImage.count({ where: { roomTypeId: roomType.id } });
    if (existingImages === 0) {
      for (let i = 0; i < seed.images.length; i += 1) {
        await prisma.roomImage.create({
          data: {
            roomTypeId: roomType.id,
            url: seed.images[i],
            altEn: `${seed.name} - view ${i + 1}`,
            altMm: `${seed.nameMm} - ပုံ ${i + 1}`,
            sortOrder: i,
            isPrimary: i === 0,
          },
        });
      }
    }

    for (const roomSeed of seed.rooms) {
      const room = await prisma.room.upsert({
        where: { roomNumber: roomSeed.roomNumber },
        update: {},
        create: {
          roomNumber: roomSeed.roomNumber,
          roomTypeId: roomType.id,
          floor: roomSeed.floor,
          status: roomSeed.status ?? 'AVAILABLE',
        },
      });
      roomIdByNumber.set(room.roomNumber, room.id);
    }
  }
  console.log('✓ amenities, room categories, rooms and images');
  return { roomTypeBySlug, roomIdByNumber };
}

interface DemoBookingInput {
  reference: string;
  customerId: string;
  roomTypeSlug: string;
  roomNumbers: string[];
  checkInOffset: number;
  checkOutOffset: number;
  adults: number;
  children?: number;
  status: 'PENDING' | 'CONFIRMED' | 'CHECKED_IN' | 'CHECKED_OUT' | 'CANCELLED' | 'NO_SHOW';
  payment: {
    method: 'PAY_AT_HOTEL' | 'ONLINE';
    provider: 'MANUAL' | 'SANDBOX';
    status: 'UNPAID' | 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED' | 'PARTIALLY_REFUNDED';
    paidAtOffsetDays?: number;
    providerRef?: string;
    refundedAmount?: string;
  };
  cancelled?: boolean;
  checkedInAtOffsetDays?: number;
  checkedOutAtOffsetDays?: number;
  review?: { rating: number; title: string; comment: string };
  guest: { firstName: string; lastName: string; email: string; phone: string; country: string };
  createdAtOffsetDays?: number;
}

async function seedDemoBookings(
  hotel: { id: string; taxRatePercent: import('@prisma/client').Prisma.Decimal; serviceChargePercent: import('@prisma/client').Prisma.Decimal; currency: string },
  customers: Record<string, string>,
  rooms: { roomTypeBySlug: Map<string, { id: string; name: string; basePrice: string; maxGuests: number }>; roomIdByNumber: Map<string, string> },
) {
  const existing = await prisma.booking.count();
  if (existing > 0) {
    console.log('• bookings already exist — skipping demo bookings');
    return;
  }
  const today = hotelTodayDate();
  const dateAt = (offset: number) => formatDateOnly(addDays(today, offset));

  const inputs: DemoBookingInput[] = [
    {
      reference: 'LX-SEED01', customerId: customers.guest, roomTypeSlug: 'deluxe-room', roomNumbers: ['201'],
      checkInOffset: -60, checkOutOffset: -58, adults: 2, status: 'CHECKED_OUT',
      payment: { method: 'ONLINE', provider: 'SANDBOX', status: 'PAID', paidAtOffsetDays: -61, providerRef: 'SBX-SEED-01' },
      checkedInAtOffsetDays: -60, checkedOutAtOffsetDays: -58,
      review: { rating: 5, title: 'A perfect city escape', comment: 'From the welcome tea to the turndown service, everything felt effortless. The Deluxe Room was immaculate and the bed was heavenly.' },
      guest: { firstName: 'Thiri', lastName: 'Aung', email: 'guest@luxestay.com', phone: '+95 9 111 222 333', country: 'Myanmar' },
      createdAtOffsetDays: -62,
    },
    {
      reference: 'LX-SEED02', customerId: customers.sophia, roomTypeSlug: 'signature-suite', roomNumbers: ['401'],
      checkInOffset: -40, checkOutOffset: -37, adults: 2, children: 1, status: 'CHECKED_OUT',
      payment: { method: 'ONLINE', provider: 'SANDBOX', status: 'PAID', paidAtOffsetDays: -41, providerRef: 'SBX-SEED-02' },
      checkedInAtOffsetDays: -40, checkedOutAtOffsetDays: -37,
      review: { rating: 5, title: 'Unforgettable family stay', comment: 'The Signature Suite is enormous and beautifully appointed. Our butler anticipated everything before we asked. The infinity pool at sunset is a must.' },
      guest: { firstName: 'Sophia', lastName: 'Laurent', email: 'sophia@example.com', phone: '+33 6 12 34 56 78', country: 'France' },
      createdAtOffsetDays: -45,
    },
    {
      reference: 'LX-SEED03', customerId: customers.daniel, roomTypeSlug: 'executive-room', roomNumbers: ['301'],
      checkInOffset: -25, checkOutOffset: -24, adults: 1, status: 'CHECKED_OUT',
      payment: { method: 'PAY_AT_HOTEL', provider: 'MANUAL', status: 'PAID', paidAtOffsetDays: -24 },
      checkedInAtOffsetDays: -25, checkedOutAtOffsetDays: -24,
      review: { rating: 5, title: 'Best business hotel in Yangon', comment: 'Fast Wi-Fi, a proper desk and lounge access that actually adds value. Check-in took two minutes. I will be back every quarter.' },
      guest: { firstName: 'Daniel', lastName: 'Chen', email: 'daniel@example.com', phone: '+65 8123 4567', country: 'Singapore' },
      createdAtOffsetDays: -28,
    },
    {
      reference: 'LX-SEED04', customerId: customers.aiko, roomTypeSlug: 'presidential-suite', roomNumbers: ['PH1'],
      checkInOffset: -15, checkOutOffset: -13, adults: 2, status: 'CHECKED_OUT',
      payment: { method: 'ONLINE', provider: 'SANDBOX', status: 'PAID', paidAtOffsetDays: -16, providerRef: 'SBX-SEED-04' },
      checkedInAtOffsetDays: -15, checkedOutAtOffsetDays: -13,
      review: { rating: 5, title: 'Simply extraordinary', comment: 'The Presidential Suite is a private palace. The jacuzzi terrace overlooking the Shwedagon Pagoda at night was worth every penny.' },
      guest: { firstName: 'Aiko', lastName: 'Tanaka', email: 'aiko@example.com', phone: '+81 90 1234 5678', country: 'Japan' },
      createdAtOffsetDays: -20,
    },
    {
      reference: 'LX-SEED05', customerId: customers.guest, roomTypeSlug: 'deluxe-room', roomNumbers: ['202'],
      checkInOffset: 10, checkOutOffset: 12, adults: 2, status: 'CONFIRMED',
      payment: { method: 'PAY_AT_HOTEL', provider: 'MANUAL', status: 'UNPAID' },
      guest: { firstName: 'Thiri', lastName: 'Aung', email: 'guest@luxestay.com', phone: '+95 9 111 222 333', country: 'Myanmar' },
      createdAtOffsetDays: -1,
    },
    {
      reference: 'LX-SEED06', customerId: customers.sophia, roomTypeSlug: 'executive-room', roomNumbers: ['302'],
      checkInOffset: 3, checkOutOffset: 6, adults: 2, status: 'CONFIRMED',
      payment: { method: 'ONLINE', provider: 'SANDBOX', status: 'PAID', paidAtOffsetDays: -2, providerRef: 'SBX-SEED-06' },
      guest: { firstName: 'Sophia', lastName: 'Laurent', email: 'sophia@example.com', phone: '+33 6 12 34 56 78', country: 'France' },
      createdAtOffsetDays: -2,
    },
    {
      reference: 'LX-SEED07', customerId: customers.guest, roomTypeSlug: 'standard-room', roomNumbers: ['101'],
      checkInOffset: 0, checkOutOffset: 2, adults: 1, status: 'CHECKED_IN',
      payment: { method: 'PAY_AT_HOTEL', provider: 'MANUAL', status: 'PAID', paidAtOffsetDays: 0 },
      checkedInAtOffsetDays: 0,
      guest: { firstName: 'Thiri', lastName: 'Aung', email: 'guest@luxestay.com', phone: '+95 9 111 222 333', country: 'Myanmar' },
      createdAtOffsetDays: -3,
    },
    {
      reference: 'LX-SEED08', customerId: customers.daniel, roomTypeSlug: 'standard-room', roomNumbers: ['102'],
      checkInOffset: -2, checkOutOffset: 0, adults: 1, status: 'CHECKED_IN',
      payment: { method: 'ONLINE', provider: 'SANDBOX', status: 'PAID', paidAtOffsetDays: -3, providerRef: 'SBX-SEED-08' },
      checkedInAtOffsetDays: -2,
      guest: { firstName: 'Daniel', lastName: 'Chen', email: 'daniel@example.com', phone: '+65 8123 4567', country: 'Singapore' },
      createdAtOffsetDays: -4,
    },
    {
      reference: 'LX-SEED09', customerId: customers.guest, roomTypeSlug: 'deluxe-room', roomNumbers: ['203'],
      checkInOffset: 20, checkOutOffset: 22, adults: 2, status: 'PENDING',
      payment: { method: 'ONLINE', provider: 'SANDBOX', status: 'PENDING', providerRef: 'SBX-SEED-09' },
      guest: { firstName: 'Thiri', lastName: 'Aung', email: 'guest@luxestay.com', phone: '+95 9 111 222 333', country: 'Myanmar' },
      createdAtOffsetDays: 0,
    },
    {
      reference: 'LX-SEED10', customerId: customers.aiko, roomTypeSlug: 'standard-room', roomNumbers: ['103'],
      checkInOffset: -5, checkOutOffset: -4, adults: 2, status: 'CANCELLED', cancelled: true,
      payment: { method: 'ONLINE', provider: 'SANDBOX', status: 'REFUNDED', paidAtOffsetDays: -7, providerRef: 'SBX-SEED-10' },
      guest: { firstName: 'Aiko', lastName: 'Tanaka', email: 'aiko@example.com', phone: '+81 90 1234 5678', country: 'Japan' },
      createdAtOffsetDays: -8,
    },
    {
      reference: 'LX-SEED11', customerId: customers.guest, roomTypeSlug: 'standard-room', roomNumbers: ['104'],
      checkInOffset: 15, checkOutOffset: 17, adults: 2, status: 'CONFIRMED',
      payment: { method: 'PAY_AT_HOTEL', provider: 'MANUAL', status: 'UNPAID' },
      guest: { firstName: 'Thiri', lastName: 'Aung', email: 'guest@luxestay.com', phone: '+95 9 111 222 333', country: 'Myanmar' },
      createdAtOffsetDays: -1,
    },
    {
      reference: 'LX-SEED12', customerId: customers.daniel, roomTypeSlug: 'deluxe-room', roomNumbers: ['204'],
      checkInOffset: -90, checkOutOffset: -88, adults: 2, status: 'CHECKED_OUT',
      payment: { method: 'ONLINE', provider: 'SANDBOX', status: 'PAID', paidAtOffsetDays: -91, providerRef: 'SBX-SEED-12' },
      checkedInAtOffsetDays: -90, checkedOutAtOffsetDays: -88,
      guest: { firstName: 'Daniel', lastName: 'Chen', email: 'daniel@example.com', phone: '+65 8123 4567', country: 'Singapore' },
      createdAtOffsetDays: -92,
    },
    {
      reference: 'LX-SEED13', customerId: customers.sophia, roomTypeSlug: 'standard-room', roomNumbers: ['105'],
      checkInOffset: -1, checkOutOffset: 2, adults: 1, status: 'CHECKED_IN',
      payment: { method: 'ONLINE', provider: 'SANDBOX', status: 'PAID', paidAtOffsetDays: -2, providerRef: 'SBX-SEED-13' },
      checkedInAtOffsetDays: -1,
      guest: { firstName: 'Sophia', lastName: 'Laurent', email: 'sophia@example.com', phone: '+33 6 12 34 56 78', country: 'France' },
      createdAtOffsetDays: -3,
    },
    {
      reference: 'LX-SEED14', customerId: customers.daniel, roomTypeSlug: 'deluxe-room', roomNumbers: ['201'],
      checkInOffset: 0, checkOutOffset: 3, adults: 2, status: 'CONFIRMED',
      payment: { method: 'ONLINE', provider: 'SANDBOX', status: 'PAID', paidAtOffsetDays: 0, providerRef: 'SBX-SEED-14' },
      guest: { firstName: 'Daniel', lastName: 'Chen', email: 'daniel@example.com', phone: '+65 8123 4567', country: 'Singapore' },
      createdAtOffsetDays: -1,
    },
  ];

  for (const input of inputs) {
    const rt = rooms.roomTypeBySlug.get(input.roomTypeSlug);
    if (!rt) continue;
    const checkInDate = parseDateOnly(dateAt(input.checkInOffset));
    const checkOutDate = parseDateOnly(dateAt(input.checkOutOffset));
    const nights = nightsBetween(checkInDate, checkOutDate);
    const roomsCount = input.roomNumbers.length;
    const price = calculateBookingPrice({
      basePrice: rt.basePrice,
      nights,
      rooms: roomsCount,
      taxRatePercent: hotel.taxRatePercent,
      serviceChargePercent: hotel.serviceChargePercent,
    });
    const isActiveHold = !input.cancelled;
    const paidAt = input.payment.paidAtOffsetDays !== undefined ? new Date(Date.now() + input.payment.paidAtOffsetDays * 86_400_000) : null;
    const createdAt = new Date(Date.now() + (input.createdAtOffsetDays ?? 0) * 86_400_000);
    const refundedAmount = input.payment.refundedAmount ?? (input.payment.status === 'REFUNDED' ? price.totalAmount.toFixed(2) : '0');

    await prisma.booking.create({
      data: {
        reference: input.reference,
        customerId: input.customerId,
        status: input.status,
        checkInDate,
        checkOutDate,
        nights,
        adults: input.adults,
        children: input.children ?? 0,
        roomsCount,
        roomTypeId: rt.id,
        roomTypeName: rt.name,
        subtotal: price.subtotal,
        taxAmount: price.taxAmount,
        serviceCharge: price.serviceCharge,
        totalAmount: price.totalAmount,
        currency: hotel.currency,
        source: 'WEBSITE',
        createdAt,
        ...(input.cancelled
          ? { cancelledAt: new Date(checkInDate.getTime() - 3 * 86_400_000), cancellationReason: 'Change of travel plans', refundAmount: refundedAmount }
          : {}),
        ...(input.checkedInAtOffsetDays !== undefined
          ? { checkedInAt: new Date(Date.now() + input.checkedInAtOffsetDays * 86_400_000) }
          : {}),
        ...(input.checkedOutAtOffsetDays !== undefined
          ? { checkedOutAt: new Date(Date.now() + input.checkedOutAtOffsetDays * 86_400_000) }
          : {}),
        guest: {
          create: {
            firstName: input.guest.firstName,
            lastName: input.guest.lastName,
            email: input.guest.email,
            phone: input.guest.phone,
            country: input.guest.country,
          },
        },
        rooms: {
          create: input.roomNumbers.map((roomNumber) => {
            const roomId = rooms.roomIdByNumber.get(roomNumber);
            if (!roomId) throw new Error(`Seed room ${roomNumber} not found`);
            return {
              roomId,
              roomTypeId: rt.id,
              checkInDate,
              checkOutDate,
              isActive: isActiveHold,
              ratePerNight: price.nightlyRate,
              nights,
              lineTotal: price.nightlyRate.times(nights),
            };
          }),
        },
        payments: {
          create: {
            amount: price.totalAmount,
            currency: hotel.currency,
            method: input.payment.method,
            provider: input.payment.provider,
            status: input.payment.status,
            providerRef: input.payment.providerRef ?? null,
            paidAt: input.payment.status === 'PAID' || input.payment.status === 'REFUNDED' ? paidAt : null,
            refundedAmount,
            events: {
              create: [
                { type: 'PAYMENT_CREATED', amount: price.totalAmount, note: 'Payment record created (seed data)', createdAt },
                ...(input.payment.status === 'PAID' || input.payment.status === 'REFUNDED'
                  ? [{ type: input.payment.method === 'ONLINE' ? 'PAYMENT_SUCCEEDED' : 'PAYMENT_RECORDED', amount: price.totalAmount, note: 'Payment received (seed data)', createdAt: paidAt ?? createdAt }]
                  : []),
                ...(input.payment.status === 'REFUNDED'
                  ? [{ type: 'REFUND_ISSUED', amount: refundedAmount, note: 'Full refund issued (seed data)', createdAt: new Date(checkInDate.getTime() - 3 * 86_400_000) }]
                  : []),
              ],
            },
          },
        },
        ...(input.review
          ? {
              review: {
                create: {
                  customerId: input.customerId,
                  roomTypeId: rt.id,
                  rating: input.review.rating,
                  title: input.review.title,
                  comment: input.review.comment,
                  isPublished: true,
                },
              },
            }
          : {}),
      },
    });
  }
  console.log(`✓ ${inputs.length} demo bookings, payments and ${inputs.filter((i) => i.review).length} reviews`);
}

async function main() {
  console.log('Seeding LuxeStay database...');
  await seedPermissionsAndRoles();

  const owner = await seedUser({
    email: env.SEED_OWNER_EMAIL,
    password: env.SEED_OWNER_PASSWORD,
    firstName: 'Eleanor', lastName: 'Win', userType: 'STAFF', jobTitle: 'Hotel Owner', roleNames: ['OWNER'],
    phone: '+95 9 500 000 001',
  });
  await seedUser({
    email: 'manager@luxestay.com', password: env.SEED_STAFF_PASSWORD, firstName: 'Aung', lastName: 'Min',
    userType: 'STAFF', jobTitle: 'General Manager', roleNames: ['MANAGER'], phone: '+95 9 500 000 002',
  });
  await seedUser({
    email: 'reception@luxestay.com', password: env.SEED_STAFF_PASSWORD, firstName: 'May', lastName: 'Thandar',
    userType: 'STAFF', jobTitle: 'Front Desk Supervisor', roleNames: ['RECEPTIONIST'], phone: '+95 9 500 000 003',
  });
  await seedUser({
    email: 'accounts@luxestay.com', password: env.SEED_STAFF_PASSWORD, firstName: 'Kyaw', lastName: 'Zin',
    userType: 'STAFF', jobTitle: 'Finance Manager', roleNames: ['ACCOUNTANT'], phone: '+95 9 500 000 004',
  });
  console.log(`✓ staff accounts (owner: ${owner.email})`);

  const guest = await seedUser({
    email: 'guest@luxestay.com', password: env.SEED_CUSTOMER_PASSWORD, firstName: 'Thiri', lastName: 'Aung',
    userType: 'CUSTOMER', phone: '+95 9 111 222 333',
  });
  const sophia = await seedUser({
    email: 'sophia@example.com', password: env.SEED_CUSTOMER_PASSWORD, firstName: 'Sophia', lastName: 'Laurent',
    userType: 'CUSTOMER', phone: '+33 6 12 34 56 78',
  });
  const daniel = await seedUser({
    email: 'daniel@example.com', password: env.SEED_CUSTOMER_PASSWORD, firstName: 'Daniel', lastName: 'Chen',
    userType: 'CUSTOMER', phone: '+65 8123 4567',
  });
  const aiko = await seedUser({
    email: 'aiko@example.com', password: env.SEED_CUSTOMER_PASSWORD, firstName: 'Aiko', lastName: 'Tanaka',
    userType: 'CUSTOMER', phone: '+81 90 1234 5678',
  });
  console.log('✓ demo customer accounts');

  const hotel = await seedHotel();
  const rooms = await seedRooms();
  await seedDemoBookings(
    hotel,
    { guest: guest.id, sophia: sophia.id, daniel: daniel.id, aiko: aiko.id },
    rooms,
  );

  console.log('\nSeed complete. Demo credentials:');
  console.log(`  Owner:        ${env.SEED_OWNER_EMAIL} / ${env.SEED_OWNER_PASSWORD}`);
  console.log(`  Manager:      manager@luxestay.com / ${env.SEED_STAFF_PASSWORD}`);
  console.log(`  Receptionist: reception@luxestay.com / ${env.SEED_STAFF_PASSWORD}`);
  console.log(`  Accountant:   accounts@luxestay.com / ${env.SEED_STAFF_PASSWORD}`);
  console.log(`  Customer:     guest@luxestay.com / ${env.SEED_CUSTOMER_PASSWORD}`);
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
