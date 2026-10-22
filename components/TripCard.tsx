"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";

export interface TripCardData {
  id: string;
  slug: string;
  title: string;
  tagline: string | null;
  category: string;
  durationLabel: string;
  meetingPointName: string;
  coverImage: string;
  rating: number;
  reviewCount: number;
  highlights: string[];
  lowestPrice: number;
  pricingType: "PER_PERSON" | "PER_GROUP";
  nextDepartureDate?: string | null;
  availableSeats?: number;
}

export interface TripCardProps {
  trip: TripCardData;
}

const FALLBACK_IMAGE =
  "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800&q=80&auto=format&fit=crop";

export function TripCard({ trip }: TripCardProps) {
  const initialImage = trip.coverImage?.trim() ? trip.coverImage : FALLBACK_IMAGE;
  const [imgSrc, setImgSrc] = useState(initialImage);

  const formattedPrice = new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(trip.lowestPrice);

  const starCount = Math.round(trip.rating || 0);

  return (
    <Link
      href={`/trips/${encodeURIComponent(trip.slug)}`}
      className="card-hover group flex flex-col bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm hover:shadow-lg transition-all duration-300 hover:-translate-y-0.5"
    >
      {/* Aspect Ratio 4:3 Image Container with Overlays */}
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100">
        <Image
          src={imgSrc}
          alt={trip.title}
          fill
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
          loading="lazy"
          onError={() => setImgSrc(FALLBACK_IMAGE)}
          className="object-cover transition-transform duration-500 group-hover:scale-105"
        />

        {/* Gradient Scrim */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent pointer-events-none" />

        {/* Top Badges */}
        <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between pointer-events-none">
          {/* Category Badge */}
          <span className="text-[10px] sm:text-xs font-bold px-2.5 py-1 rounded-lg bg-white/95 text-slate-800 shadow-xs backdrop-blur-md flex items-center gap-1">
            {trip.category}
          </span>

          {/* Duration Badge */}
          <span className="text-[10px] sm:text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-900/75 text-white shadow-xs backdrop-blur-md flex items-center gap-1">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="w-3 h-3 text-sky-300 shrink-0"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
            </svg>
            {trip.durationLabel}
          </span>
        </div>

        {/* Bottom Badges */}
        <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-end justify-between pointer-events-none">
          {/* Available Seats Badge (only if defined and accurate) */}
          {typeof trip.availableSeats === "number" ? (
            trip.availableSeats > 0 ? (
              <span className="text-[10px] sm:text-xs font-semibold px-2 py-0.5 rounded-md bg-amber-500/90 text-white shadow-xs backdrop-blur-xs flex items-center gap-1">
                Sisa {trip.availableSeats} kursi
              </span>
            ) : (
              <span className="text-[10px] sm:text-xs font-semibold px-2 py-0.5 rounded-md bg-rose-600/90 text-white shadow-xs backdrop-blur-xs flex items-center gap-1">
                Penuh
              </span>
            )
          ) : (
            <div />
          )}

          {/* Price Badge */}
          <span className="text-[11px] sm:text-xs font-bold px-2.5 py-1 rounded-lg bg-primary-600 text-white shadow-sm flex items-baseline">
            {formattedPrice}
            <span className="opacity-80 ml-0.5 font-normal text-[10px]">
              /{trip.pricingType === "PER_GROUP" ? "grup" : "org"}
            </span>
          </span>
        </div>
      </div>

      {/* Card Body */}
      <div className="p-3.5 sm:p-4 flex-1 flex flex-col justify-between">
        <div>
          {/* Title */}
          <h3 className="text-sm sm:text-base font-bold text-slate-900 line-clamp-2 group-hover:text-primary-600 transition-colors leading-snug mb-1">
            {trip.title}
          </h3>

          {/* Meeting Point / Location */}
          <div className="flex items-center text-xs text-slate-500 font-medium mb-2.5">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="w-3.5 h-3.5 mr-1 text-primary-500 shrink-0"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1 1 15 0Z"
              />
            </svg>
            <span className="truncate">{trip.meetingPointName}</span>
          </div>

          {/* Highlights or Tagline */}
          {trip.highlights && trip.highlights.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 mb-3">
              {trip.highlights.slice(0, 2).map((item, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center text-[10px] sm:text-[11px] font-medium text-slate-600 bg-slate-50 border border-slate-200/80 rounded-md px-2 py-0.5"
                >
                  <span className="text-primary-500 mr-1 font-bold">✓</span>
                  <span className="truncate max-w-[130px] sm:max-w-[160px]">{item}</span>
                </span>
              ))}
            </div>
          ) : trip.tagline ? (
            <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed mb-3">
              {trip.tagline}
            </p>
          ) : null}
        </div>

        {/* Footer: Rating Stars + Detail CTA */}
        <div className="flex items-center justify-between pt-2.5 border-t border-slate-100 mt-auto">
          {/* Rating: Only display stars and score if reviews exist in database */}
          {trip.reviewCount > 0 ? (
            <div className="flex items-center gap-1">
              <div className="flex">
                {[0, 1, 2, 3, 4].map((i) => (
                  <svg
                    key={i}
                    xmlns="http://www.w3.org/2000/svg"
                    className={`w-3 h-3 sm:w-3.5 sm:h-3.5 ${
                      i < starCount ? "text-amber-400 fill-amber-400" : "text-slate-200 fill-slate-200"
                    }`}
                    viewBox="0 0 20 20"
                  >
                    <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                  </svg>
                ))}
              </div>
              <span className="font-bold text-slate-900 ml-0.5 text-xs">
                {trip.rating.toFixed(1)}
              </span>
              <span className="text-slate-400 font-normal text-[11px] hidden sm:inline">
                ({trip.reviewCount})
              </span>
            </div>
          ) : (
            <span className="text-[11px] font-medium text-slate-500 bg-slate-50 px-2 py-0.5 rounded-md border border-slate-200/60">
              Paket Terbaru
            </span>
          )}

          {/* CTA Action Pill */}
          <span className="inline-flex items-center gap-1 text-xs font-bold text-primary-600 bg-primary-50 px-2.5 py-1.5 rounded-lg group-hover:bg-primary-600 group-hover:text-white transition-colors">
            <span>Detail Trip</span>
            <span className="transform transition-transform group-hover:translate-x-0.5">→</span>
          </span>
        </div>
      </div>
    </Link>
  );
}

export function TripCardSkeleton() {
  return (
    <div className="card-hover bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
      <div className="aspect-[4/3] bg-slate-100 animate-pulse" />
      <div className="p-3.5 sm:p-4 space-y-3">
        <div className="h-4 w-3/4 bg-slate-100 rounded animate-pulse" />
        <div className="h-3 w-1/2 bg-slate-100 rounded animate-pulse" />
        <div className="h-3 w-2/3 bg-slate-100 rounded animate-pulse" />
        <div className="pt-2.5 border-t border-slate-100 flex justify-between items-center">
          <div className="h-3 w-16 bg-slate-100 rounded animate-pulse" />
          <div className="h-7 w-20 bg-slate-100 rounded-lg animate-pulse" />
        </div>
      </div>
    </div>
  );
}
