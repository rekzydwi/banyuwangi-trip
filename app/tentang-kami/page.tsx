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

        {/* ─── Team Profile Section (Ready for Owner Data - No Fake Production Bios) ─── */}
        <section className="space-y-6">
          <div className="text-center max-w-xl mx-auto">
            <span className="text-xs font-bold uppercase tracking-wider text-sky-600 block mb-1">
              Profil Tim
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Tim di Balik Trip Banyuwangi
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-1 leading-relaxed">
              Sosok-sosok berdedikasi yang siap mendampingi dan merencanakan liburan terbaik Anda di Banyuwangi.
            </p>
          </div>

          {/* Structured Placeholder / State */}
          <div className="p-8 sm:p-12 rounded-3xl bg-white border border-dashed border-slate-300 text-center max-w-2xl mx-auto shadow-2xs">
            <div className="w-16 h-16 rounded-2xl bg-sky-50 text-sky-500 flex items-center justify-center mx-auto mb-4 text-3xl">
              👥
            </div>
            <h3 className="text-base sm:text-lg font-bold text-slate-800 mb-2">
              Profil Tim Sedang Disiapkan
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 leading-relaxed max-w-md mx-auto mb-6">
              Data anggota tim Trip Banyuwangi, foto, peran, dan sertifikasi pemandu lokal sedang diperbarui oleh manajemen tempat magang.
            </p>
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-sky-700 bg-sky-50 px-4 py-2 rounded-xl border border-sky-200/80">
              <span>Status: Slot Template Tim Siap Diisi Data Resmi</span>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}

