import type { Metadata } from "next";
import { connection } from "next/server";
import { get2D1NPackages } from "@/lib/trip-catalog";
import { PackageListingView } from "@/components/packages/PackageListingView";

export const metadata: Metadata = {
  title: "Paket Wisata Banyuwangi 2 Hari 1 Malam (2D1N)",
  description:
    "Eksplorasi keindahan Banyuwangi selama 2 hari 1 malam. Perpaduan sempurna antara petualangan api biru Kawah Ijen dan savana Baluran.",
  alternates: {
    canonical: "/packages/2d1n",
  },
};

export default async function Package2D1NPage() {
  await connection();
  const trips = await get2D1NPackages();

  return (
    <PackageListingView
      pageTitle="Paket Wisata Banyuwangi"
      breadcrumbLabel="2 Hari 1 Malam (2D1N)"
      categoryCardTitle="2 DAY 1 NIGHT (2D1N)"
      categoryCardDesc="Maksimalkan liburan singkat Anda dengan paket 2 hari 1 malam. Jelajahi kawah mistis, savana liar, dan pesisir eksotis dengan ritme santai dan nyaman."
      sectionHeading="Paket Wisata 2D1N Pilihan"
      sectionSubheading="Discover the most sought-after locations for your next adventure"
      trips={trips}
      emptyStateTitle="Belum Ada Paket 2D1N Tersedia"
      emptyStateDesc="Paket wisata 2 Hari 1 Malam sedang dalam proses kurasi jadwal dan fasilitas. Silakan hubungi admin kami untuk memesan paket privat kustom."
    />
  );
}

