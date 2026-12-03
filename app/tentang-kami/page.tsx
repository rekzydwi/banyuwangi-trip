import type { Metadata } from "next";
import Link from "next/link";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";

export const metadata: Metadata = {
  title: "Tentang Kami",
  description:
    "Mengenal lebih dekat Banyuwangi Trip — penyedia jasa perjalanan wisata dan pemandu lokal terpercaya di Sunrise of Java.",
  alternates: {
    canonical: "/tentang-kami",
  },
};

export default function AboutUsPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#F3F8FA] text-[#1B3A4B]">
      <Navbar />

      {/* ─── Hero Banner ─── */}
      <section className="bg-gradient-to-b from-[#F3F8FA] via-white to-[#F3F8FA] py-14 sm:py-20 text-center text-[#1B3A4B] border-b border-[#E2EAF0] relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(#3B9ECF_1px,transparent_1px)] [background-size:24px_24px] opacity-10 pointer-events-none" />
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <span className="text-xs font-bold uppercase tracking-widest text-[#3B9ECF] block mb-2">
            — TENTANG KAMI —
          </span>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-[#1B3A4B] mb-4">
            Mengenal Banyuwangi Trip
          </h1>
          <p className="text-xs sm:text-sm md:text-base text-[#8299A5] max-w-2xl mx-auto leading-relaxed">
            Menghadirkan perjalanan wisata berkesan, aman, dan mendalam di tanah Blambangan bersama putra daerah berpengalaman.
          </p>
        </div>
      </section>

      {/* ─── Story & Vision ─── */}
      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 w-full flex-1 space-y-16">
        <section className="grid grid-cols-1 md:grid-cols-2 gap-8 lg:gap-12 items-center">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#3B9ECF] block mb-1">
              Cerita Perjalanan
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#1B3A4B] tracking-tight mb-4">
              Dedikasi Nyata untuk Pariwisata Berkelanjutan di Banyuwangi
            </h2>
            <p className="text-xs sm:text-sm text-[#274454] leading-relaxed mb-4">
              Banyuwangi Trip didirikan dengan satu misi sederhana: memperkenalkan pesona magis Banyuwangi secara autentik kepada para penjelajah domestik maupun mancanegara.
            </p>
            <p className="text-xs sm:text-sm text-[#274454] leading-relaxed">
              Dari puncak Kawah Ijen dengan kobaran api birunya, padang savana Baluran yang liar, hingga terumbu karang Selat Bali, kami percaya setiap sudut Banyuwangi memiliki cerita unik yang layak dialami dengan kenyamanan dan keamanan standar tinggi.
            </p>
          </div>

          <div className="p-6 sm:p-8 rounded-3xl bg-gradient-to-br from-[#1B3A4B] via-[#204052] to-[#274454] text-white shadow-xl border border-[#274454] space-y-4">
            <h3 className="text-lg sm:text-xl font-bold tracking-tight text-white">
              Visi Kami
            </h3>
            <p className="text-xs sm:text-sm text-[#E2EAF0] leading-relaxed font-light">
              Menjadi platform reservasi perjalanan dan operator tur lokal terdepan di Banyuwangi yang memberdayakan komunitas warga setempat serta menjaga kelestarian alam dan budaya Osing.
            </p>
            <div className="pt-2 border-t border-white/20 flex items-center gap-4 text-xs text-[#3B9ECF] font-semibold">
              <span>✓ Pemandu Berlisensi</span>
              <span>✓ Rute Terencana</span>
              <span>✓ Transparan</span>
            </div>
          </div>
        </section>

        {/* ─── Core Values ─── */}
        <section className="bg-white p-8 sm:p-12 rounded-3xl border border-[#E2EAF0] shadow-2xs">
          <div className="text-center max-w-xl mx-auto mb-10">
            <span className="text-xs font-bold uppercase tracking-wider text-[#3B9ECF] block mb-1">
              Prinsip Kerja
            </span>
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#1B3A4B] tracking-tight">
              Nilai Utama yang Kami Pegang Teguh
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-5 rounded-2xl bg-[#F3F8FA] border border-[#E2EAF0]">
              <div className="w-10 h-10 rounded-xl bg-white border border-[#E2EAF0] text-[#3B9ECF] flex items-center justify-center font-bold mb-3 shadow-2xs">
                ❤️
              </div>
              <h3 className="text-sm font-bold text-[#1B3A4B] mb-1">Customer-Centric</h3>
              <p className="text-xs text-[#8299A5] leading-relaxed">
                Prioritas utama kami adalah kenyamanan, keselamatan, dan kebahagiaan setiap tamu dalam setiap tahapan perjalanan.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-[#F3F8FA] border border-[#E2EAF0]">
              <div className="w-10 h-10 rounded-xl bg-white border border-[#E2EAF0] text-[#3B9ECF] flex items-center justify-center font-bold mb-3 shadow-2xs">
                ☀️
              </div>
              <h3 className="text-sm font-bold text-[#1B3A4B] mb-1">Keaslian & Transparansi</h3>
              <p className="text-xs text-[#8299A5] leading-relaxed">
                Menyajikan pengalaman Banyuwangi apa adanya tanpa biaya tersembunyi dan selalu berkomunikasi secara terbuka.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-[#F3F8FA] border border-[#E2EAF0]">
              <div className="w-10 h-10 rounded-xl bg-white border border-[#E2EAF0] text-[#3B9ECF] flex items-center justify-center font-bold mb-3 shadow-2xs">
                🌿
              </div>
              <h3 className="text-sm font-bold text-[#1B3A4B] mb-1">Keberlanjutan Alam</h3>
              <p className="text-xs text-[#8299A5] leading-relaxed">
                Menerapkan prinsip pariwisata ramah lingkungan dan mendukung ekonomi pemandu serta pengemudi lokal.
              </p>
            </div>
          </div>
        </section>

        {/* ─── Tim Operasional & Pemandu Lapangan ─── */}
        <section className="space-y-6">
          <div className="text-center max-w-xl mx-auto">
            <span className="text-xs font-bold uppercase tracking-wider text-[#3B9ECF] block mb-1">
              Pemandu & Kru Lapangan
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#1B3A4B] tracking-tight">
              Didampingi Putra Daerah Berpengalaman
            </h2>
            <p className="text-xs sm:text-sm text-[#8299A5] mt-1 leading-relaxed">
              Kenyamanan dan keselamatan Anda dipandu langsung oleh tim lokal yang menguasai medan wisata Banyuwangi luar dalam.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white p-6 rounded-2xl border border-[#E2EAF0] shadow-2xs space-y-2">
              <h3 className="text-base font-bold text-[#1B3A4B] mb-2">
                Pemandu Lokal Berlisensi
              </h3>
              <p className="text-xs sm:text-sm text-[#274454] leading-relaxed">
                Pemandu kami memahami seluk beluk keselamatan pendakian Kawah Ijen, rute trekking Baluran, hingga etika interaksi konservasi biota laut Bangsring.
              </p>
            </div>

            <div className="bg-white p-6 rounded-2xl border border-[#E2EAF0] shadow-2xs space-y-2">
              <h3 className="text-base font-bold text-[#1B3A4B] mb-2">
                Armada & Pengemudi Andal
              </h3>
              <p className="text-xs sm:text-sm text-[#274454] leading-relaxed">
                Kendaraan operasional (Trooper/Jeep 4x4 Ijen, van keluarga, dan elf) dirawat berkala oleh pengemudi lokal yang terlatih menghadapi medan off-road maupun perkotaan.
              </p>
            </div>
          </div>
        </section>

        {/* ─── Call to Action ─── */}
        <section className="bg-gradient-to-br from-[#1B3A4B] via-[#204052] to-[#274454] rounded-3xl p-8 sm:p-12 text-center text-white shadow-xl border border-[#274454]">
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight mb-3">
            Rencanakan Liburan Impian Anda di Banyuwangi
          </h2>
          <p className="text-xs sm:text-sm text-[#E2EAF0] max-w-xl mx-auto mb-6 leading-relaxed font-light">
            Pilih paket open trip hemat atau private trip eksklusif yang sesuai dengan preferensi waktu dan gaya liburan Anda.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <Link
              href="/packages"
              className="px-6 py-3 rounded-full bg-[#3B9ECF] hover:bg-[#2b84b2] text-white font-bold text-xs sm:text-sm shadow-md transition active:scale-95"
            >
              Lihat Paket Wisata
            </Link>
            <Link
              href="/contact"
              className="px-6 py-3 rounded-full bg-white/10 hover:bg-white/20 text-white font-semibold text-xs sm:text-sm border border-white/30 backdrop-blur-xs transition active:scale-95"
            >
              Konsultasi Perjalanan
            </Link>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
