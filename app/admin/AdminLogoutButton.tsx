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
        className={`flex w-full items-center gap-2.5 px-3 py-2.5 text-xs sm:text-sm font-semibold text-rose-400 transition-colors hover:bg-rose-500/15 hover:text-rose-300 rounded-xl disabled:opacity-50 cursor-pointer ${className}`}
        aria-label="Keluar dari akun admin"
      >
        {loggingOut ? (
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-rose-400 border-t-transparent" />
        ) : (
          <svg
            className="h-4 w-4 shrink-0 text-rose-400"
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
        <span>{loggingOut ? "Mengakhiri sesi..." : "Keluar Akun"}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleLogout}
      disabled={loggingOut}
      className={`inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-white px-3.5 py-2 text-xs font-semibold text-rose-600 shadow-2xs transition hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50 cursor-pointer ${className}`}
      aria-label="Keluar dari akun admin"
    >
      {loggingOut ? (
        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-rose-400 border-t-transparent" />
      ) : (
        <svg
          className="h-3.5 w-3.5 text-rose-600"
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
