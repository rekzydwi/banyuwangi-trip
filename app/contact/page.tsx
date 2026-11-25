import type { Metadata } from "next";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { ContactFormClient } from "@/components/contact/ContactFormClient";

export const metadata: Metadata = {
  title: "Hubungi Kami",
  description:
    "Hubungi tim Banyuwangi Trip untuk konsultasi paket wisata, pemesanan grup, atau informasi rute perjalanan di Banyuwangi.",
  alternates: {
    canonical: "/contact",
  },
};

export default function ContactPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#F3F8FA] text-[#1B3A4B]">
      <Navbar />

      {/* ─── Hero Banner ─── */}
      <section className="bg-gradient-to-b from-[#F3F8FA] via-white to-[#F3F8FA] py-14 sm:py-20 text-center text-[#1B3A4B] border-b border-[#E2EAF0] relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(#3B9ECF_1px,transparent_1px)] [background-size:24px_24px] opacity-10 pointer-events-none" />
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <span className="text-xs font-bold uppercase tracking-widest text-[#3B9ECF] block mb-2">
            — HUBUNGI KAMI —
          </span>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-[#1B3A4B] mb-3">
            Contact Us
          </h1>
          <p className="text-xs sm:text-sm md:text-base text-[#8299A5] max-w-xl mx-auto leading-relaxed">
            Ada pertanyaan atau ingin merencanakan perjalanan ke Banyuwangi? Tim kami siap membantu.
          </p>
        </div>
      </section>

      {/* ─── Main 2-Column Content ─── */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 w-full flex-1">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* Kolom Kiri: Form Pesan WhatsApp (lg:col-span-6) */}
          <div className="lg:col-span-6">
            <ContactFormClient />
          </div>

          {/* Kolom Kanan: Informasi Kantor, Kontak, dan Peta (lg:col-span-6) */}
          <div className="lg:col-span-6 space-y-6">
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-[#E2EAF0] shadow-2xs space-y-5">
              {/* Alamat Kantor */}
              <div className="flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-xl bg-[#F3F8FA] text-[#3B9ECF] flex items-center justify-center shrink-0 text-base mt-0.5 border border-[#E2EAF0]">
                  📍
                </div>
                <div>
                  <h3 className="text-xs font-bold text-[#1B3A4B] uppercase tracking-wider mb-1">
                    Alamat Kantor
                  </h3>
                  <p className="text-xs sm:text-sm text-[#274454] leading-relaxed">
                    Perum Gedong Blk. D No.4, Kertosari, Kec. Banyuwangi, Kabupaten Banyuwangi, Jawa Timur 68416
                  </p>
                </div>
              </div>

              {/* WhatsApp */}
              <div className="flex items-start gap-3.5 pt-3 border-t border-[#E2EAF0]">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 text-base mt-0.5 border border-emerald-100">
                  💬
                </div>
                <div>
                  <h3 className="text-xs font-bold text-[#1B3A4B] uppercase tracking-wider mb-1">
                    WhatsApp Reservasi
                  </h3>
                  <a
                    href={`https://wa.me/${process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "6281234567890"}?text=Halo%20Admin%20Banyuwangi%20Trip`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs sm:text-sm text-[#3B9ECF] hover:text-[#274454] font-semibold inline-flex items-center gap-1.5 transition"
                  >
                    <span>Hubungi Admin Reservasi via WhatsApp</span>
                  </a>
                </div>
              </div>

              {/* Email */}
              <div className="flex items-start gap-3.5 pt-3 border-t border-[#E2EAF0]">
                <div className="w-9 h-9 rounded-xl bg-[#F3F8FA] text-[#3B9ECF] flex items-center justify-center shrink-0 text-base mt-0.5 border border-[#E2EAF0]">
                  ✉️
                </div>
                <div>
                  <h3 className="text-xs font-bold text-[#1B3A4B] uppercase tracking-wider mb-1">
                    Email
                  </h3>
                  <a
                    href="mailto:info@tripbanyuwangi.com"
                    className="text-xs sm:text-sm text-[#274454] hover:text-[#3B9ECF] font-medium transition"
                  >
                    info@tripbanyuwangi.com
                  </a>
                </div>
              </div>

              {/* Ikuti Kami */}
              <div className="pt-3 border-t border-[#E2EAF0]">
                <h3 className="text-xs font-bold text-[#1B3A4B] uppercase tracking-wider mb-2">
                  Ikuti Kami
                </h3>
                <div className="flex items-center gap-3">
                  <a
                    href="https://instagram.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-8 h-8 rounded-lg bg-[#F3F8FA] text-[#274454] hover:bg-[#3B9ECF] hover:text-white border border-[#E2EAF0] flex items-center justify-center transition"
                    aria-label="Instagram"
                  >
                    <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
                    </svg>
                  </a>
                  <a
                    href="https://tiktok.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-8 h-8 rounded-lg bg-[#F3F8FA] text-[#274454] hover:bg-[#3B9ECF] hover:text-white border border-[#E2EAF0] flex items-center justify-center transition"
                    aria-label="TikTok"
                  >
                    <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.24 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" />
                    </svg>
                  </a>
                </div>
              </div>
            </div>

            {/* Embedded Map Section */}
            <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#E2EAF0] shadow-2xs space-y-3">
              <div className="flex items-center justify-between text-xs font-semibold text-[#1B3A4B]">
                <span>Peta Lokasi Kantor</span>
                <a
                  href="https://maps.google.com/?q=-8.2192,114.3692"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#3B9ECF] hover:text-[#274454] font-semibold inline-flex items-center gap-1 transition"
                >
                  <span>Open in Maps</span>
                </a>
              </div>
              <div className="relative aspect-[16/9] w-full rounded-2xl overflow-hidden bg-slate-100 border border-slate-200">
                <iframe
                  title="Peta Lokasi Trip Banyuwangi"
                  src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d15797.106461971168!2d114.360155!3d-8.219245!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x2dd150c2668b2097%3A0x6b44a30e84b7264a!2sKertosari%2C%20Kec.%20Banyuwangi%2C%20Kabupaten%20Banyuwangi%2C%20Jawa%20Timur!5e0!3m2!1sid!2sid!4v1700000000000!5m2!1sid!2sid"
                  width="100%"
                  height="100%"
                  style={{ border: 0 }}
                  allowFullScreen={false}
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  className="w-full h-full"
                />
              </div>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}

