import type { Metadata } from "next";

export const metadata: Metadata = {
  title: {
    absolute: "Daftar Akun | Trip Banyuwangi",
  },
  robots: {
    index: false,
    follow: false,
  },
};

export default function RegisterLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
