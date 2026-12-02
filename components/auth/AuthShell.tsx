import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { BrandLogo } from "@/components/BrandLogo";

const AUTH_SCENIC_IMAGE =
  "https://images.unsplash.com/photo-1544644181-1484b3fdfc62?auto=format&fit=crop&w=1600&q=85";

interface AuthShellProps {
  children: ReactNode;
  sideHeadline?: string;
  sideDescription?: string;
}

/**
 * Shared editorial travel shell for /login and /register.
 * Purely presentational — contains no authentication state or logic.
 */
export function AuthShell({
  children,
  sideHeadline = "Jelajahi Keindahan Banyuwangi dengan Lebih Tenang.",
  sideDescription = "Kelola pemesanan paket wisata, jadwalkan open trip, dan pantau status perjalananmu langsung dari satu akun.",
}: AuthShellProps) {
  return (
    <div className="min-h-[100dvh] -mb-[calc(4.5rem+env(safe-area-inset-bottom,0px))] md:mb-0 bg-white sm:bg-[#F3F8FA] lg:bg-white text-[#1B3A4B] lg:grid lg:grid-cols-[46fr_54fr]">
      {/* ─── Left Column (Desktop >= lg): Authentic Banyuwangi Scenic Panel ─── */}
      <aside className="relative hidden lg:flex lg:flex-col lg:justify-between overflow-hidden bg-[#1B3A4B] p-10 xl:p-12 text-white">
        <Image
          src={AUTH_SCENIC_IMAGE}
          alt="Lanskap pegunungan dan kawah Banyuwangi"
          fill
          priority
          sizes="46vw"
          className="object-cover object-center"
        />
        {/* Soft natural dark-teal overlay for legibility without purple/neon gradients */}
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#102430]/92 via-[#1B3A4B]/55 to-[#1B3A4B]/40 pointer-events-none"
          aria-hidden="true"
        />

        <div className="relative z-10">
          <BrandLogo variant="light" size="md" />
        </div>

        <div className="relative z-10 max-w-md space-y-4">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#B9D7E8]">
            Banyuwangi · Jawa Timur
          </p>
          <h2 className="text-3xl font-bold leading-snug tracking-tight text-white">
            {sideHeadline}
          </h2>
          <p className="text-sm leading-relaxed text-[#E2EAF0]/90">
            {sideDescription}
          </p>
          <p className="pt-4 border-t border-white/15 text-xs text-[#E2EAF0]/80">
            PT Tripture Experience Indonesia · Pemandu Lokal Berlisensi
          </p>
        </div>
      </aside>

      {/* ─── Right Column (All Screens): Mobile Header + Centered Form Canvas ─── */}
      <div className="flex min-h-[100dvh] lg:min-h-full flex-col">
        {/* Mobile & Tablet Compact Header (< lg) */}
        <header className="flex items-center justify-between border-b border-[#E2EAF0] bg-[#FFFFFF] px-4 py-3 sm:px-6 lg:hidden">
          <BrandLogo variant="dark" size="sm" />
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-[#274454] transition hover:bg-[#F3F8FA] hover:text-[#1B3A4B]"
          >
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
                d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18"
              />
            </svg>
            <span>Beranda</span>
          </Link>
        </header>

        {/* Main Form Container */}
        <main className="flex flex-1 items-center justify-center px-4 py-6 sm:px-8 sm:py-10 lg:px-12 lg:py-12">
          <section className="w-full max-w-[400px] sm:rounded-2xl sm:border sm:border-[#E2EAF0] sm:bg-white sm:p-8 lg:max-w-[400px] lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0">
            {/* Desktop Top Brand + Home Navigation */}
            <div className="mb-7 hidden items-center justify-between lg:flex">
              <BrandLogo variant="dark" size="md" />
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8299A5] transition hover:text-[#1B3A4B]"
              >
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
                    d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18"
                  />
                </svg>
                <span>Beranda</span>
              </Link>
            </div>

            {children}
          </section>
        </main>
      </div>
    </div>
  );
}

export function GoogleIcon({ className = "h-5 w-5 shrink-0" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
      />
    </svg>
  );
}

interface PasswordToggleButtonProps {
  visible: boolean;
  onToggle: () => void;
  labelVisible?: string;
  labelHidden?: string;
}

/**
 * Accessible password visibility toggle with eye icon and >= 44px touch target.
 */
export function PasswordToggleButton({
  visible,
  onToggle,
  labelVisible = "Sembunyikan password",
  labelHidden = "Lihat password",
}: PasswordToggleButtonProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={visible ? labelVisible : labelHidden}
      aria-pressed={visible}
      className="absolute inset-y-0 right-1 flex min-w-[44px] items-center justify-center rounded-lg text-[#8299A5] transition hover:text-[#1B3A4B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3B9ECF]"
    >
      {visible ? (
        <svg
          className="h-5 w-5"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1.75}
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M3.98 8.223A10.477 10.477 0 0 0 1.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.451 10.451 0 0 1 12 4.5c4.756 0 8.773 3.162 10.065 7.498a10.522 10.522 0 0 1-4.293 5.774M6.228 6.228 3 3m3.228 3.228 3.65 3.65m7.894 7.894L21 21m-3.228-3.228-3.65-3.65m0 0a3 3 0 1 0-4.243-4.243m4.242 4.242L9.88 9.88"
          />
        </svg>
      ) : (
        <svg
          className="h-5 w-5"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1.75}
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z"
          />
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"
          />
        </svg>
      )}
    </button>
  );
}
