export interface DestinationItem {
  id: string;
  name: string;
  category:
    | "Gunung & Kawah"
    | "Taman Nasional"
    | "Pantai & Bahari"
    | "Hutan & Alam"
    | "Budaya & Edukasi";
  image: string;
  location: string;
  bestTime: string;
  tagline: string;
  description: string;
  highlights: string[];
  packageQuery: string;
}

export const DESTINATIONS: DestinationItem[] = [
  {
    id: "kawah-ijen",
    name: "Kawah Ijen & Blue Fire",
    category: "Gunung & Kawah",
    image:
      "https://images.unsplash.com/photo-1544644181-1484b3fdfc62?w=1200&q=80&auto=format&fit=crop",
    location: "Perbatasan Banyuwangi - Bondowoso",
    bestTime: "00:00 - 06:00 WIB (Musim Kemarau Mei - Oktober)",
    tagline: "Fenomena Api Biru Abadi & Danau Asam Terbesar di Dunia",
    description:
      "Kawah Ijen terkenal di seluruh dunia karena fenomena langka Api Biru (Blue Fire) yang hanya ada dua di muka bumi. Nikmati pemandangan danau kawah berwarna toska dengan kawah belerang aktif dan hangatnya matahari terbit dari ketinggian 2.443 mdpl.",
    highlights: [
      "Api Biru (Blue Fire) alami di kawah belerang",
      "Sunrise spektakuler dengan panorama pegunungan",
      "Danau kawah asam berkilau toska",
      "Aktivitas penambang belerang tradisional",
    ],
    packageQuery: "Ijen",
  },
  {
    id: "taman-nasional-baluran",
    name: "Taman Nasional Baluran",
    category: "Taman Nasional",
    image:
      "https://images.unsplash.com/photo-1516426122078-c23e76319801?w=1200&q=80&auto=format&fit=crop",
    location: "Banyuputih, Situbondo - Banyuwangi",
    bestTime: "Pagi (06:00 - 09:00) atau Sore (15:00 - 17:00 WIB)",
    tagline: "Little Africa in Java — Eksotisme Savana Bekol & Hutan Mangrove",
    description:
      "Dijuluki 'Afrika-nya Pulau Jawa', Baluran menyajikan hamparan Savana Bekol seluas puluhan ribu hektare dengan latar megah Gunung Baluran. Rumah bagi kawanan banteng jawa, rusa timor, merak hijau, serta pantai berpasir putih Pantai Bama.",
    highlights: [
      "Savana Bekol luas dengan kawanan satwa liar",
      "Menara pandang panorama alam 360 derajat",
      "Pantai Bama berpasir putih dengan hutan mangrove",
      "Spot fotografi landscape eksotis layaknya safari Afrika",
    ],
    packageQuery: "Baluran",
  },
  {
    id: "hutan-de-djawatan",
    name: "Hutan De Djawatan Benculuk",
    category: "Hutan & Alam",
    image:
      "https://images.unsplash.com/photo-1448375240586-882707db888b?w=1200&q=80&auto=format&fit=crop",
    location: "Benculuk, Cluring, Banyuwangi",
    bestTime: "08:00 - 10:00 & 15:30 - 17:00 WIB",
    tagline: "Hutan Trembesi Raksasa Berlumut Bak Negeri Dongeng Lord of the Rings",
    description:
      "Kawasan hutan lindung dengan pepohonan trembesi purba raksasa yang diselimuti tanaman paku-pakuan epifit hijau. Suasana teduh dengan sinar matahari menembus kanopi dedaunan menghadirkan aura magis bak Hutan Fangorn.",
    highlights: [
      "Pohon trembesi raksasa berusia lebih dari 100 tahun",
      "Spot foto magis dengan berkas cahaya ray of light",
      "Suasana rindang, tenang, dan udara sejuk alami",
      "Wisata ramah keluarga dengan delman dan persewaan sepeda",
    ],
    packageQuery: "Djawatan",
  },
  {
    id: "pantai-pulau-merah",
    name: "Pantai Pulau Merah (Red Island)",
    category: "Pantai & Bahari",
    image:
      "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200&q=80&auto=format&fit=crop",
    location: "Sumberagung, Pesanggaran, Banyuwangi",
    bestTime: "16:00 - 18:00 WIB (Menjelang Terbenam Matahari)",
    tagline: "Pemandangan Matahari Terbenam Berbalut Bukit Merah Ikonik",
    description:
      "Pantai pesisir selatan dengan ciri khas bukit setinggi 200 meter berpasir kemerahan tepat di bibir pantai. Dikenal memiliki ombak konsisten yang ramah bagi peselancar pemula hingga menengah serta panorama sunset emas tercantik di Banyuwangi.",
    highlights: [
      "Spot sunset terbaik di pesisir selatan Banyuwangi",
      "Bukit Pulau Merah yang bisa didatangi saat air surut",
      "Ombak surfing ideal untuk pemula dan profesional",
      "Garis pantai panjang berpasir bersih dan deretan kafe santai",
    ],
    packageQuery: "Pulau Merah",
  },
  {
    id: "bangsring-underwater",
    name: "Bangsring Underwater (Bunder)",
    category: "Pantai & Bahari",
    image:
      "https://images.unsplash.com/photo-1544551763-46a013bb70d5?w=1200&q=80&auto=format&fit=crop",
    location: "Bangsring, Wongsorejo, Banyuwangi",
    bestTime: "07:30 - 12:00 WIB (Kondisi Ombak Tenang & Air Jernih)",
    tagline: "Konservasi Terumbu Karang, Rumah Apung, & Berenang dengan Hiu",
    description:
      "Kawasan konservasi biota laut binaan nelayan lokal yang sukses memulihkan terumbu karang Selat Bali. Wisatawan dapat snorkeling di perairan jernih, mengamati ribuan ikan hias jinak, dan berenang di sekitar Rumah Apung penangkaran ikan hiu.",
    highlights: [
      "Snorkeling terumbu karang warna-warni Selat Bali",
      "Rumah Apung di tengah laut dengan kolam konservasi hiu",
      "Penyewaan alat diving dan kano transparan",
      "Akses dekat menyeberang ke Pulau Tabuhan",
    ],
    packageQuery: "Bangsring",
  },
  {
    id: "teluk-hijau-sukamade",
    name: "Teluk Hijau & Sukamade (TN Meru Betiri)",
    category: "Taman Nasional",
    image:
      "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=1200&q=80&auto=format&fit=crop",
    location: "Sarongan, Pesanggaran, Banyuwangi",
    bestTime: "Sepanjang Tahun (Musim Penyu Bertelur: November - Maret)",
    tagline: "Pantai Alami Air Toska & Habitat Peneluran Penyu Raksasa",
    description:
      "Teluk tersembunyi berpasir putih lembut dengan air laut berwarna hijau toska menawan dikelilingi tebing hutan tropis rimbun. Lanjutkan petualangan off-road 4x4 menuju Pantai Sukamade untuk menyaksikan penyu raksasa bertelur di malam hari.",
    highlights: [
      "Teluk Hijau (Green Bay) dengan air laut gradasi hijau bening",
      "Petualangan off-road menembus hutan tropis rimba",
      "Pelepasan tukik (anak penyu) di Pantai Sukamade",
      "Konservasi penyu alami bertaraf internasional",
    ],
    packageQuery: "Teluk Hijau",
  },
];
