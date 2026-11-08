import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { requireAdmin, type SessionUser } from "@/lib/auth";
import { AdminSidebar } from "@/components/admin/AdminSidebar";
import { getAdminArticleById } from "@/lib/article-db";
import { ArticleEditor } from "@/components/admin/articles/ArticleEditor";

interface EditArticlePageProps {
  params: Promise<{ id: string }>;
}

export const metadata = {
  title: "Edit Artikel | Admin Trip Banyuwangi",
  description: "Form penyuntingan artikel panduan destinasi dan wisata Banyuwangi.",
};

export default async function EditArticlePage({ params }: EditArticlePageProps) {
  await connection();
  const { id } = await params;

  let admin: SessionUser;
  try {
    admin = await requireAdmin();
  } catch (error) {
    const isUnauthorized =
      error instanceof Error && error.message === "UNAUTHORIZED";
    if (isUnauthorized) redirect("/login");
    redirect("/");
  }

  const article = await getAdminArticleById(id);
  if (!article) {
    notFound();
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
            <span className="text-slate-700">Edit: {article.title}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Edit Artikel Wisata
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Perbarui konten blok, cover image, informasi SEO, dan status publikasi artikel.
          </p>
        </div>

        {/* Editor Form */}
        <ArticleEditor initialData={article} isEditMode={true} />
      </main>
    </div>
  );
}

