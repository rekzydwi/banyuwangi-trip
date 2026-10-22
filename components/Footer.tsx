"use client";

import { useState, useEffect } from "react";
import Link from "next/link";

export function Footer() {
  const [activeModal, setActiveModal] = useState<"terms" | "privacy" | null>(null);

  // Close modal on Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveModal(null);
    };
    if (activeModal) {
      window.addEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "hidden";
    }
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "";
    };
  }, [activeModal]);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <>
      <footer className="relative bg-gradient-to-b from-slate-900 via-slate-900 to-slate-950 text-slate-300 mt-20 border-t border-slate-800/80 overflow-hidden">
        {/* Subtle ambient background glow */}
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-primary-500/5 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 right-10 w-80 h-80 bg-accent-500/5 rounded-full blur-3xl pointer-events-none" />

        {/* ── 1. TRUST & VALUE HIGHLIGHTS BAR ── */}
        <div className="border-b border-slate-800/60 bg-slate-900/50 relative z-10">
          <div className="container-wide py-8 sm:py-10">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
              {/* Feature 1 */}
              <div className="flex items-center gap-3.5 p-3.5 rounded-xl bg-slate-800/40 border border-slate-700/40">
                <div className="w-10 h-10 rounded-lg bg-primary-500/10 border border-primary-500/20 flex items-center justify-center text-primary-400 shrink-0">
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z"
                    />
                  </svg>
                </div>
                <div>
                  <h4 className="text-white font-semibold text-xs sm:text-sm">Paket Wisata Terkurasi</h4>
                  <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5 leading-relaxed">
                    Pilihan rute terencana dengan fasilitas lengkap
                  </p>
                </div>
              </div>

              {/* Feature 2 */}
              <div className="flex items-center gap-3.5 p-3.5 rounded-xl bg-slate-800/40 border border-slate-700/40">
                <div className="w-10 h-10 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H6.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z"
                    />
                  </svg>
                </div>
                <div>
                  <h4 className="text-white font-semibold text-xs sm:text-sm">Pembayaran Aman</h4>
                  <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5 leading-relaxed">
                    Didukung gateway pembayaran Midtrans
                  </p>
                </div>
              </div>

              {/* Feature 3 */}
              <div className="flex items-center gap-3.5 p-3.5 rounded-xl bg-slate-800/40 border border-slate-700/40">
                <div className="w-10 h-10 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 shrink-0">
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M8.625 9.75a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0H8.25m4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0H12m4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0h-.375m-13.5 3.01c0 1.6 1.123 2.994 2.707 3.227 1.087.16 2.185.283 3.293.369V21l4.184-4.183a1.14 1.14 0 0 1 .778-.332 48.294 48.294 0 0 0 5.83-.498c1.585-.233 2.708-1.626 2.708-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0 0 12 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v5.018Z"
                    />
                  </svg>
                </div>
                <div>
                  <h4 className="text-white font-semibold text-xs sm:text-sm">Bantuan Responsif</h4>
                  <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5 leading-relaxed">
                    Dukungan informasi dan reservasi via WhatsApp
                  </p>
                </div>
              </div>

              {/* Feature 4 */}
              <div className="flex items-center gap-3.5 p-3.5 rounded-xl bg-slate-800/40 border border-slate-700/40">
                <div className="w-10 h-10 rounded-lg bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400 shrink-0">
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M12 21a9.004 9.004 0 0 0 8.716-6.747M12 21a9.004 9.004 0 0 1-8.716-6.747M12 21c2.485 0 4.5-4.03 4.5-9S14.485 3 12 3m0 18c-2.485 0-4.5-4.03-4.5-9S9.515 3 12 3m0 0a8.997 8.997 0 0 1 7.843 4.582M12 3a8.997 8.997 0 0 0-7.843 4.582m15.686 0A11.953 11.953 0 0 1 12 10.5c-2.998 0-5.74-1.1-7.843-2.918m15.686 0A8.959 8.959 0 0 1 21 12c0 .778-.099 1.533-.284 2.253m0 0A17.919 17.919 0 0 1 12 16.5c-3.162 0-6.133-.815-8.716-2.247m0 0A9.015 9.015 0 0 1 3 12c0-1.605.42-3.113 1.157-4.418"
                    />
                  </svg>
                </div>
                <div>
                  <h4 className="text-white font-semibold text-xs sm:text-sm">Sistem Kuota Terkelola</h4>
                  <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5 leading-relaxed">
                    Ketersediaan kursi tercatat langsung di sistem
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ── 2. MAIN FOOTER CONTENT ── */}
        <div className="container-wide py-12 sm:py-16 relative z-10">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-6">
            {/* Kolom 1: Profil Brand (lg:col-span-4) */}
            <div className="sm:col-span-2 lg:col-span-4 space-y-4">
              <Link href="/" className="inline-flex items-center gap-2.5 group">
                <div className="w-10 h-10 rounded-xl bg-primary-600 flex items-center justify-center text-white font-bold shadow-md shadow-primary-950/20 group-hover:scale-105 transition-transform shrink-0">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="w-5 h-5 text-white"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                    />
                  </svg>
                </div>
                <div>
                  <span className="font-bold text-white text-base block leading-tight tracking-tight group-hover:text-primary-400 transition-colors">
                    Banyuwangi<span className="text-primary-400">Trip</span>
                  </span>
                  <span className="text-xs text-slate-400 font-medium block mt-0.5">
                    Platform Reservasi Paket Wisata Banyuwangi
                  </span>
                </div>
              </Link>

              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed max-w-sm">
                Solusi reservasi paket open trip dan private tour di Banyuwangi.
                Jelajahi fenomena api biru Kawah Ijen, savana liar Baluran, hingga taman laut Menjangan didampingi pemandu lokal berpengalaman.
              </p>

              {/* Quick WhatsApp Action Button */}
              <div className="pt-2">
                <a
                  href="https://wa.me/6281234567890?text=Halo%20Admin%20BanyuwangiTrip,%20saya%20ingin%20bertanya%20seputar%20paket%20wisata"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/30 text-emerald-300 hover:text-emerald-200 text-xs font-semibold transition group"
                >
                  <svg className="w-4 h-4 text-emerald-400 group-hover:scale-110 transition-transform shrink-0" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981z" />
                  </svg>
                  <span>Chat WhatsApp Tim Bantuan</span>
                </a>
              </div>
            </div>

            {/* Kolom 2: Jelajahi (lg:col-span-2) */}
            <div className="lg:col-span-2">
              <h4 className="text-white font-bold text-xs tracking-wider uppercase mb-4 text-slate-300">
                Jelajahi
              </h4>
              <ul className="space-y-3 text-xs sm:text-sm">
                <li>
                  <Link href="/" className="text-slate-400 hover:text-white transition-colors block">
                    Beranda
                  </Link>
                </li>
                <li>
                  <a href="#paket-wisata" className="text-slate-400 hover:text-white transition-colors block">
                    Paket Wisata
                  </a>
                </li>
                <li>
                  <a href="#keberangkatan" className="text-slate-400 hover:text-white transition-colors block">
                    Jadwal Keberangkatan
                  </a>
                </li>
                <li>
                  <a href="#keunggulan" className="text-slate-400 hover:text-white transition-colors block">
                    Keunggulan Layanan
                  </a>
                </li>
                <li>
                  <Link href="/login" className="text-slate-400 hover:text-white transition-colors block">
                    Masuk ke Akun
                  </Link>
                </li>
                <li>
                  <Link href="/register" className="text-slate-400 hover:text-white transition-colors block">
                    Registrasi Pembeli
                  </Link>
                </li>
              </ul>
            </div>

            {/* Kolom 3: Kebijakan & Layanan (lg:col-span-3) */}
            <div className="lg:col-span-3">
              <h4 className="text-white font-semibold text-sm tracking-wider uppercase mb-4 flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-primary-400" />
                Kebijakan & Layanan
              </h4>
              <ul className="space-y-3 text-xs sm:text-sm">
                <li>
                  <span className="text-primary-300 font-semibold block">
                    Kebijakan Pembatalan:
                  </span>
                  <p className="text-slate-400 text-[11px] mt-0.5 leading-relaxed">
                    Pengajuan pembatalan sebelum H-10 berhak atas pengembalian dana 100%, dan pada atau setelah H-10 sebesar 50% dari biaya yang memenuhi syarat (DP non-refundable).
                  </p>
                </li>
                <li className="pt-1">
                  <span className="text-primary-300 font-semibold block">
                    Pemesanan Mendekati Jadwal:
                  </span>
                  <p className="text-slate-400 text-[11px] mt-0.5 leading-relaxed">
                    Pemesanan mendekati batas keberangkatan ditinjau oleh admin untuk memastikan ketersediaan kuota dan kesiapan lapangan.
                  </p>
                </li>
                <li className="pt-1">
                  <button
                    type="button"
                    onClick={() => setActiveModal("terms")}
                    className="text-slate-400 hover:text-white transition-colors text-left cursor-pointer block"
                  >
                    Ketentuan Layanan
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setActiveModal("privacy")}
                    className="text-slate-400 hover:text-white transition-colors text-left cursor-pointer block"
                  >
                    Kebijakan Privasi
                  </button>
                </li>
              </ul>
            </div>

            {/* Kolom 4: Hubungi & Kantor (lg:col-span-3) */}
            <div className="lg:col-span-3 space-y-4">
              <h4 className="text-white font-bold text-xs tracking-wider uppercase mb-4 text-slate-300">
                Pusat Informasi & Lokasi
              </h4>

              <div className="space-y-3 text-sm">
                <div className="flex items-start gap-3 text-slate-300">
                  <div className="w-8 h-8 rounded-lg bg-slate-800/80 border border-slate-700/60 flex items-center justify-center text-primary-400 shrink-0 mt-0.5">
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1 1 15 0Z" />
                    </svg>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                    Jl. Stasiun Karangasem, Glagah, Kabupaten Banyuwangi, Jawa Timur 68432
                  </p>
                </div>

                <div className="flex items-center gap-3 text-slate-300">
                  <div className="w-8 h-8 rounded-lg bg-slate-800/80 border border-slate-700/60 flex items-center justify-center text-primary-400 shrink-0">
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M21.75 6.75v10.5a2.25 2.25 0 0 1-2.25 2.25h-15a2.25 2.25 0 0 1-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25m19.5 0v.243a2.25 2.25 0 0 1-1.07 1.916l-7.5 4.615a2.25 2.25 0 0 1-2.36 0L3.32 8.91a2.25 2.25 0 0 1-1.07-1.916V6.75" />
                    </svg>
                  </div>
                  <a
                    href="mailto:support@banyuwangitrip.com"
                    className="text-xs sm:text-sm text-slate-400 hover:text-white transition"
                  >
                    support@banyuwangitrip.com
                  </a>
                </div>

                <div className="flex items-center gap-3 text-slate-300">
                  <div className="w-8 h-8 rounded-lg bg-slate-800/80 border border-slate-700/60 flex items-center justify-center text-emerald-400 shrink-0">
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 0 0 2.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 0 1-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 0 0-1.091-.852H4.5A2.25 2.25 0 0 0 2.25 4.5v2.25Z" />
                    </svg>
                  </div>
                  <a
                    href="tel:+6281234567890"
                    className="text-xs sm:text-sm text-slate-400 hover:text-white transition"
                  >
                    +62 812-3456-7890
                  </a>
                </div>
              </div>

              {/* Payment Gateways */}
              <div className="pt-2">
                <span className="text-xs font-semibold text-slate-400 block mb-2">Metode Pembayaran Didukung:</span>
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold text-slate-300">
                  <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700/80">QRIS</span>
                  <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700/80">BCA VA</span>
                  <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700/80">Mandiri VA</span>
                  <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700/80">BNI VA</span>
                  <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700/80">GoPay</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ── 3. BOTTOM COPYRIGHT & BACK TO TOP BAR ── */}
        <div className="border-t border-slate-800/90 bg-slate-950/60 relative z-10">
          <div className="container-wide pt-5 pb-24 sm:py-5 flex flex-col-reverse sm:flex-row items-center justify-between gap-3 sm:gap-4">
            <p className="text-xs text-slate-400 text-center sm:text-left leading-relaxed">
              © {new Date().getFullYear()}{" "}
              <span className="text-white font-semibold">Banyuwangi Trip</span>. Platform reservasi paket wisata Banyuwangi.
            </p>

            <div className="flex items-center justify-center gap-3 sm:gap-4 text-xs">
              <button
                type="button"
                onClick={() => setActiveModal("terms")}
                className="text-slate-400 hover:text-slate-200 transition cursor-pointer"
              >
                Ketentuan
              </button>
              <span className="text-slate-700">•</span>
              <button
                type="button"
                onClick={() => setActiveModal("privacy")}
                className="text-slate-400 hover:text-slate-200 transition cursor-pointer"
              >
                Privasi
              </button>
              <span className="text-slate-700">•</span>
              <button
                type="button"
                onClick={scrollToTop}
                className="inline-flex items-center gap-1.5 text-primary-400 hover:text-primary-300 font-medium transition cursor-pointer"
              >
                <span>Ke Atas</span>
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 15.75l7.5-7.5 7.5 7.5" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </footer>

      {/* ── 4. TERMS OF SERVICE MODAL ── */}
      {activeModal === "terms" && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveModal(null);
          }}
        >
          <div className="bg-white text-slate-800 rounded-2xl max-w-lg w-full max-h-[80vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-bold text-base text-slate-900">Ketentuan Layanan BanyuwangiTrip</h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-3.5 text-xs text-slate-600 leading-relaxed">
              <p>
                <strong>1. Pemesanan & Pembayaran:</strong> Seluruh pemesanan paket wisata wajib diselesaikan pembayarannya sebelum batas waktu tagihan kedaluwarsa.
              </p>
              <p>
                <strong>2. Kebijakan Pembatalan (Refund):</strong> Pengajuan pembatalan sebelum batas H-10 berhak atas pengembalian dana 100% dari biaya yang memenuhi syarat. Pengajuan pembatalan pada atau setelah H-10 berhak atas pengembalian 50% (DP non-refundable).
              </p>
              <p>
                <strong>3. Keselamatan & Perlengkapan:</strong> Peserta wajib mematuhi arahan pemandu lapangan, menjaga kebersihan alam, dan menggunakan perlengkapan keselamatan yang disediakan.
              </p>
            </div>
            <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-end">
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="btn-primary text-xs font-semibold px-4 py-2 rounded-xl"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── 5. PRIVACY POLICY MODAL ── */}
      {activeModal === "privacy" && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveModal(null);
          }}
        >
          <div className="bg-white text-slate-800 rounded-2xl max-w-lg w-full max-h-[80vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-bold text-base text-slate-900">Kebijakan Privasi</h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-3.5 text-xs text-slate-600 leading-relaxed">
              <p>
                Kami melindungi privasi data pribadi Anda saat menggunakan platform BanyuwangiTrip.
              </p>
              <p>
                <strong>Penggunaan Data:</strong> Nama, nomor telepon, dan email digunakan hanya untuk keperluan konfirmasi pesanan, koordinasi penjemputan dengan pemandu, dan pengiriman bukti pembayaran.
              </p>
              <p>
                <strong>Keamanan:</strong> Seluruh transaksi dilindungi enkripsi standar industri dan gateway pembayaran resmi. Data pribadi Anda tidak pernah dijual atau disebarluaskan tanpa persetujuan.
              </p>
            </div>
            <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-end">
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="btn-primary text-xs font-semibold px-4 py-2 rounded-xl"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
