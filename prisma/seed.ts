import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local" });
loadEnv();

import bcrypt from "bcryptjs";
import { PrismaClient, Role, TripStatus, PricingType, TripScheduleStatus } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";

function getPrisma(): PrismaClient {
  const connectionString =
    process.env.DIRECT_URL ||
    process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error(
      "Seed gagal: DATABASE_URL atau DIRECT_URL tidak ditemukan pada environment (.env / .env.local)."
    );
  }

  const cleanUrl = new URL(connectionString);
  cleanUrl.searchParams.delete("sslmode");

  const pool = new pg.Pool({
    connectionString: cleanUrl.toString(),
    ssl: { rejectUnauthorized: false },
  });

  const adapter = new PrismaPg(pool);
  return new PrismaClient({ adapter });
}

const prisma = getPrisma();

async function main() {
  console.log("🌱 Memulai seeding development Banyuwangi Trip...");

  // 1. Password hash menggunakan bcryptjs (10 rounds)
  const isProduction = process.env.NODE_ENV === "production";
  const seedPasswordEnv = process.env.SEED_DEFAULT_PASSWORD?.trim();

  if (isProduction && !seedPasswordEnv) {
    throw new Error(
      "FATAL: Eksekusi seed di lingkungan produksi DITOLAK. Variabel SEED_DEFAULT_PASSWORD wajib disediakan secara eksplisit untuk mencegah penggunaan kredensial default pada database publik."
    );
  }

  const salt = await bcrypt.genSalt(10);
  const defaultPassword = seedPasswordEnv || "BanyuwangiTrip2026!";
  const passwordHash = await bcrypt.hash(defaultPassword, salt);

  // 2. Akun Administrator
  const adminEmail = process.env.SEED_ADMIN_EMAIL || "admin@banyuwangitrip.com";
  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      role: Role.ADMIN,
      isSuspended: false,
      emailVerified: true,
    },
    create: {
      email: adminEmail,
      name: "Admin Utama Banyuwangi Trip",
      passwordHash,
      role: Role.ADMIN,
      phone: "081234567890",
      emailVerified: true,
      isSuspended: false,
    },
  });
  console.log(`✅ Admin terkonfigurasi: ${admin.email} (Role: ${admin.role})`);

  // 3. Akun Buyer Pengujian
  const buyerEmail = process.env.SEED_BUYER_EMAIL || "buyer@banyuwangitrip.com";
  const buyer = await prisma.user.upsert({
    where: { email: buyerEmail },
    update: {
      role: Role.BUYER,
      isSuspended: false,
      emailVerified: true,
    },
    create: {
      email: buyerEmail,
      name: "Budi Penjelajah",
      passwordHash,
      role: Role.BUYER,
      phone: "081298765432",
      emailVerified: true,
      isSuspended: false,
    },
  });
  console.log(`✅ Buyer terkonfigurasi: ${buyer.email} (Role: ${buyer.role})`);

  // 4. Paket Wisata Contoh 1: Kawah Ijen & Blue Fire
  const tripIjen = await prisma.trip.upsert({
    where: { slug: "midnight-tour-kawah-ijen-blue-fire" },
    update: {
      status: TripStatus.PUBLISHED,
      isFeatured: true,
    },
    create: {
      slug: "midnight-tour-kawah-ijen-blue-fire",
      title: "Midnight Tour Kawah Ijen & Fenomena Api Biru (Blue Fire)",
      tagline: "Saksikan salah satu dari dua fenomena api biru alami terbesar di dunia dan danau asam toska",
      description:
        "Petualangan tengah malam mendaki Gunung Ijen Banyuwangi. Anda akan dipandu oleh pemandu lokal profesional berlisensi untuk menyaksikan fenomena alam langka Blue Fire (Api Biru), aktivitas penambang belerang tradisional, serta menikmati panorama matahari terbit memukau di atas danau kawah asam berwarna toska.",
      category: "Gunung & Petualangan",
      durationDays: 1,
      durationNights: 0,
      durationLabel: "1 Hari (Midnight)",
      meetingPointName: "Stasiun Karangasem / Area Banyuwangi Kota",
      meetingPointAddress: "Jl. Stasiun Karangasem, Bakungan, Kec. Glagah, Kabupaten Banyuwangi",
      includes: [
        "Transportasi PP Antar-Jemput (Jeep 4WD / Mobil AC)",
        "Tiket Masuk Resmi TWA Kawah Ijen",
        "Pemandu Lokal Berlisensi",
        "Masker Gas Respirator Standar",
        "Senter / Headlamp",
        "Air Mineral & P3K",
      ],
      excludes: [
        "Pengeluaran Pribadi",
        "Sewa Troli / Gerobak Dorong Kawah Ijen",
        "Tip untuk Pemandu / Supir (Sukarela)",
      ],
      highlights: [
        "Fenomena langka Api Biru (Blue Fire) terpopuler di dunia",
        "Panorama danau kawah kawah asam toska terbesar di dunia",
        "Pemandangan sunrise spektakuler dari puncak Gunung Ijen",
        "Didampingi pemandu lokal asli penambang belerang",
      ],
      termsAndConditions:
        "Peserta wajib dalam kondisi fisik sehat, tidak memiliki riwayat penyakit asma akut atau gangguan jantung. Kenakan jaket tebal, sepatu trekking, dan sarung tangan.",
      cancellationPolicy:
        "Pembatalan lebih dari 7 hari sebelum keberangkatan berhak atas pengembalian dana 100%. Pembatalan 3-7 hari sebesar 50%. Pembatalan kurang dari 3 hari tidak dapat dikembalikan.",
      coverImage: "https://images.unsplash.com/photo-1588668214407-6ea9a6d8c272?auto=format&fit=crop&w=1200&q=80",
      status: TripStatus.PUBLISHED,
      isFeatured: true,
      sortOrder: 1,
      rating: 4.9,
      reviewCount: 38,
      packageTiers: {
        create: [
          {
            name: "Reguler Sharing Tour (Per Orang)",
            description: "Bergabung bersama wisatawan lain, cocok untuk solo traveler dan backpacker.",
            pricingType: PricingType.PER_PERSON,
            basePrice: 350000,
            minParticipants: 1,
            maxParticipants: 12,
            seatsPerUnit: 1,
            facilities: ["Transportasi Sharing", "Masker Gas", "Guide Bersama"],
            sortOrder: 1,
            isActive: true,
          },
          {
            name: "Private Jeep Group (Maks. 5 Orang)",
            description: "Mobil Jeep 4WD eksklusif untuk keluarga atau grup kecil tanpa digabung peserta lain.",
            pricingType: PricingType.PER_GROUP,
            basePrice: 1500000,
            minParticipants: 1,
            maxParticipants: 5,
            seatsPerUnit: 5,
            facilities: ["Jeep 4WD Privat", "Antar-Jemput Hotel Bebas Jam", "Guide Privat Eksklusif"],
            sortOrder: 2,
            isActive: true,
          },
        ],
      },
    },
    include: {
      packageTiers: true,
    },
  });

  const now = new Date();
  const scheduleDates = [3, 7, 14];
  for (const dayOffset of scheduleDates) {
    const departure = new Date(now.getTime() + dayOffset * 24 * 60 * 60 * 1000);
    departure.setHours(0, 30, 0, 0); // 00:30 WIB
    const returnDate = new Date(departure.getTime() + 8 * 60 * 60 * 1000);
    const cutoff = new Date(departure.getTime() - 12 * 60 * 60 * 1000);

    const schedule = await prisma.tripSchedule.create({
      data: {
        tripId: tripIjen.id,
        departureDate: departure,
        returnDate,
        maxQuota: 20,
        bookedCount: 0,
        heldCount: 0,
        status: TripScheduleStatus.OPEN,
        bookingCutoffAt: cutoff,
        allowLastMinute: true,
        requiresApprovalIfLastMinute: true,
      },
    });

    // Hubungkan schedule dengan package tiers
    for (const tier of tripIjen.packageTiers) {
      await prisma.tripSchedulePackage.create({
        data: {
          scheduleId: schedule.id,
          packageTierId: tier.id,
          isAvailable: true,
        },
      });
    }
  }
  console.log(`✅ Paket Trip 1 terkonfigurasi: "${tripIjen.title}" (+ Tiers & Jadwal Terhubung)`);

  // 5. Paket Wisata Contoh 2: Taman Nasional Baluran
  const tripBaluran = await prisma.trip.upsert({
    where: { slug: "explore-tn-baluran-africa-van-java" },
    update: {
      status: TripStatus.PUBLISHED,
      isFeatured: true,
    },
    create: {
      slug: "explore-tn-baluran-africa-van-java",
      title: "Explore Taman Nasional Baluran — Africa van Java",
      tagline: "Rasakan sensasi padang savana liar ala Afrika dan ketenangan hutan bakau Bama",
      description:
        "Jelajahi keindahan alam Taman Nasional Baluran yang terkenal sebagai 'Africa van Java'. Nikmati pemandangan padang savana Bekol yang luas dengan latar belakang Gunung Baluran, saksikan kawanan rusa, banteng jawa, dan burung merak liar, lalu bersantai di pesisir pantai Bama berpasir putih.",
      category: "Safari & Alam",
      durationDays: 1,
      durationNights: 0,
      durationLabel: "1 Hari Penuh",
      meetingPointName: "Pusat Kota Banyuwangi / Hotel Area",
      meetingPointAddress: "Area Lobi Hotel Tamu / Alun-alun Blambangan Banyuwangi",
      includes: [
        "Transportasi AC Nyaman PP",
        "Tiket Masuk Resmi Baluran",
        "Driver merangkap Guide Ramah",
        "Makan Siang Khas Lokal",
        "Air Mineral",
      ],
      excludes: ["Pengeluaran Pribadi", "Aktivitas Canoeing di Pantai Bama"],
      highlights: [
        "Savana Bekol dengan lanskap ikonik pohon bidara dan satwa liar",
        "Spot foto menara pandang Bekol 360 derajat",
        "Pantai Bama dan susur jembatan mangrove mangrove trail",
        "Hutan musim Evergreen yang rindang sepanjang perjalanan",
      ],
      coverImage: "https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=1200&q=80",
      status: TripStatus.PUBLISHED,
      isFeatured: true,
      sortOrder: 2,
      rating: 4.8,
      reviewCount: 24,
      packageTiers: {
        create: [
          {
            name: "Paket Jelajah Baluran (Per Orang)",
            description: "Tiket dan fasilitas lengkap perorangan.",
            pricingType: PricingType.PER_PERSON,
            basePrice: 285000,
            minParticipants: 1,
            maxParticipants: 15,
            seatsPerUnit: 1,
            facilities: ["Transportasi PP", "Tiket Baluran", "Makan Siang"],
            sortOrder: 1,
            isActive: true,
          },
        ],
      },
    },
    include: {
      packageTiers: true,
    },
  });

  for (const dayOffset of [4, 10]) {
    const departure = new Date(now.getTime() + dayOffset * 24 * 60 * 60 * 1000);
    departure.setHours(7, 30, 0, 0); // 07:30 WIB
    const returnDate = new Date(departure.getTime() + 9 * 60 * 60 * 1000);
    const cutoff = new Date(departure.getTime() - 24 * 60 * 60 * 1000);

    const schedule = await prisma.tripSchedule.create({
      data: {
        tripId: tripBaluran.id,
        departureDate: departure,
        returnDate,
        maxQuota: 15,
        bookedCount: 0,
        heldCount: 0,
        status: TripScheduleStatus.OPEN,
        bookingCutoffAt: cutoff,
        allowLastMinute: false,
        requiresApprovalIfLastMinute: true,
      },
    });

    for (const tier of tripBaluran.packageTiers) {
      await prisma.tripSchedulePackage.create({
        data: {
          scheduleId: schedule.id,
          packageTierId: tier.id,
          isAvailable: true,
        },
      });
    }
  }
  console.log(`✅ Paket Trip 2 terkonfigurasi: "${tripBaluran.title}" (+ Tiers & Jadwal Terhubung)`);

  // 6. Paket Wisata Contoh 3: Snorkeling Menjangan & Tabuhan
  const tripMenjangan = await prisma.trip.upsert({
    where: { slug: "snorkeling-pulau-menjangan-tabuhan" },
    update: {
      status: TripStatus.PUBLISHED,
      isFeatured: false,
    },
    create: {
      slug: "snorkeling-pulau-menjangan-tabuhan",
      title: "Underwater Paradise: Snorkeling Pulau Menjangan & Pulau Tabuhan",
      tagline: "Eksplorasi taman bawah laut berkelas dunia dengan koral terindah dan air sebening kaca",
      description:
        "Paket wisata bahari terbaik di Selat Bali. Anda akan menyeberang menggunakan perahu wisata dari Grand Watu Dodol menuju Pulau Menjangan (Taman Nasional Bali Barat) untuk snorkeling di terumbu karang dinding curam (wall diving) penuh terumbu karang hidup dan ikan warna-warni, dilanjutkan bermain pasir putih di Pulau Tabuhan.",
      category: "Bahari & Snorkeling",
      durationDays: 1,
      durationNights: 0,
      durationLabel: "1 Hari Penuh",
      meetingPointName: "Pantai Grand Watu Dodol (GWD)",
      meetingPointAddress: "Jl. Raya Situbondo KM 14, Bangsring, Wongsorejo, Kabupaten Banyuwangi",
      includes: [
        "Kapal Penyeberangan Wisata PP",
        "Set Alat Snorkeling Lengkap (Masker, Snorkel, Fin, Pelampung)",
        "Tiket Masuk Menjangan & Asuransi",
        "Dokumentasi Foto Underwater",
        "Guide Snorkeling / Rescue",
        "Makan Siang Kotak & Air Mineral",
      ],
      excludes: ["Transportasi Menuju Meeting Point GWD", "Keperluan Pribadi"],
      highlights: [
        "Spot coral reef terbaik Indonesia di Coral Garden Menjangan",
        "Dokumentasi foto aksi underwater bersama ikan hias",
        "Bersantai di daratan tak berpenghuni Pulau Tabuhan",
      ],
      coverImage: "https://images.unsplash.com/photo-1544551763-46a013bb70d5?auto=format&fit=crop&w=1200&q=80",
      status: TripStatus.PUBLISHED,
      isFeatured: false,
      sortOrder: 3,
      rating: 4.9,
      reviewCount: 19,
      packageTiers: {
        create: [
          {
            name: "Open Trip Bahari (Per Orang)",
            description: "Gabungan peserta perorangan dengan fasilitas lengkap.",
            pricingType: PricingType.PER_PERSON,
            basePrice: 325000,
            minParticipants: 1,
            maxParticipants: 20,
            seatsPerUnit: 1,
            facilities: ["Kapal Wisata", "Snorkel Set", "Foto Underwater", "Makan Siang"],
            sortOrder: 1,
            isActive: true,
          },
        ],
      },
    },
    include: {
      packageTiers: true,
    },
  });

  for (const dayOffset of [5, 12]) {
    const departure = new Date(now.getTime() + dayOffset * 24 * 60 * 60 * 1000);
    departure.setHours(8, 0, 0, 0); // 08:00 WIB
    const returnDate = new Date(departure.getTime() + 8 * 60 * 60 * 1000);
    const cutoff = new Date(departure.getTime() - 24 * 60 * 60 * 1000);

    const schedule = await prisma.tripSchedule.create({
      data: {
        tripId: tripMenjangan.id,
        departureDate: departure,
        returnDate,
        maxQuota: 20,
        bookedCount: 0,
        heldCount: 0,
        status: TripScheduleStatus.OPEN,
        bookingCutoffAt: cutoff,
        allowLastMinute: false,
        requiresApprovalIfLastMinute: true,
      },
    });

    for (const tier of tripMenjangan.packageTiers) {
      await prisma.tripSchedulePackage.create({
        data: {
          scheduleId: schedule.id,
          packageTierId: tier.id,
          isAvailable: true,
        },
      });
    }
  }
  console.log(`✅ Paket Trip 3 terkonfigurasi: "${tripMenjangan.title}" (+ Tiers & Jadwal Terhubung)`);

  console.log("🎉 Seeding selesai dengan sukses!");
}

main()
  .catch((e) => {
    console.error("❌ Error saat eksekusi seed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
