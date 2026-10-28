import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { requireAdmin, type SessionUser } from "@/lib/auth";
import { AdminSidebar } from "@/components/admin/AdminSidebar";
import { AdminLogoutButton } from "../AdminLogoutButton";
import { AdminTripsClient } from "./AdminTripsClient";

export const metadata = {
  title: "Kelola Paket Wisata | Admin BanyuwangiTrip",
  description: "Panel pengelolaan daftar paket wisata, status publikasi, dan informasi destinasi Banyuwangi.",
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
      <main className="flex-1 p-6 md:p-8 lg:p-10 max-w-7xl mx-auto w-full space-y-6">
        {/* Top Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 mb-1">
              <Link href="/admin" className="hover:text-emerald-700 transition">
                Dashboard
              </Link>
              <span>/</span>
              <span className="text-slate-700">Paket Wisata</span>
            </div>
            <h1 className="text-2xl md:text-3xl font-extrabold text-slate-900 tracking-tight">
              Manajemen Paket Wisata
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/admin"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
            >
              ← Dashboard
            </Link>
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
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
            <div className="w-9 h-9 border-3 border-emerald-600 border-t-transparent rounded-full animate-spin" />
            <p className="text-xs font-semibold">Memverifikasi hak akses admin...</p>
          </div>
        </div>
      }
    >
      <AdminTripsPageContent />
    </Suspense>
  );
}
