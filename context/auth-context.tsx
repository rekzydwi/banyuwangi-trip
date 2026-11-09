"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  Suspense,
} from "react";
import type { SessionUser } from "@/lib/auth";

// ─── Types ────────────────────────────────────────────────────────────────────

interface AuthContextValue {
  /** User yang sedang login, null jika belum login */
  user: SessionUser | null;
  /** true saat sedang memuat status sesi pertama kali atau melakukan login/logout */
  loading: boolean;
  /** Login dengan email & password. Mengembalikan { redirectTo } */
  login: (email: string, password: string) => Promise<{ redirectTo: string }>;
  /** Logout: hapus cookie via server, reset state */
  logout: (redirectUrl?: string) => Promise<void>;
  /** Refresh data user dari server (berguna setelah update profil) */
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

// ─── Cache key untuk profil (non-sensitif) di sessionStorage ─────────────────
// Hanya menyimpan data non-sensitif untuk menghindari layout flash.
// Cookie httpOnly adalah sumber otentikasi sesungguhnya — bukan cache ini.
const SESSION_CACHE_KEY = "bwt_user_cache";

interface CachedProfile {
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "BUYER";
  profileImage?: string | null;
}

function readCache(): CachedProfile | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(SESSION_CACHE_KEY);
    return raw ? (JSON.parse(raw) as CachedProfile) : null;
  } catch {
    return null;
  }
}

function writeCache(user: SessionUser | null): void {
  if (typeof window === "undefined") return;
  try {
    if (user) {
      const safe: CachedProfile = {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        profileImage: user.profileImage ?? null,
      };
      sessionStorage.setItem(SESSION_CACHE_KEY, JSON.stringify(safe));
    } else {
      sessionStorage.removeItem(SESSION_CACHE_KEY);
    }
  } catch {
    // sessionStorage tidak tersedia (mode private di beberapa browser)
  }
}

// ─── Provider Internal ────────────────────────────────────────────────────────

function AuthProviderInner({ children }: { children: React.ReactNode }) {
  // Inisialisasi dari cache untuk menghindari flash "belum login" sebelum fetch selesai
  const [user, setUser] = useState<SessionUser | null>(() => {
    const cached = readCache();
    if (!cached) return null;
    return {
      id: cached.id,
      name: cached.name,
      email: cached.email,
      role: cached.role,
      isSuspended: false, // akan diperbarui saat refreshUser
      profileImage: cached.profileImage ?? null,
    };
  });
  const [loading, setLoading] = useState(true);

  /**
   * Ambil status sesi dari server.
   * Cookie httpOnly adalah sumber kebenaran — bukan cache.
   */
  const refreshUser = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });

      if (res.ok) {
        const data = (await res.json()) as {
          user: SessionUser;
        };
        setUser(data.user);
        writeCache(data.user);
      } else if (res.status === 401) {
        setUser(null);
        writeCache(null);
      }
      // Pada error jaringan sementara, jangan hapus user yang sudah di-cache
    } catch {
      // Jaringan error — pertahankan state yang ada
    } finally {
      setLoading(false);
    }
  }, []);

  // Refresh saat pertama kali mount
  useEffect(() => {
    let ignore = false;
    const loadUser = async () => {
      await refreshUser();
    };
    if (!ignore) {
      void loadUser();
    }
    return () => {
      ignore = true;
    };
  }, [refreshUser]);

  // ─── login ──────────────────────────────────────────────────────────────────
  const login = useCallback(async (email: string, password: string) => {
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email, password }),
      });

      const data = (await res.json()) as {
        message?: string;
        user?: SessionUser;
        redirectTo?: string;
      };

      if (!res.ok) {
        throw new Error(data.message ?? "Login gagal. Silakan coba lagi.");
      }

      if (data.user) {
        setUser(data.user);
        writeCache(data.user);
      }

      return { redirectTo: data.redirectTo ?? "/" };
    } finally {
      setLoading(false);
    }
  }, []);

  // ─── logout ─────────────────────────────────────────────────────────────────
  const logout = useCallback(
    async (redirectUrl = "/login") => {
      setLoading(true);
      try {
        await fetch("/api/auth/logout", {
          method: "POST",
          credentials: "include",
        });
      } catch {
        // Abaikan error jaringan — tetap lanjutkan logout di client
      } finally {
        setUser(null);
        writeCache(null);
        setLoading(false);
        if (redirectUrl && typeof window !== "undefined") {
          window.location.href = redirectUrl;
        }
      }
    },
    [],
  );

  const value: AuthContextValue = { user, loading, login, logout, refreshUser };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// ─── Exports ──────────────────────────────────────────────────────────────────

export function AuthProvider({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          <div className="w-8 h-8 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <AuthProviderInner>{children}</AuthProviderInner>
    </Suspense>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth harus digunakan di dalam AuthProvider");
  }
  return ctx;
}
