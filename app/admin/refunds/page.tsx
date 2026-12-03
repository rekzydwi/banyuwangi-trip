import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { requireAdmin, type SessionUser } from "@/lib/auth";
import { AdminSidebar } from "@/components/admin/AdminSidebar";
import { AdminLogoutButton } from "../AdminLogoutButton";
import { AdminRefundsClient } from "./AdminRefundsClient";

export const metadata = {
  title: "Manajemen Refund | Admin Banyuwangi Trip",
  description:
    "Kelola pengajuan pengembalian dana, persetujuan nominal, penolakan, dan pencairan transfer refund Banyuwangi Trip.",
};

export default async function AdminRefundsPage() {
  await connection();

  let admin: SessionUser;
  try {
    admin = await requireAdmin();
  } catch (error) {
    const isUnauthorized =
      error instanceof Error && error.message === "UNAUTHORIZED";

    if (isUnauthorized) {
      redirect("/login");
    }
    redirect("/");
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col md:flex-row">
      <AdminSidebar admin={admin} currentPath="/admin/refunds" />

      <main className="flex-1 p-6 md:p-8 lg:p-10 max-w-7xl mx-auto w-full space-y-6">
        {/* Top Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 mb-1">
              <Link href="/admin" className="hover:text-sky-600 transition">
                Dashboard
              </Link>
              <span>/</span>
              <span className="text-slate-700">Manajemen Refund</span>
            </div>
            <h1 className="text-2xl md:text-3xl font-extrabold text-slate-900 tracking-tight">
              Manajemen Refund
            </h1>
            <p className="mt-1 text-xs md:text-sm text-slate-500">
              Tinjau pengajuan pengembalian dana pelanggan, verifikasi rekening tujuan, setujui atau tolak pengajuan, serta dokumentasikan bukti pencairan transfer.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
            >
              Beranda
            </Link>
            <AdminLogoutButton />
          </div>
        </div>

        {/* Content Client */}
        <Suspense
          fallback={
            <div className="h-96 rounded-2xl bg-white border border-slate-200 p-8 flex items-center justify-center">
              <div className="flex flex-col items-center gap-3">
                <div className="w-8 h-8 border-3 border-sky-500 border-t-transparent rounded-full animate-spin" />
                <p className="text-xs font-medium text-slate-500">
                  Memuat data pengajuan refund...
                </p>
              </div>
            </div>
          }
        >
          <AdminRefundsClient />
        </Suspense>
      </main>
    </div>
  );
}
