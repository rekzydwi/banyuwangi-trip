import type { Metadata } from "next";
import { connection } from "next/server";
import { getAllPackages } from "@/lib/trip-catalog";
import { PackageListingView } from "@/components/packages/PackageListingView";

export const metadata: Metadata = {
  title: "Semua Paket Wisata",
  description:
    "Daftar lengkap paket wisata open trip dan private tour di Banyuwangi. Temukan paket liburan impian Anda dengan harga transparan dan pemandu lokal profesional.",
  alternates: {
    canonical: "/packages",
  },
};

export default async function AllPackagesPage() {
  await connection();
  const trips = await getAllPackages();

  return (
    <PackageListingView
      pageTitle="Paket Wisata Banyuwangi"
      breadcrumbLabel="Semua Paket"
      categoryCardTitle="SEMUA PAKET WISATA"
      categoryCardDesc="Jelajahi seluruh pilihan paket wisata terbaik di Banyuwangi, mulai dari tur satu hari hingga liburan lengkap multi-hari bersama keluarga dan sahabat."
      sectionHeading="Pilihan Paket Wisata Terbaik"
      sectionSubheading="Discover the most sought-after locations for your next adventure"
      trips={trips}
      emptyStateTitle="Belum Ada Paket Wisata Aktif"
      emptyStateDesc="Saat ini belum ada paket wisata yang dipublikasikan. Silakan hubungi admin via WhatsApp untuk informasi rute kustom."
    />
  );
}

