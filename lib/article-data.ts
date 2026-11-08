export interface Article {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  category: "Destinasi" | "Kuliner" | "Tips" | "Budaya";
  coverImage: string;
  readTime: string;
  publishedAt: string;
  authorName: string;
  authorRole: string;
}

// ─── Initial Informational Guide Articles (Matching Reference Website Topics) ───
export const INITIAL_ARTICLES: Article[] = [
  {
    id: "art-1",
    slug: "panduan-lengkap-liburan-banyuwangi-kereta-api",
    title: "Panduan Lengkap Liburan ke Banyuwangi Naik Kereta Api",
    excerpt: "Tips memilih stasiun tujuan di Banyuwangi, jadwal perjalanan nyaman, dan rute transit strategis menuju pusat wisata.",
    category: "Tips",
    coverImage: "https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=800&q=80",
    readTime: "4 min read",
    publishedAt: "24 Oktober 2025",
    authorName: "Tim Trip Banyuwangi",
    authorRole: "Travel Planner",
    content: `
Banyuwangi kini semakin mudah diakses melalui jalur kereta api dengan berbagai pilihan kelas dan stasiun pemberhentian. Bagi Anda yang baru pertama kali merencanakan liburan ke Sunrise of Java, berikut adalah panduan praktis memilih rute dan stasiun terbaik.

### Memilih Stasiun Tujuan
1. **Stasiun Banyuwangi Kota (Karangasem):** Sangat ideal bagi wisatawan yang menginap di area perkotaan atau ingin langsung melanjutkan perjalanan ke Kawah Ijen.
2. **Stasiun Ketapang:** Terletak tepat di dekat Pelabuhan Penyeberangan Ketapang, cocok jika rute Anda digabung dengan trip menuju Pulau Menjangan atau Bali Barat.

### Waktu Keberangkatan Terbaik
Untuk menikmati wisata midnight Kawah Ijen tanpa lelah, disarankan tiba di Banyuwangi pada sore hari. Anda memiliki cukup waktu untuk istirahat, mencicipi kuliner khas, sebelum pemandu menjemput pada tengah malam.
    `.trim(),
  },
  {
    id: "art-2",
    slug: "wajah-baru-pasar-induk-banyuwangi-kuliner-malam",
    title: "Wajah Baru Pasar Induk Banyuwangi & Destinasi Kuliner Malam",
    excerpt: "Menikmati aneka santapan khas Sego Tempong, Rujak Soto, dan suasana santai pusat jajanan tradisional Banyuwangi.",
    category: "Kuliner",
    coverImage: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=800&q=80",
    readTime: "3 min read",
    publishedAt: "22 Oktober 2025",
    authorName: "Tim Trip Banyuwangi",
    authorRole: "Local Guide",
    content: `
Kekayaan kuliner Banyuwangi menyajikan perpaduan cita rasa Jawa, Madura, dan Bali yang sangat unik. Ketika berkunjung ke Banyuwangi, mencicipi santapan khas malam hari adalah kewajiban yang tidak boleh dilewatkan.

### Kuliner Wajib Coba:
- **Sego Tempong:** Nasi hangat dengan lauk ikan laut goreng, tahu tempe, lalapan rebus, dan sambal ulek segar beraroma ranti yang pedas membakar lidah.
- **Rujak Soto:** Perpaduan unik antara bumbu rujak kacang petis dengan kuah soto daging babat gurih.
- **Pecel Pitik:** Ayam kampung panggang berlumur bumbu kelapa parut rempah khas upacara adat suku Osing.
    `.trim(),
  },
  {
    id: "art-3",
    slug: "pesona-festival-gandrung-sewu-panggung-budaya-banyuwangi",
    title: "Pesona Festival Gandrung Sewu: Panggung Budaya Spektakuler",
    excerpt: "Ribuan penari Gandrung menari serentak di tepi Pantai Marina Boom dengan latar megah Selat Bali.",
    category: "Budaya",
    coverImage: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=800&q=80",
    readTime: "5 min read",
    publishedAt: "18 Oktober 2025",
    authorName: "Tim Trip Banyuwangi",
    authorRole: "Budayawan Lokal",
    content: `
Festival Gandrung Sewu merupakan salah satu agenda pariwisata unggulan Banyuwangi yang masuk dalam Kharisma Event Nusantara (KEN) Kementerian Pariwisata.

Digelar di hamparan pasir Pantai Marina Boom, ribuan penari dari berbagai penjuru Banyuwangi menari dengan koreografi kolosal yang mengisahkan sejarah perjuangan rakyat Blambangan. Busana khas merah menyala dipadu ombak Selat Bali menciptakan momen visual yang luar biasa mengesankan bagi seluruh pengunjung.
    `.trim(),
  },
  {
    id: "art-4",
    slug: "eksplorasi-savana-bekol-baluran-tips-safari",
    title: "Eksplorasi Savana Bekol Baluran: Tips Safari Nyaman & Aman",
    excerpt: "Panduan lengkap mengunjungi Africa van Java, waktu terbaik melihat satwa liar, dan spot foto terbaik di menara pandang.",
    category: "Destinasi",
    coverImage: "https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=800&q=80",
    readTime: "4 min read",
    publishedAt: "15 Oktober 2025",
    authorName: "Tim Trip Banyuwangi",
    authorRole: "Ranger Companion",
    content: `
Taman Nasional Baluran menawarkan lanskap savana alami terluas di Pulau Jawa. Lanskap pohon bidara dengan latar Gunung Baluran memberikan sensasi petualangan layaknya di padang rumput Afrika.

### Tips Safari Baluran:
1. **Waktu Kunjungan:** Pagi hari pukul 06.00-09.00 atau sore hari pukul 15.00-17.00 adalah waktu satwa liar (banteng jawa, rusa, merak) keluar mencari makan.
2. **Pakaian:** Kenakan pakaian berbahan katun sejuk, kacamata hitam, dan topi lapangan karena suhu savana bisa cukup terik di siang hari.
3. **Pesisir Pantai Bama:** Usai menjelajahi savana, lanjutkan 3 km ke arah timur menuju Pantai Bama untuk bersantai di hutan mangrove trail.
    `.trim(),
  },
];

export function getArticlesByCategory(category?: string): Article[] {
  if (!category || category.toLowerCase() === "semua") {
    return INITIAL_ARTICLES;
  }
  return INITIAL_ARTICLES.filter(
    (art) => art.category.toLowerCase() === category.toLowerCase()
  );
}

export function getArticleBySlug(slug: string): Article | undefined {
  return INITIAL_ARTICLES.find((art) => art.slug === slug);
}

