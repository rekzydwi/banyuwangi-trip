import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { requireAdmin, type SessionUser } from "@/lib/auth";
import { AdminSidebar } from "@/components/admin/AdminSidebar";
import { AdminArticlesClient } from "./AdminArticlesClient";

export const metadata = {
  title: "Kelola Artikel | Admin Trip Banyuwangi",
  description: "Manajemen artikel panduan wisata, destinasi, dan kuliner Banyuwangi.",
};

export default async function AdminArticlesPage() {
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

    // Jika bukan admin
    redirect("/");
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col md:flex-row">
      <AdminSidebar admin={admin} currentPath="/admin/articles" />

      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 w-full space-y-5">
        {/* Top Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-400 mb-1">
              <Link href="/admin" className="hover:text-emerald-700 transition">
                Dashboard
              </Link>
              <span>/</span>
              <span className="text-slate-700">Artikel</span>
            </div>
            <h1 className="text-xl sm:text-2xl lg:text-[28px] font-extrabold text-slate-900 tracking-tight">
              Manajemen Artikel Wisata
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Kelola artikel panduan destinasi, tips perjalanan, kuliner, dan budaya Banyuwangi.
            </p>
          </div>
        </div>

        <Suspense
          fallback={
            <div className="p-8 text-center text-xs text-slate-400">
              Memuat data artikel...
            </div>
          }
        >
          <AdminArticlesClient />
        </Suspense>
      </main>
    </div>
  );
}

