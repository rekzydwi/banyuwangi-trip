import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { DESTINATIONS } from "@/lib/destinations-data";
import { SITE_NAME, absoluteUrl, jsonLdScript } from "@/lib/seo-config";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams() {
  return DESTINATIONS.map((d) => ({
    slug: d.id,
  }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const destination = DESTINATIONS.find((d) => d.id === slug);

  if (!destination) {
    return {
      title: "Destinasi Tidak Ditemukan",
      robots: { index: false, follow: false },
    };
  }

  const title = `${destination.name} — Panduan Wisata Banyuwangi`;
  const description = destination.description.slice(0, 155).trim() + "…";
  const canonicalPath = `/destinasi/${destination.id}`;

  return {
    title,
    description,
    alternates: {
      canonical: canonicalPath,
    },
    openGraph: {
      title,
      description,
      url: canonicalPath,
      siteName: SITE_NAME,
      locale: "id_ID",
      images: [
        {
          url: destination.image,
          alt: destination.name,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [destination.image],
    },
  };
}

export default async function DestinationDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const destination = DESTINATIONS.find((d) => d.id === slug);

  if (!destination) {
    notFound();
  }

  const destUrl = absoluteUrl(`/destinasi/${destination.id}`);

  const breadcrumbJsonLd = {
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Beranda",
        item: absoluteUrl("/"),
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Destinasi Wisata",
        item: absoluteUrl("/destinasi"),
      },
      {
        "@type": "ListItem",
        position: 3,
        name: destination.name,
        item: destUrl,
      },
    ],
  };

  const destinationJsonLd = {
    "@type": "TouristDestination",
    "@id": destUrl,
    name: destination.name,
    description: destination.description,
    image: [destination.image],
    url: destUrl,
    touristType: destination.category,
    publicAccess: true,
    provider: {
      "@type": "TravelAgency",
      "@id": absoluteUrl("/#organization"),
      name: SITE_NAME,
    },
  };

  const schemaGraph = {
    "@context": "https://schema.org",
    "@graph": [breadcrumbJsonLd, destinationJsonLd],
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F3F8FA] text-[#1B3A4B]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(schemaGraph) }}
      />
      <Navbar />

      {/* Hero Banner */}
      <section className="relative bg-[#1B3A4B] text-white overflow-hidden py-16 sm:py-24">
        <div className="absolute inset-0 z-0">
          <Image
            src={destination.image}
            alt={destination.name}
            fill
            priority
            className="object-cover opacity-40"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#1B3A4B] via-[#1B3A4B]/60 to-transparent" />
        </div>

        <div className="relative z-10 container-wide">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#3B9ECF] bg-[#274454] px-3 py-1 rounded-full border border-[#3B9ECF]/30 mb-3">
              <span>✦</span>
              <span>{destination.category}</span>
            </span>
            <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold tracking-tight text-white leading-tight">
              {destination.name}
            </h1>
            <p className="mt-3 text-base sm:text-lg text-[#3B9ECF] font-medium">
              {destination.tagline}
            </p>
          </div>
        </div>
      </section>

      {/* Breadcrumb Nav */}
      <section className="bg-white border-b border-[#E2EAF0] py-3">
        <div className="container-wide text-xs text-[#8299A5] flex items-center gap-1.5 flex-wrap">
          <Link href="/" className="hover:text-[#3B9ECF] transition font-medium">
            Beranda
          </Link>
          <span>/</span>
          <Link href="/destinasi" className="hover:text-[#3B9ECF] transition font-medium">
            Destinasi Wisata
          </Link>
          <span>/</span>
          <span className="text-[#1B3A4B] font-semibold">{destination.name}</span>
        </div>
      </section>

      {/* Main Content */}
      <main className="flex-1 container-wide py-12 sm:py-16">
        <div className="max-w-4xl mx-auto space-y-10">
          {/* Metadata quick facts */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-[#E2EAF0] shadow-2xs">
              <span className="text-xs font-bold uppercase text-[#8299A5] block mb-1">
                Lokasi
              </span>
              <p className="text-sm font-semibold text-[#1B3A4B]">
                {destination.location}
              </p>
            </div>
            <div className="bg-white p-5 rounded-2xl border border-[#E2EAF0] shadow-2xs">
              <span className="text-xs font-bold uppercase text-[#8299A5] block mb-1">
                Waktu Kunjungan Terbaik
              </span>
              <p className="text-sm font-semibold text-[#1B3A4B]">
                {destination.bestTime}
              </p>
            </div>
          </div>

          {/* Deskripsi */}
          <div className="bg-white p-6 sm:p-8 rounded-3xl border border-[#E2EAF0] shadow-xs">
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#1B3A4B] mb-4">
              Tentang {destination.name}
            </h2>
            <p className="text-slate-700 leading-relaxed text-sm sm:text-base">
              {destination.description}
            </p>
          </div>

          {/* Daya Tarik Utama */}
          <div className="bg-white p-6 sm:p-8 rounded-3xl border border-[#E2EAF0] shadow-xs">
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#1B3A4B] mb-4">
              Daya Tarik Utama
            </h2>
            <ul className="space-y-3">
              {destination.highlights.map((hl, idx) => (
                <li key={idx} className="flex items-start gap-3 text-sm sm:text-base text-slate-700">
                  <span className="w-5 h-5 rounded-full bg-sky-100 text-[#3B9ECF] flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">
                    ✓
                  </span>
                  <span>{hl}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* CTA */}
          <div className="p-8 rounded-3xl bg-gradient-to-r from-[#1B3A4B] to-[#274454] text-white flex flex-col sm:flex-row items-center justify-between gap-6 shadow-md">
            <div>
              <h3 className="text-lg sm:text-xl font-bold">
                Tertarik Mengunjungi {destination.name}?
              </h3>
              <p className="text-xs sm:text-sm text-[#E2EAF0] mt-1">
                Jelajahi pilihan paket wisata dan open trip kami yang mencakup destinasi ini.
              </p>
            </div>
            <Link
              href="/packages"
              className="bg-[#3B9ECF] hover:bg-[#2b84b2] text-white font-bold text-xs sm:text-sm px-6 py-3 rounded-full shrink-0 shadow-xs transition"
            >
              Lihat Paket Terkait
            </Link>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
