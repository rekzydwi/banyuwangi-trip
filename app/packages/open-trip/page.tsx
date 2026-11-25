import type { Metadata } from "next";
import { connection } from "next/server";
import { getOpenTripPackages } from "@/lib/trip-catalog";
import { PackageListingView } from "@/components/packages/PackageListingView";

export const metadata: Metadata = {
  title: "Open Trip Banyuwangi (Gabung & Hemat)",
  description:
    "Gabung open trip Banyuwangi termurah dan terpercaya. Berbagi biaya, bertemu teman baru, dan nikmati petualangan seru tanpa repot.",
  alternates: {
    canonical: "/packages/open-trip",
  },
};

export default async function OpenTripPage() {
  await connection();
  const trips = await getOpenTripPackages();

  return (
    <PackageListingView
      pageTitle="Paket Wisata Banyuwangi"
      breadcrumbLabel="Open Trip"
      categoryCardTitle="OPEN TRIP BANYUWANGI"
      categoryCardDesc="Pilihan trip hemat dan seru untuk Anda yang ingin bertualang sendiri atau bersama teman tanpa harus sewa kendaraan privat. Jadwal keberangkatan pasti setiap minggu."
      sectionHeading="Pilihan Open Trip Populer"
      sectionSubheading="Discover the most sought-after locations for your next adventure"
      trips={trips}
      emptyStateTitle="Belum Ada Jadwal Open Trip Terbuka"
      emptyStateDesc="Jadwal open trip berikutnya sedang dikoordinasikan oleh tim pemandu kami. Silakan hubungi kami untuk informasi tanggal keberangkatan berikutnya."
    />
  );
}

