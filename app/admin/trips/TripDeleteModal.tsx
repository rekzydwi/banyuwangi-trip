"use client";

import { useState } from "react";

interface TripDeleteModalProps {
  isOpen: boolean;
  trip: { id: string; title: string; slug: string } | null;
  onClose: () => void;
  onSuccess: () => void;
}

export function TripDeleteModal({
  isOpen,
  trip,
  onClose,
  onSuccess,
}: TripDeleteModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen || !trip) return null;

  async function handleDelete() {
    if (!trip) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`/api/admin/trips/${trip.id}`, {
        method: "DELETE",
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Gagal mengarsipkan paket wisata.");
      }

      onSuccess();
      onClose();
    } catch (err) {
      console.error("[TripDeleteModal error]:", err);
      setError(
        err instanceof Error ? err.message : "Terjadi kesalahan saat mengarsipkan."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-dialog-title"
    >
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-slate-200 p-6 space-y-4">
        {/* Header Icon */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
            <svg
              className="w-5 h-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z"
              />
            </svg>
          </div>
          <div>
            <h3
              id="delete-dialog-title"
              className="text-lg font-bold text-slate-900"
            >
              Arsipkan Paket Wisata?
            </h3>
            <p className="text-xs text-slate-500">Konfirmasi status arsip paket</p>
          </div>
        </div>

        {/* Content */}
        <p className="text-sm text-slate-600 leading-relaxed">
          Apakah Anda yakin ingin mengarsipkan paket wisata{" "}
          <span className="font-semibold text-slate-900">&ldquo;{trip.title}&rdquo;</span>?
        </p>

        <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800 leading-5">
          <p className="font-semibold">Informasi:</p>
          <p className="mt-0.5">
            Paket yang diarsipkan tidak akan ditampilkan pada katalog publik buyer.
            Seluruh data riwayat pemesanan dan jadwal yang terkait tetap tersimpan aman.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700"
          >
            {error}
          </div>
        )}

        {/* Actions */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 transition disabled:opacity-50 cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleDelete}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 transition disabled:opacity-50 cursor-pointer shadow-xs shadow-amber-600/20"
          >
            {loading && (
              <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
            )}
            <span>{loading ? "Mengarsipkan..." : "Ya, Arsipkan Paket"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
