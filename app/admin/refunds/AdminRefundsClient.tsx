"use client";

import { useState, useEffect, useCallback } from "react";
import {
  type AdminRefundRecord,
  type PaginationMeta,
  type RefundCounts,
  REFUND_STATUS_BADGE,
  formatDateTimeID,
  formatRupiah,
} from "./refund-types";
import {
  RefundApproveModal,
  RefundDetailModal,
  RefundProcessModal,
  RefundRejectModal,
} from "./RefundActionModals";

export function AdminRefundsClient() {
  const [refunds, setRefunds] = useState<AdminRefundRecord[]>([]);
  const [counts, setCounts] = useState<RefundCounts>({
    all: 0,
    requested: 0,
    approved: 0,
    processed: 0,
    rejected: 0,
  });
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    perPage: 20,
    total: 0,
    totalPages: 1,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filter & Search state
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  // Notification Banner
  const [notification, setNotification] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Active Modals
  const [detailRefund, setDetailRefund] = useState<AdminRefundRecord | null>(null);
  const [approveRefund, setApproveRefund] = useState<AdminRefundRecord | null>(null);
  const [rejectRefund, setRejectRefund] = useState<AdminRefundRecord | null>(null);
  const [processRefund, setProcessRefund] = useState<AdminRefundRecord | null>(null);

  // Debounce search & reset page to 1
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPagination((prev) => ({ ...prev, page: 1 }));
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchRefunds = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams();
      params.set("status", statusFilter);
      if (debouncedSearch) {
        params.set("search", debouncedSearch);
      }
      params.set("page", String(pagination.page));
      params.set("perPage", "20");

      const res = await fetch(`/api/admin/refunds?${params.toString()}`);
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || "Gagal memuat daftar pengajuan refund.");
      }

      setRefunds(Array.isArray(data.data) ? data.data : []);
      if (data.counts) {
        setCounts(data.counts);
      }
      setPagination(
        data.pagination || {
          page: 1,
          perPage: 20,
          total: data.data?.length || 0,
          totalPages: 1,
        }
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat memuat daftar refund."
      );
    } finally {
      setLoading(false);
    }
  }, [statusFilter, debouncedSearch, pagination.page]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (!cancelled) {
        await fetchRefunds();
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [fetchRefunds]);

  function handleSelectStatus(nextStatus: string) {
    setStatusFilter(nextStatus);
    setPagination((prev) => ({ ...prev, page: 1 }));
  }

  function handleActionSuccess(message: string) {
    setNotification({ type: "success", message });
    setApproveRefund(null);
    setRejectRefund(null);
    setProcessRefund(null);
    setDetailRefund(null);
    void fetchRefunds();
  }

  function handleConflictRefresh() {
    void fetchRefunds();
  }

  return (
    <div className="space-y-6">
      {/* Notification Banner */}
      {notification && (
        <div
          className={`p-4 rounded-2xl flex items-center justify-between gap-3 text-xs font-semibold shadow-xs ${
            notification.type === "success"
              ? "bg-sky-50 text-sky-900 border border-sky-200"
              : "bg-rose-50 text-rose-900 border border-rose-200"
          }`}
        >
          <div className="flex items-center gap-2">
            <span>{notification.type === "success" ? "✓" : "⚠️"}</span>
            <span>{notification.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotification(null)}
            aria-label="Tutup notifikasi"
            className="text-xs opacity-60 hover:opacity-100 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Ringkasan Statistik (Dari Agregasi Database Keseluruhan) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        <button
          type="button"
          onClick={() => handleSelectStatus("ALL")}
          className={`text-left rounded-2xl border p-4 shadow-xs transition cursor-pointer ${
            statusFilter === "ALL"
              ? "bg-sky-50/70 border-sky-300 ring-1 ring-sky-200"
              : "bg-white border-slate-200 hover:border-slate-300"
          }`}
        >
          <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Total Pengajuan
          </p>
          <p className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-1">
            {counts.all}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Semua status refund</p>
        </button>

        <button
          type="button"
          onClick={() => handleSelectStatus("REQUESTED")}
          className={`text-left rounded-2xl border p-4 shadow-xs transition cursor-pointer ${
            statusFilter === "REQUESTED"
              ? "bg-amber-50 border-amber-300 ring-1 ring-amber-200"
              : counts.requested > 0
              ? "bg-amber-50/50 border-amber-200 hover:border-amber-300"
              : "bg-white border-slate-200 hover:border-slate-300"
          }`}
        >
          <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-amber-800">
            Menunggu Persetujuan
          </p>
          <p className="text-xl sm:text-2xl font-extrabold text-amber-900 mt-1">
            {counts.requested}
          </p>
          <p className="text-[11px] text-amber-700 mt-0.5">Status REQUESTED</p>
        </button>

        <button
          type="button"
          onClick={() => handleSelectStatus("APPROVED")}
          className={`text-left rounded-2xl border p-4 shadow-xs transition cursor-pointer ${
            statusFilter === "APPROVED"
              ? "bg-sky-50 border-sky-300 ring-1 ring-sky-200"
              : "bg-white border-slate-200 hover:border-slate-300"
          }`}
        >
          <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-sky-700">
            Disetujui
          </p>
          <p className="text-xl sm:text-2xl font-extrabold text-sky-900 mt-1">
            {counts.approved}
          </p>
          <p className="text-[11px] text-sky-700 mt-0.5">Siap dicairkan (APPROVED)</p>
        </button>

        <button
          type="button"
          onClick={() => handleSelectStatus("PROCESSED")}
          className={`text-left rounded-2xl border p-4 shadow-xs transition cursor-pointer ${
            statusFilter === "PROCESSED"
              ? "bg-emerald-50 border-emerald-300 ring-1 ring-emerald-200"
              : "bg-white border-slate-200 hover:border-slate-300"
          }`}
        >
          <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-emerald-700">
            Selesai Dicairkan
          </p>
          <p className="text-xl sm:text-2xl font-extrabold text-emerald-900 mt-1">
            {counts.processed}
          </p>
          <p className="text-[11px] text-emerald-700 mt-0.5">Status PROCESSED</p>
        </button>

        <button
          type="button"
          onClick={() => handleSelectStatus("REJECTED")}
          className={`text-left rounded-2xl border p-4 shadow-xs transition cursor-pointer col-span-2 sm:col-span-1 ${
            statusFilter === "REJECTED"
              ? "bg-rose-50 border-rose-300 ring-1 ring-rose-200"
              : "bg-white border-slate-200 hover:border-slate-300"
          }`}
        >
          <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-rose-700">
            Ditolak
          </p>
          <p className="text-xl sm:text-2xl font-extrabold text-rose-900 mt-1">
            {counts.rejected}
          </p>
          <p className="text-[11px] text-rose-700 mt-0.5">Status REJECTED</p>
        </button>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs">
              🔍
            </span>
            <input
              type="text"
              placeholder="Cari nomor pesanan atau nama/email buyer..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-9 py-2.5 rounded-xl border border-slate-300 text-xs md:text-sm text-slate-900 focus:outline-sky-500 bg-white"
            />
            {search && (
              <button
                type="button"
                aria-label="Hapus pencarian"
                onClick={() => setSearch("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <select
              aria-label="Filter status refund"
              value={statusFilter}
              onChange={(e) => handleSelectStatus(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 bg-white focus:outline-sky-500"
            >
              <option value="ALL">Semua Status ({counts.all})</option>
              <option value="REQUESTED">REQUESTED ({counts.requested})</option>
              <option value="APPROVED">APPROVED ({counts.approved})</option>
              <option value="PROCESSED">PROCESSED ({counts.processed})</option>
              <option value="REJECTED">REJECTED ({counts.rejected})</option>
            </select>

            <button
              type="button"
              onClick={() => void fetchRefunds()}
              disabled={loading}
              className="px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition cursor-pointer disabled:opacity-50"
            >
              Muat Ulang
            </button>
          </div>
        </div>
      </div>

      {/* Table & Responsive Cards Container */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
        {loading ? (
          <div className="p-12 text-center space-y-3">
            <div className="w-8 h-8 mx-auto border-3 border-sky-500 border-t-transparent rounded-full animate-spin" />
            <p className="text-xs font-medium text-slate-500">
              Memuat daftar pengajuan refund...
            </p>
          </div>
        ) : error ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-bold text-rose-600">
              Gagal memuat pengajuan refund
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">{error}</p>
            <button
              type="button"
              onClick={() => void fetchRefunds()}
              className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold transition cursor-pointer"
            >
              Coba Lagi
            </button>
          </div>
        ) : refunds.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center text-xl">
              💳
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900">
                Belum ada pengajuan refund
              </p>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                {debouncedSearch || statusFilter !== "ALL"
                  ? "Tidak ditemukan pengajuan refund yang cocok dengan filter atau kata kunci pencarian saat ini."
                  : "Saat ini belum ada data pengajuan pengembalian dana di sistem."}
              </p>
            </div>
            {(debouncedSearch || statusFilter !== "ALL") && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setDebouncedSearch("");
                  handleSelectStatus("ALL");
                }}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Reset Filter
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs md:text-sm">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-bold text-[11px] uppercase tracking-wider">
                    <th className="py-3.5 px-5">Nomor Pesanan</th>
                    <th className="py-3.5 px-4">Buyer</th>
                    <th className="py-3.5 px-4">Paket Trip</th>
                    <th className="py-3.5 px-4">Tanggal Pengajuan</th>
                    <th className="py-3.5 px-4">Nominal Pengajuan</th>
                    <th className="py-3.5 px-4">Nominal Disetujui</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {refunds.map((item) => {
                    const badge = REFUND_STATUS_BADGE[item.status];
                    const buyerName =
                      item.booking.buyer?.name || item.booking.customerName;
                    const tripTitle =
                      item.booking.trip?.title || item.booking.tripTitleSnapshot;

                    return (
                      <tr
                        key={item.id}
                        className="hover:bg-slate-50/70 transition-colors"
                      >
                        <td className="py-4 px-5 align-top whitespace-nowrap">
                          <span className="font-mono font-bold text-slate-900 text-xs">
                            #{item.booking.orderNumber}
                          </span>
                        </td>

                        <td className="py-4 px-4 align-top">
                          <p className="font-bold text-slate-900 text-xs">
                            {buyerName}
                          </p>
                          <p className="text-[11px] text-slate-400 truncate max-w-[180px]">
                            {item.booking.buyer?.email || item.booking.customerEmail}
                          </p>
                        </td>

                        <td className="py-4 px-4 align-top">
                          <p className="font-semibold text-slate-800 text-xs line-clamp-2 max-w-[200px]">
                            {tripTitle}
                          </p>
                        </td>

                        <td className="py-4 px-4 align-top whitespace-nowrap text-xs text-slate-600">
                          {formatDateTimeID(item.requestedAt)}
                        </td>

                        <td className="py-4 px-4 align-top whitespace-nowrap font-bold text-slate-900 text-xs">
                          {formatRupiah(item.requestedAmount)}
                        </td>

                        <td className="py-4 px-4 align-top whitespace-nowrap font-bold text-sky-700 text-xs">
                          {item.approvedAmount !== null
                            ? formatRupiah(item.approvedAmount)
                            : "-"}
                        </td>

                        <td className="py-4 px-4 align-top whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${badge.className}`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${badge.dotClassName}`}
                            />
                            {badge.label}
                          </span>
                        </td>

                        <td className="py-4 px-5 align-top whitespace-nowrap text-right">
                          <button
                            type="button"
                            onClick={() => setDetailRefund(item)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                              item.status === "REQUESTED"
                                ? "bg-amber-500 hover:bg-amber-600 text-white font-bold shadow-xs"
                                : item.status === "APPROVED"
                                ? "bg-sky-600 hover:bg-sky-700 text-white font-bold shadow-xs"
                                : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                            }`}
                          >
                            Detail
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card Layout */}
            <div className="md:hidden divide-y divide-slate-200">
              {refunds.map((item) => {
                const badge = REFUND_STATUS_BADGE[item.status];
                const buyerName =
                  item.booking.buyer?.name || item.booking.customerName;
                const tripTitle =
                  item.booking.trip?.title || item.booking.tripTitleSnapshot;

                return (
                  <div key={item.id} className="p-4 space-y-3 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-mono font-bold text-slate-900">
                          #{item.booking.orderNumber}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {formatDateTimeID(item.requestedAt)}
                        </p>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${badge.className}`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${badge.dotClassName}`}
                        />
                        {badge.label}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <p className="font-bold text-slate-900">{buyerName}</p>
                      <p className="text-slate-600 line-clamp-1">{tripTitle}</p>
                    </div>

                    <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                      <div>
                        <span className="text-[10px] text-slate-400 block">
                          Diajukan
                        </span>
                        <span className="font-bold text-slate-900">
                          {formatRupiah(item.requestedAmount)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block">
                          Disetujui
                        </span>
                        <span className="font-bold text-sky-700">
                          {item.approvedAmount !== null
                            ? formatRupiah(item.approvedAmount)
                            : "-"}
                        </span>
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => setDetailRefund(item)}
                        className="w-full py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs transition cursor-pointer"
                      >
                        Detail Refund
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {/* Pagination Footer */}
        {!loading && !error && pagination.totalPages > 1 && (
          <div className="p-4 border-t border-slate-200 bg-slate-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600">
            <p>
              Halaman <span className="font-bold">{pagination.page}</span> dari{" "}
              <span className="font-bold">{pagination.totalPages}</span> (Total{" "}
              {pagination.total} pengajuan)
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={pagination.page <= 1}
                onClick={() =>
                  setPagination((prev) => ({
                    ...prev,
                    page: Math.max(1, prev.page - 1),
                  }))
                }
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                Sebelumnya
              </button>
              <button
                type="button"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() =>
                  setPagination((prev) => ({
                    ...prev,
                    page: Math.min(prev.totalPages, prev.page + 1),
                  }))
                }
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                Berikutnya
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modals */}
      <RefundDetailModal
        refund={detailRefund}
        onClose={() => setDetailRefund(null)}
        onOpenApprove={(r) => {
          setDetailRefund(null);
          setApproveRefund(r);
        }}
        onOpenReject={(r) => {
          setDetailRefund(null);
          setRejectRefund(r);
        }}
        onOpenProcess={(r) => {
          setDetailRefund(null);
          setProcessRefund(r);
        }}
      />

      {approveRefund && (
        <RefundApproveModal
          key={`approve-${approveRefund.id}`}
          refund={approveRefund}
          onClose={() => setApproveRefund(null)}
          onSuccess={handleActionSuccess}
          onConflictRefresh={handleConflictRefresh}
        />
      )}

      {rejectRefund && (
        <RefundRejectModal
          key={`reject-${rejectRefund.id}`}
          refund={rejectRefund}
          onClose={() => setRejectRefund(null)}
          onSuccess={handleActionSuccess}
          onConflictRefresh={handleConflictRefresh}
        />
      )}

      {processRefund && (
        <RefundProcessModal
          key={`process-${processRefund.id}`}
          refund={processRefund}
          onClose={() => setProcessRefund(null)}
          onSuccess={handleActionSuccess}
          onConflictRefresh={handleConflictRefresh}
        />
      )}
    </div>
  );
}
