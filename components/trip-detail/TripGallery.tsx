"use client";

import { useState } from "react";
import Image from "next/image";
import type { TripDetailImageItem } from "@/lib/trip-service";

interface TripGalleryProps {
  coverImage: string;
  title: string;
  category: string;
  durationLabel: string;
  rating: number;
  reviewCount: number;
  images: TripDetailImageItem[];
}

const FALLBACK_IMAGE =
  "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=1200&q=80&auto=format&fit=crop";

export function TripGallery({
  coverImage,
  title,
  category,
  durationLabel,
  rating,
  reviewCount,
  images,
}: TripGalleryProps) {
  // Combine cover image and additional images into a unified gallery list (deduplicating URLs)
  const allImages: Array<{ url: string; alt: string; caption?: string | null }> = [];

  const mainUrl = coverImage?.trim() ? coverImage : FALLBACK_IMAGE;
  allImages.push({ url: mainUrl, alt: `${title} - Foto Utama` });

  if (Array.isArray(images)) {
    for (const img of images) {
      if (img.imageUrl && img.imageUrl !== mainUrl) {
        allImages.push({
          url: img.imageUrl,
          alt: img.altText || `${title} - Galeri foto`,
          caption: img.caption,
        });
      }
    }
  }

  const [activeIndex, setActiveIndex] = useState(0);
  const [imageErrors, setImageErrors] = useState<Record<number, boolean>>({});

  const currentImage = allImages[activeIndex] || allImages[0];
  const currentSrc = imageErrors[activeIndex] ? FALLBACK_IMAGE : currentImage.url;

  const starCount = Math.round(rating || 0);

  return (
    <div className="space-y-3.5">
      {/* Main Large Image Container */}
      <div className="relative aspect-[16/10] sm:aspect-[16/9] w-full rounded-2xl overflow-hidden bg-slate-900 border border-slate-200 shadow-sm">
        <Image
          src={currentSrc}
          alt={currentImage.alt}
          fill
          priority
          sizes="(max-width: 768px) 100vw, (max-width: 1200px) 70vw, 800px"
          onError={() => setImageErrors((prev) => ({ ...prev, [activeIndex]: true }))}
          className="object-cover transition-all duration-500 ease-out"
        />

        {/* Ambient Gradient Scrim */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent pointer-events-none" />

        {/* Top Badges (Category & Duration) */}
        <div className="absolute top-3 sm:top-4 left-3 sm:left-4 right-3 sm:right-4 flex items-center justify-between pointer-events-none">
          <span className="text-xs sm:text-sm font-bold px-3 py-1.5 rounded-xl bg-white/95 text-slate-800 shadow-sm backdrop-blur-md flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-primary-500" />
            {category}
          </span>

          <span className="text-xs sm:text-sm font-semibold px-3 py-1.5 rounded-xl bg-slate-950/80 text-white shadow-sm backdrop-blur-md flex items-center gap-1.5 border border-white/10">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="w-3.5 h-3.5 text-sky-300 shrink-0"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
            </svg>
            {durationLabel}
          </span>
        </div>

        {/* Bottom Badges (Rating & Image Counter) */}
        <div className="absolute bottom-3 sm:bottom-4 left-3 sm:left-4 right-3 sm:right-4 flex items-end justify-between pointer-events-none">
          {/* Rating Badge: Only display rating if reviewCount > 0 from database */}
          {reviewCount > 0 ? (
            <div className="flex items-center gap-1.5 bg-slate-950/80 backdrop-blur-md px-3 py-1.5 rounded-xl border border-white/10 text-white shadow-sm">
              <div className="flex">
                {[0, 1, 2, 3, 4].map((i) => (
                  <svg
                    key={i}
                    xmlns="http://www.w3.org/2000/svg"
                    className={`w-3.5 h-3.5 ${
                      i < starCount ? "text-amber-400 fill-amber-400" : "text-slate-500 fill-slate-500"
                    }`}
                    viewBox="0 0 20 20"
                  >
                    <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                  </svg>
                ))}
              </div>
              <span className="font-bold text-xs sm:text-sm text-white">
                {rating.toFixed(1)}
              </span>
              <span className="text-slate-300 text-xs">
                ({reviewCount} ulasan)
              </span>
            </div>
          ) : (
            <span className="text-xs font-medium text-white/90 bg-slate-950/80 backdrop-blur-md px-3 py-1.5 rounded-xl border border-white/10">
              Paket Terbaru
            </span>
          )}

          {/* Photo Index Indicator */}
          {allImages.length > 1 && (
            <div className="bg-black/70 backdrop-blur-md text-white text-xs font-semibold px-2.5 py-1 rounded-lg border border-white/15">
              {activeIndex + 1} / {allImages.length} Foto
            </div>
          )}
        </div>
      </div>

      {/* Image Caption if available */}
      {currentImage.caption && (
        <p className="text-xs text-slate-500 italic px-1">
          {currentImage.caption}
        </p>
      )}

      {/* Thumbnails Row */}
      {allImages.length > 1 && (
        <div className="flex items-center gap-2.5 overflow-x-auto pb-1.5 scrollbar-thin scrollbar-thumb-slate-200">
          {allImages.map((img, idx) => {
            const isSelected = idx === activeIndex;
            const thumbSrc = imageErrors[idx] ? FALLBACK_IMAGE : img.url;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => setActiveIndex(idx)}
                aria-label={`Lihat foto ${idx + 1}`}
                className={`relative w-20 h-14 sm:w-24 sm:h-16 shrink-0 rounded-xl overflow-hidden border-2 transition-all cursor-pointer ${
                  isSelected
                    ? "border-primary-600 ring-2 ring-primary-500/30 scale-102"
                    : "border-slate-200 opacity-70 hover:opacity-100 hover:border-slate-300"
                }`}
              >
                <Image
                  src={thumbSrc}
                  alt={img.alt}
                  fill
                  sizes="100px"
                  onError={() => setImageErrors((prev) => ({ ...prev, [idx]: true }))}
                  className="object-cover"
                />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
