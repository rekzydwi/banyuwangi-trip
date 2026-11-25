import type { Metadata } from "next";
import { connection } from "next/server";
import { get3D2NPackages } from "@/lib/trip-catalog";
import { PackageListingView } from "@/components/packages/PackageListingView";

export const metadata: Metadata = {
  title: "Paket Wisata Banyuwangi 3 Hari 2 Malam (3D2N)",
  description:
    "Pengalaman wisata komprehensif 3 hari 2 malam di Banyuwangi. Menikmati gunung, savana, bahari, dan kebudayaan Osing terlengkap.",
  alternates: {
    canonical: "/packages/3d2n",
  },
};

export default async function Package3D2NPage() {
  await connection();
  const trips = await get3D2NPackages();

  return (
    <PackageListingView
      pageTitle="Paket Wisata Banyuwangi"
      breadcrumbLabel="3 Hari 2 Malam (3D2N)"
      categoryCardTitle="3 DAY 2 NIGHT (3D2N)"
      categoryCardDesc="Rangkaian perjalanan wisata terlengkap menjelajahi seluruh pesona Banyuwangi: keajaiban Blue Fire, savana Africa van Java, snorkeling bawah laut Menjangan, serta kearifan lokal Desa Adat Kemiren."
      sectionHeading="Paket Wisata 3D2N Lengkap"
      sectionSubheading="Discover the most sought-after locations for your next adventure"
      trips={trips}
      emptyStateTitle="Belum Ada Paket 3D2N Tersedia"
      emptyStateDesc="Paket wisata 3 Hari 2 Malam sedang disiapkan bersama mitra penginapan dan armada lokal. Hubungi admin kami untuk permintaan itinerary privat khusus rombongan."
    />
  );
}

