import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { requireAdmin, type SessionUser } from "@/lib/auth";
import { AdminSidebar } from "@/components/admin/AdminSidebar";
import { ArticleEditor } from "@/components/admin/articles/ArticleEditor";

export const metadata = {
  title: "Tulis Artikel Baru | Admin Trip Banyuwangi",
  description: "Form pembuatan artikel panduan destinasi dan wisata Banyuwangi.",
};

export default async function NewArticlePage() {
  await connection();

  let admin: SessionUser;
  try {
    admin = await requireAdmin();
  } catch (error) {
    const isUnauthorized =
      error instanceof Error && error.message === "UNAUTHORIZED";
    if (isUnauthorized) redirect("/login");
    redirect("/");
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col md:flex-row">
      <AdminSidebar admin={admin} currentPath="/admin/articles" />

      <main className="flex-1 p-6 md:p-8 lg:p-10 max-w-7xl mx-auto w-full space-y-6">
        {/* Breadcrumb & Header */}
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 mb-1">
            <Link href="/admin" className="hover:text-emerald-700 transition">
              Dashboard
            </Link>
            <span>/</span>
            <Link href="/admin/articles" className="hover:text-emerald-700 transition">
              Artikel
            </Link>
            <span>/</span>
            <span className="text-slate-700">Tulis Artikel Baru</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Tulis Artikel Wisata Baru
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Buat konten artikel modular berbasis blok, atur cover, tag, waktu baca, dan jadwal publikasi.
          </p>
        </div>

        {/* Editor Form */}
        <ArticleEditor isEditMode={false} />
      </main>
    </div>
  );
}

