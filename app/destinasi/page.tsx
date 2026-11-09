import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";

export const metadata: Metadata = {
  title: "Destinasi Wisata Banyuwangi — Panduan Eksplorasi The Sunrise of Java",
  description:
    "Jelajahi panduan lengkap destinasi wisata populer Banyuwangi: Kawah Ijen, Taman Nasional Baluran, Hutan De Djawatan, Teluk Hijau, Bangsring Underwater, hingga Pulau Merah.",
  openGraph: {
    title: "Destinasi Wisata Banyuwangi — The Sunrise of Java",
    description:
      "Temukan keajaiban alam Banyuwangi dari puncak gunung api hingga surga bahari bersama Banyuwangi Trip.",
  },
};

interface DestinationItem {
  id: string;
  name: string;
  category: "Gunung & Kawah" | "Taman Nasional" | "Pantai & Bahari" | "Hutan & Alam" | "Budaya & Edukasi";
  image: string;
  location: string;
  bestTime: string;
  tagline: string;
  description: string;
  highlights: string[];
  packageQuery: string;
}

const DESTINATIONS: DestinationItem[] = [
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

export default function DestinasiPage() {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-800">
      <Navbar />

      {/* ─── HERO SECTION ─── */}
      <section className="relative bg-slate-900 text-white overflow-hidden py-16 sm:py-24">
        {/* Background Overlay */}
        <div className="absolute inset-0 z-0">
          <Image
            src="https://images.unsplash.com/photo-1544644181-1484b3fdfc62?w=1600&q=80&auto=format&fit=crop"
            alt="Pemandangan Alam Banyuwangi"
            fill
            priority
            className="object-cover opacity-35"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-900/60 to-transparent" />
        </div>

        <div className="relative z-10 container-wide">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-400 bg-emerald-950/80 px-3 py-1 rounded-full border border-emerald-500/30 mb-3">
              <span>✦</span>
              <span>The Sunrise of Java</span>
            </span>
            <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold tracking-tight text-white leading-tight">
              Panduan Destinasi Wisata Banyuwangi
            </h1>
            <p className="mt-4 text-sm sm:text-base text-slate-200 leading-relaxed">
              Dari puncak gunung api dengan fenomena api biru abadi, eksotisme savana ala Afrika, hingga pesona laut toska dan hutan trembesi purba. Temukan destinasi terbaik untuk perjalanan Anda berikutnya.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                href="/packages"
                className="bg-sky-500 hover:bg-sky-600 text-white text-xs sm:text-sm font-bold px-5 py-2.5 rounded-xl shadow-md transition"
              >
                Lihat Semua Paket Wisata
              </Link>
              <Link
                href="/contact"
                className="bg-white/10 hover:bg-white/20 text-white border border-white/20 text-xs sm:text-sm font-semibold px-4 py-2.5 rounded-xl transition"
              >
                Konsultasi Rute Custom
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ─── BREADCRUMB ─── */}
      <section className="bg-white border-b border-slate-200/80 py-3">
        <div className="container-wide text-xs text-slate-500 flex items-center gap-1.5">
          <Link href="/" className="hover:text-emerald-700 transition font-medium">
            Beranda
          </Link>
          <span>/</span>
          <span className="text-slate-900 font-semibold">Destinasi Wisata</span>
        </div>
      </section>

      {/* ─── DAFTAR DESTINASI POPULER ─── */}
      <main className="flex-1 container-wide py-12 sm:py-16 space-y-12">
        <div className="text-center max-w-2xl mx-auto">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Destinasi Ikonik Banyuwangi
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-2">
            Setiap sudut Banyuwangi menyimpan keajaiban geologis dan keanekaragaman hayati yang kaya. Telusuri informasi daya tarik utama dan jadwal kunjungan terbaik di bawah ini.
          </p>
        </div>

        {/* Grid Kartu Destinasi */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
          {DESTINATIONS.map((dest) => (
            <div
              key={dest.id}
              className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs hover:shadow-md transition-all duration-300 flex flex-col group"
            >
              {/* Gambar Destinasi */}
              <div className="relative h-56 w-full overflow-hidden bg-slate-100">
                <Image
                  src={dest.image}
                  alt={dest.name}
                  fill
                  sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                  className="object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <div className="absolute top-3 left-3">
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-slate-950/70 text-white backdrop-blur-xs">
                    {dest.category}
                  </span>
                </div>
              </div>

              {/* Konten Deskripsi */}
              <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between space-y-4">
                <div>
                  <div className="flex items-center gap-1 text-[11px] text-emerald-700 font-semibold mb-1">
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                    <span>{dest.location}</span>
                  </div>

                  <h3 className="text-lg font-bold text-slate-900 group-hover:text-emerald-700 transition">
                    {dest.name}
                  </h3>

                  <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                    {dest.description}
                  </p>

                  {/* Highlights */}
                  <div className="mt-4 pt-3 border-t border-slate-100 space-y-1.5">
                    <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wide block">
                      Daya Tarik Utama:
                    </span>
                    <ul className="space-y-1 text-xs text-slate-600">
                      {dest.highlights.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-1.5">
                          <span className="text-emerald-600 font-bold mt-0.5">✓</span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Waktu Terbaik */}
                  <div className="mt-3 p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] text-slate-600 flex items-start gap-2">
                    <span className="font-bold text-slate-800 shrink-0">Waktu Terbaik:</span>
                    <span>{dest.bestTime}</span>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100">
                  <Link
                    href={`/packages?search=${encodeURIComponent(dest.packageQuery)}`}
                    className="w-full bg-sky-50 hover:bg-sky-100 text-sky-800 font-bold text-xs py-2.5 rounded-xl transition flex items-center justify-center"
                  >
                    <span>Cari Paket Trip ke Sini</span>
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* ─── TIPS PERJALANAN SECTION ─── */}
        <section className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-10 shadow-xs space-y-6">
          <div className="max-w-2xl">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200">
              Panduan Praktis
            </span>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-2">
              Tips Berwisata Nyaman di Banyuwangi
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Informasi penting untuk merencanakan waktu keberangkatan dan perlengkapan Anda.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs text-slate-600">
            <div className="bg-slate-50 p-4 sm:p-5 rounded-2xl border border-slate-200/80 space-y-2">
              <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-800 font-bold flex items-center justify-center text-sm">
                ☀
              </div>
              <h4 className="font-bold text-slate-900 text-sm">Musim Terbaik Kunjungan</h4>
              <p className="leading-relaxed">
                Bulan Mei hingga Oktober adalah musim kemarau ideal untuk trekking Kawah Ijen, safari savana Baluran, dan aktivitas snorkeling bahari dengan jarak pandang air laut yang jernih.
              </p>
            </div>

            <div className="bg-slate-50 p-4 sm:p-5 rounded-2xl border border-slate-200/80 space-y-2">
              <div className="w-8 h-8 rounded-xl bg-teal-100 text-teal-800 font-bold flex items-center justify-center text-sm">
                🧥
              </div>
              <h4 className="font-bold text-slate-900 text-sm">Peralatan Khusus Ijen</h4>
              <p className="leading-relaxed">
                Suhu dini hari di puncak Ijen dapat mencapai 5-10°C. Siapkan jaket tebal windproof, masker gas respirator standar penambang untuk asap belerang, senter kepala (headlamp), dan sepatu trekking anti-selip.
              </p>
            </div>

            <div className="bg-slate-50 p-4 sm:p-5 rounded-2xl border border-slate-200/80 space-y-2">
              <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-800 font-bold flex items-center justify-center text-sm">
                ✈
              </div>
              <h4 className="font-bold text-slate-900 text-sm">Akses Transportasi Mudah</h4>
              <p className="leading-relaxed">
                Banyuwangi dapat dijangkau melalui penerbangan langsung ke Bandara Internasional Banyuwangi (BWX), kereta api ke Stasiun Banyuwangi Kota atau Ketapang, serta penyeberangan kapal feri dari Gilimanuk Bali.
              </p>
            </div>
          </div>
        </section>

        {/* ─── BANNER KONSULTASI ─── */}
        <section className="bg-gradient-to-r from-emerald-800 to-teal-900 rounded-3xl p-8 sm:p-12 text-white flex flex-col md:flex-row items-center justify-between gap-6 shadow-md">
          <div className="space-y-2 max-w-xl text-center md:text-left">
            <h3 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              Ingin Rute Custom Sesuai Keinginan Anda?
            </h3>
            <p className="text-xs sm:text-sm text-emerald-100 leading-relaxed">
              Tim lokal Banyuwangi Trip siap merancang itinerary perjalanan keluarga, rombongan kantor, maupun private tour dengan harga transparan dan fasilitas terbaik.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <Link
              href="/packages"
              className="bg-white text-emerald-900 hover:bg-emerald-50 text-xs sm:text-sm font-bold px-5 py-2.5 rounded-xl shadow-sm transition"
            >
              Pilih Paket Wisata
            </Link>
            <Link
              href="/contact"
              className="bg-emerald-700/60 hover:bg-emerald-700 border border-white/20 text-white text-xs sm:text-sm font-semibold px-4 py-2.5 rounded-xl transition"
            >
              Hubungi Kami
            </Link>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}

