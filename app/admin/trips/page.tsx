import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { requireAdmin, type SessionUser } from "@/lib/auth";
import { AdminSidebar } from "@/components/admin/AdminSidebar";
import { AdminLogoutButton } from "../AdminLogoutButton";
import { AdminTripsClient } from "./AdminTripsClient";

export const metadata = {
  title: "Kelola Paket Wisata | Admin Trip Banyuwangi",
  description: "Panel pengelolaan daftar paket wisata, tier harga, jadwal keberangkatan, dan status publikasi.",
};

async function AdminTripsPageContent() {
  await connection();

  // ─── Proteksi Server-Side: Wajib Role ADMIN ────────────────────────────────
  let admin: SessionUser;
  try {
    admin = await requireAdmin();
  } catch (error) {
    const isUnauthorized =
      error instanceof Error && error.message === "UNAUTHORIZED";

    if (isUnauthorized) {
      redirect("/login");
    }

    // Jika pengguna bukan ADMIN (misal role BUYER) atau ditangguhkan
    redirect("/");
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col md:flex-row">
      {/* ─── Sidebar Navigasi Admin ─────────────────────────────────────────── */}
      <AdminSidebar admin={admin} currentPath="/admin/trips" />

      {/* ─── Konten Utama ───────────────────────────────────────────────────── */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 w-full space-y-6">
        {/* Top Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-200/80">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-400 mb-1">
              <Link href="/admin" className="hover:text-sky-600 transition">
                Dashboard
              </Link>
              <span>/</span>
              <span className="text-sky-600 font-bold">Paket Wisata</span>
            </div>
            <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-slate-900 tracking-tight">
              Manajemen Paket Wisata
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-500">
              Kelola informasi paket wisata, variasi harga (tier), jadwal keberangkatan, dan status publikasi.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <Link
              href="/admin"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 hover:text-sky-600"
            >
              Dashboard
            </Link>
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 hover:text-sky-600"
            >
              Lihat Website
            </Link>
            <AdminLogoutButton />
          </div>
        </div>

        {/* ─── Client Interactive Management Table & Modals ─────────────────── */}
        <AdminTripsClient />
      </main>
    </div>
  );
}

export default function AdminTripsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50">
          <div className="flex flex-col items-center gap-3 text-slate-500">
            <div className="w-8 h-8 border-3 border-sky-500 border-t-transparent rounded-full animate-spin" />
            <p className="text-xs font-semibold">Memverifikasi hak akses admin...</p>
          </div>
        </div>
      }
    >
      <AdminTripsPageContent />
    </Suspense>
  );
}
