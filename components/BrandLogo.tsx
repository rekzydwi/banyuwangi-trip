import Link from "next/link";

interface BrandLogoProps {
  /**
   * "light": For dark/hero backdrops (white text, soft sky accents)
   * "dark": For clean white/light surfaces (slate-900 text, primary sky-600 accents)
   * "auto": Automatically switches if combined with CSS classes
   */
  variant?: "light" | "dark" | "auto";
  /** Optional size scale: "sm" | "md" | "lg" */
  size?: "sm" | "md" | "lg";
  /** If false, only the emblem icon is rendered without the text label */
  showText?: boolean;
  /** Whether the logo links to "/" (default true) */
  asLink?: boolean;
  /** Destination URL if asLink is true (default "/") */
  href?: string;
  className?: string;
}

export function BrandLogo({
  variant = "light",
  size = "md",
  showText = true,
  asLink = true,
  href = "/",
  className = "",
}: BrandLogoProps) {
  const isLight = variant === "light";

  // Emblem container sizing
  const iconSizeClass =
    size === "sm"
      ? "w-8 h-8 rounded-lg"
      : size === "lg"
      ? "w-11 h-11 rounded-2xl"
      : "w-9 h-9 sm:w-10 sm:h-10 rounded-xl";

  const titleSizeClass =
    size === "sm"
      ? "text-sm sm:text-base"
      : size === "lg"
      ? "text-lg sm:text-xl"
      : "text-base sm:text-lg";

  const emblem = (
    <div
      className={`relative ${iconSizeClass} flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-105 ${
        isLight
          ? "bg-[#274454] border border-[#274454] text-white shadow-xs"
          : "bg-[#F3F8FA] border border-[#E2EAF0] text-[#1B3A4B] shadow-2xs"
      }`}
      aria-hidden="true"
    >
      {/* Bespoke Banyuwangi Sunrise & Mountain Crest Icon */}
      <svg
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-5 h-5 sm:w-6 sm:h-6"
      >
        {/* Rising Sun Arc (Sunrise of Java) */}
        <circle
          cx="16"
          cy="12"
          r="4.5"
          className="fill-[#3B9ECF]"
        />

        {/* Back Mountain Silhouette (Gunung Raung / Merapi) */}
        <path
          d="M10 22L16 11L22 22H10Z"
          className={isLight ? "fill-white/40" : "fill-[#274454]/40"}
        />

        {/* Front Iconic Mountain Silhouette (Kawah Ijen Crest) */}
        <path
          d="M4 23L12 9L20 23H4Z"
          className={isLight ? "fill-white" : "fill-[#1B3A4B]"}
        />

        {/* Coastal Ocean Wave Accent */}
        <path
          d="M3 24.5C7 23.5 11 25.5 15 24.5C19 23.5 23 25.5 29 24.5"
          stroke="#3B9ECF"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );

  const textLabel = showText && (
    <div className="flex flex-col leading-tight select-none">
      <span
        className={`font-extrabold tracking-tight ${titleSizeClass} ${
          isLight ? "text-white drop-shadow-2xs" : "text-[#1B3A4B]"
        }`}
      >
        Trip{" "}
        <span className="text-[#3B9ECF]">
          Banyuwangi
        </span>
      </span>
      <span
        className={`text-[9px] sm:text-[10px] font-semibold uppercase tracking-[0.16em] ${
          isLight ? "text-[#E2EAF0]/80" : "text-[#8299A5]"
        }`}
      >
        Sunrise of Java
      </span>
    </div>
  );

  const content = (
    <div className={`flex items-center gap-2.5 sm:gap-3 group shrink-0 ${className}`}>
      {emblem}
      {textLabel}
    </div>
  );

  if (!asLink) {
    return content;
  }

  return (
    <Link href={href} className="inline-flex items-center">
      {content}
    </Link>
  );
}

