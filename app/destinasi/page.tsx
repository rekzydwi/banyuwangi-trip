import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { DESTINATIONS } from "@/lib/destinations-data";

export const metadata: Metadata = {
  title: "Destinasi Wisata Banyuwangi — Panduan Eksplorasi",
  description:
    "Jelajahi panduan lengkap destinasi wisata populer Banyuwangi: Kawah Ijen, Taman Nasional Baluran, Hutan De Djawatan, Teluk Hijau, Bangsring Underwater, hingga Pulau Merah.",
  alternates: {
    canonical: "/destinasi",
  },
  openGraph: {
    title: "Destinasi Wisata Banyuwangi — The Sunrise of Java",
    description:
      "Temukan keajaiban alam Banyuwangi dari puncak gunung api hingga surga bahari bersama Banyuwangi Trip.",
    url: "/destinasi",
  },
};

export default function DestinasiPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#F3F8FA] text-[#1B3A4B]">
      <Navbar />

      {/* ─── HERO SECTION ─── */}
      <section className="relative bg-[#1B3A4B] text-white overflow-hidden py-16 sm:py-24">
        {/* Background Overlay */}
        <div className="absolute inset-0 z-0">
          <Image
            src="https://images.unsplash.com/photo-1544644181-1484b3fdfc62?w=1600&q=80&auto=format&fit=crop"
            alt="Pemandangan Alam Banyuwangi"
            fill
            priority
            className="object-cover opacity-35"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#1B3A4B] via-[#1B3A4B]/60 to-transparent" />
        </div>

        <div className="relative z-10 container-wide">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#3B9ECF] bg-[#274454] px-3 py-1 rounded-full border border-[#3B9ECF]/30 mb-3">
              <span>✦</span>
              <span>The Sunrise of Java</span>
            </span>
            <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold tracking-tight text-white leading-tight">
              Panduan Destinasi Wisata Banyuwangi
            </h1>
            <p className="mt-4 text-sm sm:text-base text-[#E2EAF0] leading-relaxed font-light">
              Dari puncak gunung api dengan fenomena api biru abadi, eksotisme savana ala Afrika, hingga pesona laut toska dan hutan trembesi purba. Temukan destinasi terbaik untuk perjalanan Anda berikutnya.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                href="/packages"
                className="bg-[#3B9ECF] hover:bg-[#2b84b2] text-white text-xs sm:text-sm font-bold px-5 py-2.5 rounded-full shadow-md transition hover:-translate-y-0.5"
              >
                Lihat Semua Paket Wisata
              </Link>
              <Link
                href="/contact"
                className="bg-white/10 hover:bg-white/20 text-white border border-white/20 text-xs sm:text-sm font-semibold px-4 py-2.5 rounded-full transition hover:-translate-y-0.5 backdrop-blur-xs"
              >
                Konsultasi Rute Custom
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ─── BREADCRUMB ─── */}
      <section className="bg-white border-b border-[#E2EAF0] py-3">
        <div className="container-wide text-xs text-[#8299A5] flex items-center gap-1.5">
          <Link href="/" className="hover:text-[#3B9ECF] transition font-medium">
            Beranda
          </Link>
          <span>/</span>
          <span className="text-[#1B3A4B] font-semibold">Destinasi Wisata</span>
        </div>
      </section>

      {/* ─── DAFTAR DESTINASI POPULER ─── */}
      <main className="flex-1 container-wide py-12 sm:py-16 space-y-12">
        <div className="text-center max-w-2xl mx-auto">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#1B3A4B] tracking-tight">
            Destinasi Ikonik Banyuwangi
          </h2>
          <p className="text-xs sm:text-sm text-[#8299A5] mt-2">
            Setiap sudut Banyuwangi menyimpan keajaiban geologis dan keanekaragaman hayati yang kaya. Telusuri informasi daya tarik utama dan jadwal kunjungan terbaik di bawah ini.
          </p>
        </div>

        {/* Grid Kartu Destinasi */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
          {DESTINATIONS.map((dest) => (
            <div
              key={dest.id}
              className="bg-white rounded-2xl border border-[#E2EAF0] overflow-hidden shadow-2xs hover:border-[#3B9ECF]/60 hover:shadow-lg transition-all duration-300 flex flex-col group hover:-translate-y-1"
            >
              {/* Gambar Destinasi */}
              <div className="relative h-56 w-full overflow-hidden bg-[#F3F8FA]">
                <Image
                  src={dest.image}
                  alt={dest.name}
                  fill
                  sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                  className="object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <div className="absolute top-3 left-3">
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#1B3A4B]/80 text-white backdrop-blur-xs shadow-2xs">
                    {dest.category}
                  </span>
                </div>
              </div>

              {/* Konten Deskripsi */}
              <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between space-y-4">
                <div>
                  <div className="flex items-center gap-1 text-[11px] text-[#3B9ECF] font-semibold mb-1">
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                    <span>{dest.location}</span>
                  </div>

                  <h3 className="text-lg font-bold text-[#1B3A4B] group-hover:text-[#3B9ECF] transition">
                    {dest.name}
                  </h3>

                  <p className="text-xs text-[#274454] mt-2 leading-relaxed">
                    {dest.description}
                  </p>

                  {/* Highlights */}
                  <div className="mt-4 pt-3 border-t border-[#E2EAF0] space-y-1.5">
                    <span className="text-[11px] font-bold text-[#1B3A4B] uppercase tracking-wide block">
                      Daya Tarik Utama:
                    </span>
                    <ul className="space-y-1 text-xs text-[#274454]">
                      {dest.highlights.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-1.5">
                          <span className="text-[#3B9ECF] font-bold mt-0.5">✓</span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Waktu Terbaik */}
                  <div className="mt-3 p-2.5 rounded-xl bg-[#F3F8FA] border border-[#E2EAF0] text-[11px] text-[#274454] flex items-start gap-2">
                    <span className="font-bold text-[#1B3A4B] shrink-0">Waktu Terbaik:</span>
                    <span>{dest.bestTime}</span>
                  </div>
                </div>

                <div className="pt-2 border-t border-[#E2EAF0]">
                  <Link
                    href={`/packages?search=${encodeURIComponent(dest.packageQuery)}`}
                    className="w-full bg-[#F3F8FA] hover:bg-[#3B9ECF] text-[#1B3A4B] hover:text-white border border-[#E2EAF0] font-bold text-xs py-2.5 rounded-xl transition flex items-center justify-center shadow-2xs"
                  >
                    <span>Cari Paket Trip ke Sini</span>
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* ─── TIPS PERJALANAN SECTION ─── */}
        <section className="bg-white rounded-3xl border border-[#E2EAF0] p-6 sm:p-10 shadow-2xs space-y-6">
          <div className="max-w-2xl">
            <span className="text-xs font-bold uppercase tracking-wider text-[#3B9ECF] bg-[#F3F8FA] px-2.5 py-1 rounded-md border border-[#E2EAF0]">
              Panduan Praktis
            </span>
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#1B3A4B] mt-2">
              Tips Berwisata Nyaman di Banyuwangi
            </h2>
            <p className="text-xs sm:text-sm text-[#8299A5] mt-1">
              Informasi penting untuk merencanakan waktu keberangkatan dan perlengkapan Anda.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs text-[#274454]">
            <div className="bg-[#F3F8FA] p-4 sm:p-5 rounded-2xl border border-[#E2EAF0] space-y-2">
              <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-800 font-bold flex items-center justify-center text-sm shadow-2xs">
                ☀️
              </div>
              <h4 className="font-bold text-[#1B3A4B] text-sm">Musim Terbaik Kunjungan</h4>
              <p className="leading-relaxed text-[#8299A5]">
                Bulan Mei hingga Oktober adalah musim kemarau ideal untuk trekking Kawah Ijen, safari savana Baluran, dan aktivitas snorkeling bahari dengan jarak pandang air laut yang jernih.
              </p>
            </div>

            <div className="bg-[#F3F8FA] p-4 sm:p-5 rounded-2xl border border-[#E2EAF0] space-y-2">
              <div className="w-8 h-8 rounded-xl bg-[#3B9ECF]/20 text-[#3B9ECF] font-bold flex items-center justify-center text-sm shadow-2xs">
                🧣
              </div>
              <h4 className="font-bold text-[#1B3A4B] text-sm">Peralatan Khusus Ijen</h4>
              <p className="leading-relaxed text-[#8299A5]">
                Suhu dini hari di puncak Ijen dapat mencapai 5-10°C. Siapkan jaket tebal windproof, masker gas respirator standar penambang untuk asap belerang, senter kepala (headlamp), dan sepatu trekking anti-selip.
              </p>
            </div>

            <div className="bg-[#F3F8FA] p-4 sm:p-5 rounded-2xl border border-[#E2EAF0] space-y-2">
              <div className="w-8 h-8 rounded-xl bg-[#3B9ECF]/20 text-[#3B9ECF] font-bold flex items-center justify-center text-sm shadow-2xs">
                ✈
              </div>
              <h4 className="font-bold text-[#1B3A4B] text-sm">Akses Transportasi Mudah</h4>
              <p className="leading-relaxed text-[#8299A5]">
                Banyuwangi dapat dijangkau melalui penerbangan langsung ke Bandara Internasional Banyuwangi (BWX), kereta api ke Stasiun Banyuwangi Kota atau Ketapang, serta penyeberangan kapal feri dari Gilimanuk Bali.
              </p>
            </div>
          </div>
        </section>

        {/* ─── BANNER KONSULTASI ─── */}
        <section className="bg-gradient-to-br from-[#1B3A4B] via-[#204052] to-[#274454] rounded-3xl p-8 sm:p-12 text-white flex flex-col md:flex-row items-center justify-between gap-6 shadow-xl border border-[#274454]">
          <div className="space-y-2 max-w-xl text-center md:text-left">
            <h3 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              Ingin Rute Custom Sesuai Keinginan Anda?
            </h3>
            <p className="text-xs sm:text-sm text-[#E2EAF0] leading-relaxed font-light">
              Tim lokal Banyuwangi Trip siap merancang itinerary perjalanan keluarga, rombongan kantor, maupun private tour dengan harga transparan dan fasilitas terbaik.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <Link
              href="/packages"
              className="bg-[#3B9ECF] hover:bg-[#2b84b2] text-white text-xs sm:text-sm font-bold px-5 py-2.5 rounded-full shadow-md transition"
            >
              Pilih Paket Wisata
            </Link>
            <Link
              href="/contact"
              className="bg-white/10 hover:bg-white/20 border border-white/30 text-white text-xs sm:text-sm font-semibold px-4 py-2.5 rounded-full transition backdrop-blur-xs"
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
