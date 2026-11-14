import Link from "next/link";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { TripCard, type TripCardData } from "@/components/TripCard";

// ─── WhatsApp Icon ──────────────────────────────────────────────────────────
function WhatsAppIcon({ className = "w-4 h-4 shrink-0" }: { className?: string }) {
  return (
    <svg className={className} fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" />
    </svg>
  );
}

export interface PackageListingViewProps {
  pageTitle: string;
  breadcrumbLabel: string;
  categoryCardTitle: string;
  categoryCardDesc: string;
  sectionHeading: string;
  sectionSubheading?: string;
  trips: TripCardData[];
  emptyStateTitle?: string;
  emptyStateDesc?: string;
}

export function PackageListingView({
  pageTitle,
  breadcrumbLabel,
  categoryCardTitle,
  categoryCardDesc,
  sectionHeading,
  sectionSubheading = "Pilihan paket perjalanan terbaik dengan pemandu lokal berpengalaman dan fasilitas lengkap.",
  trips,
  emptyStateTitle = "Belum Ada Paket Wisata Pada Kategori Ini",
  emptyStateDesc = "Paket wisata untuk kategori ini sedang disiapkan oleh tim Trip Banyuwangi. Silakan periksa kategori lain atau hubungi admin via WhatsApp untuk pesanan kustom.",
}: PackageListingViewProps) {
  return (
    <div className="min-h-screen flex flex-col bg-[#F3F8FA] text-[#1B3A4B]">
      <Navbar />

      {/* ─── Hero Banner with Breadcrumbs ─── */}
      <section className="bg-gradient-to-b from-[#F3F8FA] via-white to-[#F3F8FA] py-14 sm:py-20 text-center text-[#1B3A4B] border-b border-[#E2EAF0] relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(#3B9ECF_1px,transparent_1px)] [background-size:24px_24px] opacity-10 pointer-events-none" />
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-[#1B3A4B] mb-3">
            {pageTitle}
          </h1>
          <nav aria-label="Breadcrumb" className="text-xs sm:text-sm text-[#8299A5]">
            <Link href="/" className="hover:text-[#3B9ECF] transition">
              Beranda
            </Link>{" "}
            &gt;{" "}
            <Link href="/packages" className="hover:text-[#3B9ECF] transition">
              Paket Wisata
            </Link>{" "}
            {breadcrumbLabel !== "Semua Paket" && (
              <>
                &gt; <span className="text-[#3B9ECF] font-semibold">{breadcrumbLabel}</span>
              </>
            )}
          </nav>
        </div>
      </section>

      {/* ─── Sub-Banner / Category Highlight Card ─── */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 -mt-6 sm:-mt-8 w-full z-10 relative">
        <div className="rounded-2xl sm:rounded-3xl bg-gradient-to-br from-[#1B3A4B] via-[#204052] to-[#274454] text-white p-6 sm:p-10 text-center shadow-xl border border-[#274454]">
          <h2 className="text-xl sm:text-3xl font-extrabold tracking-wide uppercase mb-2">
            {categoryCardTitle}
          </h2>
          <p className="text-xs sm:text-sm text-[#E2EAF0] max-w-2xl mx-auto leading-relaxed font-light">
            {categoryCardDesc}
          </p>
        </div>
      </section>

      {/* ─── Package Grid Section ─── */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16 w-full flex-1">
        <div className="text-center max-w-2xl mx-auto mb-10 sm:mb-12">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#1B3A4B] tracking-tight mb-1.5">
            {sectionHeading}
          </h2>
          <p className="text-xs sm:text-sm text-[#8299A5] leading-relaxed">
            {sectionSubheading}
          </p>
        </div>

        {trips.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-7">
            {trips.map((trip) => (
              <TripCard key={trip.id} trip={trip} />
            ))}
          </div>
        ) : (
          <div className="p-8 sm:p-14 text-center bg-white rounded-2xl border border-[#E2EAF0] max-w-xl mx-auto shadow-2xs">
            <div className="w-14 h-14 rounded-full bg-[#F3F8FA] text-[#3B9ECF] mx-auto flex items-center justify-center mb-4 text-2xl border border-[#E2EAF0]">
              🏖️
            </div>
            <h3 className="text-base sm:text-lg font-bold text-[#1B3A4B] mb-1.5">
              {emptyStateTitle}
            </h3>
            <p className="text-xs sm:text-sm text-[#8299A5] leading-relaxed mb-6">
              {emptyStateDesc}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/packages"
                className="px-4 py-2.5 rounded-xl bg-[#1B3A4B] hover:bg-[#274454] text-white text-xs font-semibold transition"
              >
                Lihat Semua Paket
              </Link>
              <a
                href={`https://wa.me/${process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "6281234567890"}?text=Halo%20Trip%20Banyuwangi,%20saya%20ingin%20konsultasi%20paket%20wisata`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#3B9ECF] hover:bg-[#2b84b2] text-white text-xs font-bold transition shadow-xs"
              >
                <WhatsAppIcon className="w-4 h-4 text-white" />
                <span>Konsultasi WhatsApp</span>
              </a>
            </div>
          </div>
        )}
      </main>

      {/* ─── Call to Action Section ─── */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pb-14 sm:pb-20 w-full">
        <div className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-[#1B3A4B] via-[#204052] to-[#274454] p-8 sm:p-14 text-center text-white shadow-xl border border-[#274454]">
          <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight mb-3">
            Mulai Petualangan Anda di Banyuwangi
          </h2>
          <p className="text-xs sm:text-sm md:text-base text-[#E2EAF0] max-w-xl mx-auto leading-relaxed mb-8 font-light">
            Hubungi tim lokal kami untuk mendapatkan penawaran terbaik dan rekomendasi itinerary sesuai keinginan Anda.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3.5">
            <a
              href={`https://wa.me/${process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "6281234567890"}?text=Halo%20Admin%20Banyuwangi%20Trip,%20saya%20ingin%20konsultasi%20paket%20wisata`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#3B9ECF] hover:bg-[#2b84b2] text-white font-bold text-xs sm:text-sm shadow-md transition-all hover:scale-102"
            >
              <WhatsAppIcon className="w-4 h-4 text-white" />
              <span>WhatsApp Resmi</span>
            </a>
            <Link
              href="/contact"
              className="inline-flex items-center px-6 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white border border-white/30 font-semibold text-xs sm:text-sm transition-all hover:scale-102 backdrop-blur-xs"
            >
              Hubungi Kami
            </Link>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
