"use client";

import { useState, useEffect } from "react";
import Link from "next/link";

// ─── WhatsApp Icon ────────────────────────────────────────────────────────────
function WhatsAppIcon({ className = "w-4 h-4 shrink-0" }: { className?: string }) {
  return (
    <svg className={className} fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" />
    </svg>
  );
}

export function Footer() {
  const [activeModal, setActiveModal] = useState<"terms" | "privacy" | null>(null);
  const [newsletterEmail, setNewsletterEmail] = useState("");
  const [newsletterSent, setNewsletterSent] = useState(false);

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

  const handleNewsletterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (newsletterEmail.trim()) {
      setNewsletterSent(true);
      setNewsletterEmail("");
      setTimeout(() => setNewsletterSent(false), 4000);
    }
  };

  return (
    <>
      <footer className="relative bg-[#081a2e] text-slate-300 pt-8 mt-16 overflow-hidden">
        {/* Wavy top edge SVG divider (matching reference site visual shape) */}
        <div className="absolute top-0 left-0 right-0 w-full overflow-hidden leading-none pointer-events-none -translate-y-[99%]">
          <svg
            className="relative block w-full h-8 sm:h-12 md:h-16 text-[#081a2e]"
            viewBox="0 0 1200 120"
            preserveAspectRatio="none"
            fill="currentColor"
          >
            <path d="M0,0 C150,90 350,-40 500,45 C650,130 900,10 1200,60 L1200,120 L0,120 Z" />
          </svg>
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-8 items-start">
            {/* ─── Kolom 1: Profil Kantor & Newsletter (lg:col-span-4) ─── */}
            <div className="lg:col-span-4 space-y-4">
              <Link href="/" className="inline-flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-sky-500 text-white flex items-center justify-center font-bold text-sm shadow-md">
                  TB
                </div>
                <span className="text-xl font-extrabold text-white tracking-tight">
                  Trip <span className="text-sky-400">Banyuwangi</span>
                </span>
              </Link>

              <div className="space-y-2 text-xs sm:text-sm text-slate-300 leading-relaxed">
                <p className="max-w-sm">
                  Jl. Kapten Waroka No.08, Tukangkayu, Kec. Banyuwangi, Kabupaten Banyuwangi, Jawa Timur 68416
                </p>
                <p>
                  <a
                    href="mailto:triptureexperience@gmail.com"
                    className="text-sky-400 hover:text-sky-300 transition-colors font-medium"
                  >
                    banyuwangitrip@gmail.com
                  </a>
                </p>
              </div>

              {/* Newsletter Form */}
              <form onSubmit={handleNewsletterSubmit} className="pt-2 max-w-sm">
                <div className="relative flex items-center">
                  <input
                    type="email"
                    value={newsletterEmail}
                    onChange={(e) => setNewsletterEmail(e.target.value)}
                    placeholder="Email"
                    required
                    className="w-full bg-[#0d2642] border border-white/20 rounded-full px-4 py-2.5 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-sky-400 pr-12 transition"
                  />
                  <button
                    type="submit"
                    aria-label="Kirim Email Newsletter"
                    className="absolute right-1.5 w-8 h-8 rounded-full bg-sky-500 hover:bg-sky-400 text-white flex items-center justify-center transition shadow-xs cursor-pointer"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" />
                    </svg>
                  </button>
                </div>
                {newsletterSent && (
                  <p className="text-[11px] text-sky-400 mt-1.5 font-medium animate-fade-in">
                    ✓ Terima kasih! Kami telah mencatat email Anda untuk info promo terbaru.
                  </p>
                )}
              </form>
            </div>

            {/* ─── Kolom 2: Menu Utama (lg:col-span-2) ─── */}
            <div className="lg:col-span-2 space-y-3">
              <h4 className="text-white font-bold text-sm tracking-wider">
                Navigasi
              </h4>
              <ul className="space-y-2 text-xs sm:text-sm">
                <li>
                  <Link href="/" className="hover:text-sky-400 transition-colors">
                    Home
                  </Link>
                </li>
                <li>
                  <Link href="/tentang-kami" className="hover:text-sky-400 transition-colors">
                    Tentang Kami
                  </Link>
                </li>
                <li>
                  <Link href="/destinasi" className="hover:text-sky-400 transition-colors">
                    Destinasi
                  </Link>
                </li>
                <li>
                  <Link href="/packages" className="hover:text-sky-400 transition-colors">
                    Packages
                  </Link>
                </li>
                <li>
                  <Link href="/artikel" className="hover:text-sky-400 transition-colors">
                    Artikel & Panduan
                  </Link>
                </li>
                <li>
                  <Link href="/contact" className="hover:text-sky-400 transition-colors">
                    Contact
                  </Link>
                </li>
              </ul>
            </div>

            {/* ─── Kolom 3: Kategori Paket (lg:col-span-2) ─── */}
            <div className="lg:col-span-2 space-y-3">
              <h4 className="text-white font-bold text-sm tracking-wider">
                Kategori Paket
              </h4>
              <ul className="space-y-2 text-xs sm:text-sm">
                <li>
                  <Link href="/packages/open-trip" className="hover:text-sky-400 transition-colors">
                    Open Trip
                  </Link>
                </li>
                <li>
                  <Link href="/packages/one-day" className="hover:text-sky-400 transition-colors">
                    One Day Trip
                  </Link>
                </li>
                <li>
                  <Link href="/packages/2d1n" className="hover:text-sky-400 transition-colors">
                    Private Trip 2D1N
                  </Link>
                </li>
                <li>
                  <Link href="/packages/3d2n" className="hover:text-sky-400 transition-colors">
                    Paket 3D2N
                  </Link>
                </li>
                <li>
                  <Link href="/contact" className="hover:text-sky-400 transition-colors">
                    Group Trip & Gathering
                  </Link>
                </li>
              </ul>
            </div>

            {/* ─── Kolom 4: Kebijakan & Terms (lg:col-span-2) ─── */}
            <div className="lg:col-span-2 space-y-3">
              <h4 className="text-white font-bold text-sm tracking-wider">
                Kebijakan
              </h4>
              <ul className="space-y-2 text-xs sm:text-sm">
                <li>
                  <button
                    type="button"
                    onClick={() => setActiveModal("privacy")}
                    className="hover:text-sky-400 transition-colors text-left cursor-pointer"
                  >
                    Privacy Policy
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setActiveModal("terms")}
                    className="hover:text-sky-400 transition-colors text-left cursor-pointer"
                  >
                    Terms & Conditions
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setActiveModal("terms")}
                    className="hover:text-sky-400 transition-colors text-left cursor-pointer"
                  >
                    Accessibility Statement
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setActiveModal("privacy")}
                    className="hover:text-sky-400 transition-colors text-left cursor-pointer"
                  >
                    Cookie Policy
                  </button>
                </li>
              </ul>
            </div>

            {/* ─── Kolom 5: WhatsApp Action Pill (lg:col-span-2) ─── */}
            <div className="lg:col-span-2 flex flex-col items-start lg:items-end justify-start pt-1">
              <a
                href={`https://wa.me/${process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "6281234567890"}?text=Halo%20Tripture`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-sky-500 hover:bg-sky-600 text-white font-bold text-xs sm:text-sm shadow-md shadow-sky-500/25 transition-all hover:scale-102"
              >
                <WhatsAppIcon className="w-4 h-4 text-white" />
                <span>WhatsApp</span>
              </a>
            </div>
          </div>

          {/* ─── Bottom Copyright & Social Icons Row ─── */}
          <div className="border-t border-white/10 mt-12 pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
            <p className="text-center sm:text-left">
              © {new Date().getFullYear()} Tripture Experience. All Rights Reserved.
            </p>

            <div className="flex items-center gap-4 text-slate-400">
              <a
                href="https://instagram.com"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram"
                className="hover:text-white transition"
              >
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
                </svg>
              </a>
              <a
                href="https://tiktok.com"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="TikTok"
                className="hover:text-white transition"
              >
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.24 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" />
                </svg>
              </a>
            </div>
          </div>
        </div>
      </footer>

      {/* ─── Terms Modal ─── */}
      {activeModal === "terms" && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveModal(null);
          }}
        >
          <div className="bg-[#0c1c33] text-slate-200 rounded-2xl max-w-lg w-full max-h-[80vh] flex flex-col shadow-2xl border border-white/20 overflow-hidden">
            <div className="p-5 border-b border-white/10 flex items-center justify-between">
              <h3 className="font-bold text-base text-white">Ketentuan Layanan Trip Banyuwangi</h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-3.5 text-xs text-slate-300 leading-relaxed">
              <p>
                <strong>1. Pemesanan & Pembayaran:</strong> Seluruh pemesanan paket wisata wajib diselesaikan pembayarannya sebelum batas waktu tagihan kedaluwarsa sesuai instruksi Midtrans.
              </p>
              <p>
                <strong>2. Kebijakan Pembatalan (Refund):</strong> Pengajuan pembatalan sebelum batas H-10 berhak atas pengembalian dana 100% dari biaya yang memenuhi syarat. Pengajuan pembatalan pada atau setelah H-10 berhak atas pengembalian 50% (DP non-refundable).
              </p>
              <p>
                <strong>3. Keselamatan & Perlengkapan:</strong> Peserta wajib mematuhi instruksi pemandu lokal dan menjaga kelestarian alam Banyuwangi.
              </p>
            </div>
            <div className="p-4 border-t border-white/10 bg-white/5 flex justify-end">
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs font-semibold"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── Privacy Modal ─── */}
      {activeModal === "privacy" && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveModal(null);
          }}
        >
          <div className="bg-[#0c1c33] text-slate-200 rounded-2xl max-w-lg w-full max-h-[80vh] flex flex-col shadow-2xl border border-white/20 overflow-hidden">
            <div className="p-5 border-b border-white/10 flex items-center justify-between">
              <h3 className="font-bold text-base text-white">Kebijakan Privasi</h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-3.5 text-xs text-slate-300 leading-relaxed">
              <p>
                Kami melindungi privasi data pribadi Anda saat menggunakan platform Trip Banyuwangi.
              </p>
              <p>
                <strong>Penggunaan Data:</strong> Data Anda (nama, email, nomor WhatsApp) hanya digunakan untuk keperluan konfirmasi pesanan, koordinasi penjemputan tur dengan pemandu, dan konfirmasi pembayaran.
              </p>
            </div>
            <div className="p-4 border-t border-white/10 bg-white/5 flex justify-end">
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs font-semibold"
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

export default Footer;
