import type { Metadata } from "next";
import { connection } from "next/server";
import { getOneDayPackages } from "@/lib/trip-catalog";
import { PackageListingView } from "@/components/packages/PackageListingView";

export const metadata: Metadata = {
  title: "Paket Wisata Banyuwangi 1 Hari (One Day Trip)",
  description:
    "Nikmati keindahan Banyuwangi dalam satu hari penuh petualangan. Cocok untuk Anda yang memiliki waktu terbatas namun ingin pengalaman maksimal.",
  alternates: {
    canonical: "/packages/one-day",
  },
};

export default async function OneDayTripPage() {
  await connection();
  const trips = await getOneDayPackages();

  return (
    <PackageListingView
      pageTitle="Paket Wisata Banyuwangi"
      breadcrumbLabel="One Day Trip"
      categoryCardTitle="1 DAY TRIP"
      categoryCardDesc="Nikmati keindahan Banyuwangi dalam satu hari penuh petualangan. Cocok untuk kamu yang punya waktu terbatas namun ingin pengalaman maksimal."
      sectionHeading="1 Day Trip Private & Regular Tour"
      sectionSubheading="Discover the most sought-after locations for your next adventure"
      trips={trips}
      emptyStateTitle="Belum Ada Paket 1 Day Trip"
      emptyStateDesc="Paket wisata One Day Trip sedang diperbarui oleh pengelola. Silakan hubungi kami untuk mendapatkan rencana perjalanan satu hari khusus."
    />
  );
}

