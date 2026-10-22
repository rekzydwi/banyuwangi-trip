"use client";

import { useState } from "react";
import { useAuth } from "@/context/auth-context";

interface AdminLogoutButtonProps {
  className?: string;
  variant?: "button" | "menu-item";
}

export function AdminLogoutButton({
  className = "",
  variant = "button",
}: AdminLogoutButtonProps) {
  const { logout } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    await logout("/login");
    setLoggingOut(false);
  }

  if (variant === "menu-item") {
    return (
      <button
        type="button"
        onClick={handleLogout}
        disabled={loggingOut}
        className={`flex w-full items-center gap-2.5 px-3 py-2 text-sm font-medium text-red-600 transition-colors hover:bg-red-50 rounded-lg disabled:opacity-50 cursor-pointer ${className}`}
        aria-label="Keluar dari akun admin"
      >
        {loggingOut ? (
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-red-400 border-t-transparent" />
        ) : (
          <svg
            className="h-4 w-4 shrink-0"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15M12 9l-3 3m0 0 3 3m-3-3h12.75"
            />
          </svg>
        )}
        <span>{loggingOut ? "Mengeluarkan..." : "Keluar"}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleLogout}
      disabled={loggingOut}
      className={`inline-flex items-center gap-2 rounded-xl border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-600 shadow-xs transition hover:bg-red-50 hover:text-red-700 disabled:opacity-50 cursor-pointer ${className}`}
      aria-label="Keluar dari akun admin"
    >
      {loggingOut ? (
        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-red-400 border-t-transparent" />
      ) : (
        <svg
          className="h-3.5 w-3.5"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15M12 9l-3 3m0 0 3 3m-3-3h12.75"
          />
        </svg>
      )}
      <span>{loggingOut ? "Keluar..." : "Keluar"}</span>
    </button>
  );
}
