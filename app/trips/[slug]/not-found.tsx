import Link from "next/link";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-800">
      <Navbar />
      <main className="flex-1 container-wide py-16 sm:py-24 flex items-center justify-center">
        <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200/90 p-8 sm:p-10 text-center shadow-sm">
          <div className="w-16 h-16 rounded-2xl bg-amber-50 text-amber-600 mx-auto flex items-center justify-center mb-4">
            <svg
              className="w-8 h-8"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z"
              />
            </svg>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 mb-2">
            Paket Wisata Tidak Ditemukan
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 leading-relaxed mb-6">
            Paket trip ini mungkin sudah tidak aktif, sedang diperbarui jadwalnya oleh pengelola, atau URL yang Anda masukkan kurang tepat.
          </p>
          <Link
            href="/#paket-wisata"
            className="btn-primary text-xs sm:text-sm font-bold px-5 py-2.5 rounded-xl inline-flex items-center gap-2 shadow-sm"
          >
            <span>Kembali ke Katalog Paket</span>
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
