import type { Metadata } from "next";
import Link from "next/link";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";

export const metadata: Metadata = {
  title: "Tentang Kami | Trip Banyuwangi",
  description:
    "Mengenal lebih dekat Trip Banyuwangi — penyedia jasa perjalanan wisata dan pemandu lokal terpercaya di Sunrise of Java.",
};

export default function AboutUsPage() {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-800">
      <Navbar />

      {/* ─── Hero Banner ─── */}
      <section className="bg-[#0a1626] py-14 sm:py-20 text-center text-white border-b border-white/10">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <span className="text-xs font-bold uppercase tracking-widest text-sky-400 block mb-2">
            — TENTANG KAMI —
          </span>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight mb-4">
            Mengenal Trip Banyuwangi
          </h1>
          <p className="text-xs sm:text-sm md:text-base text-slate-300 max-w-2xl mx-auto leading-relaxed">
            Menghadirkan perjalanan wisata berkesan, aman, dan mendalam di tanah Blambangan bersama putra daerah berpengalaman.
          </p>
        </div>
      </section>

      {/* ─── Story & Vision ─── */}
      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 w-full flex-1 space-y-16">
        <section className="grid grid-cols-1 md:grid-cols-2 gap-8 lg:gap-12 items-center">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-sky-600 block mb-1">
              Cerita Perjalanan
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight mb-4">
              Dedikasi Nyata untuk Pariwisata Berkelanjutan di Banyuwangi
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed mb-4">
              Trip Banyuwangi didirikan dengan satu misi sederhana: memperkenalkan pesona magis Banyuwangi secara autentik kepada para penjelajah domestik maupun mancanegara.
            </p>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Dari puncak Kawah Ijen dengan kobaran api birunya, padang savana Baluran yang liar, hingga terumbu karang Selat Bali, kami percaya setiap sudut Banyuwangi memiliki cerita unik yang layak dialami dengan kenyamanan dan keamanan standar tinggi.
            </p>
          </div>

          <div className="p-6 sm:p-8 rounded-3xl bg-[#0c1f38] text-white shadow-lg border border-white/10 space-y-4">
            <h3 className="text-lg sm:text-xl font-bold tracking-tight text-white">
              Visi Kami
            </h3>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Menjadi platform reservasi perjalanan dan operator tur lokal terdepan di Banyuwangi yang memberdayakan komunitas warga setempat serta menjaga kelestarian alam dan budaya Osing.
            </p>
            <div className="pt-2 border-t border-white/10 flex items-center gap-4 text-xs text-sky-300 font-semibold">
              <span>✓ Pemandu Berlisensi</span>
              <span>✓ Rute Terencana</span>
              <span>✓ Transparan</span>
            </div>
          </div>
        </section>

        {/* ─── Core Values ─── */}
        <section className="bg-white p-8 sm:p-12 rounded-3xl border border-slate-200/80 shadow-2xs">
          <div className="text-center max-w-xl mx-auto mb-10">
            <span className="text-xs font-bold uppercase tracking-wider text-sky-600 block mb-1">
              Prinsip Kerja
            </span>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              Nilai Utama yang Kami Pegang Teguh
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-5 rounded-2xl bg-slate-50 border border-slate-100">
              <div className="w-10 h-10 rounded-xl bg-sky-100 text-sky-600 flex items-center justify-center font-bold mb-3">
                ❤️
              </div>
              <h3 className="text-sm font-bold text-slate-900 mb-1">Customer-Centric</h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                Prioritas utama kami adalah kenyamanan, keselamatan, dan kebahagiaan setiap tamu dalam setiap tahapan perjalanan.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-slate-50 border border-slate-100">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center font-bold mb-3">
                ☀️
              </div>
              <h3 className="text-sm font-bold text-slate-900 mb-1">Keaslian & Transparansi</h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                Menyajikan pengalaman Banyuwangi apa adanya tanpa biaya tersembunyi dan selalu berkomunikasi secara terbuka.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-slate-50 border border-slate-100">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center font-bold mb-3">
                🌿
              </div>
              <h3 className="text-sm font-bold text-slate-900 mb-1">Keberlanjutan Alam</h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                Menerapkan prinsip pariwisata ramah lingkungan dan mendukung ekonomi pemandu serta pengemudi lokal.
              </p>
            </div>
          </div>
        </section>

        {/* ─── Tim Operasional & Pemandu Lapangan ─── */}
        <section className="space-y-6">
          <div className="text-center max-w-xl mx-auto">
            <span className="text-xs font-bold uppercase tracking-wider text-sky-600 block mb-1">
              Pemandu & Kru Lapangan
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Didampingi Putra Daerah Berpengalaman
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-1 leading-relaxed">
              Kenyamanan dan keselamatan Anda dipandu langsung oleh tim lokal yang menguasai medan wisata Banyuwangi luar dalam.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl mx-auto">
            <div className="p-6 sm:p-8 rounded-3xl bg-white border border-slate-200/80 shadow-2xs">
              <div className="w-12 h-12 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center font-bold text-xl mb-4">
                🧭
              </div>
              <h3 className="text-base font-bold text-slate-900 mb-2">
                Pemandu Wisata Bersertifikasi
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Pemandu kami memahami etika konservasi alam, navigasi rute pegunungan Ijen, sejarah taman nasional, dan budaya Osing dengan standar hospitality ramah keluarga.
              </p>
            </div>

            <div className="p-6 sm:p-8 rounded-3xl bg-white border border-slate-200/80 shadow-2xs">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold text-xl mb-4">
                🚙
              </div>
              <h3 className="text-base font-bold text-slate-900 mb-2">
                Armada & Pengemudi Andal
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Kendaraan operasional (Trooper/Jeep 4x4 Ijen, van keluarga, dan elf) dirawat berkala oleh pengemudi lokal yang terlatih menghadapi medan off-road maupun perkotaan.
              </p>
            </div>
          </div>
        </section>

        {/* ─── Call to Action ─── */}
        <section className="bg-gradient-to-r from-emerald-800 to-teal-900 rounded-3xl p-8 sm:p-12 text-center text-white shadow-xl">
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight mb-3">
            Rencanakan Liburan Impian Anda di Banyuwangi
          </h2>
          <p className="text-xs sm:text-sm text-emerald-100 max-w-xl mx-auto mb-6 leading-relaxed">
            Pilih paket open trip hemat atau private trip eksklusif yang sesuai dengan preferensi waktu dan gaya liburan Anda.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <Link
              href="/trips"
              className="px-6 py-3 rounded-xl bg-white text-emerald-900 font-bold text-sm shadow hover:bg-emerald-50 transition active:scale-95"
            >
              Lihat Paket Wisata
            </Link>
            <Link
              href="/contact"
              className="px-6 py-3 rounded-xl bg-emerald-700/80 hover:bg-emerald-700 text-white font-semibold text-sm border border-emerald-500/50 transition active:scale-95"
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

