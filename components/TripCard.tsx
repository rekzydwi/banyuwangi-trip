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

export function TripCard({ trip }: { trip: TripCardData }) {
  const formattedPrice = new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(trip.lowestPrice);

  return (
    <div className="group bg-white rounded-2xl overflow-hidden border border-gray-100 shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col hover:-translate-y-1">
      {/* Image Header with Badges */}
      <div className="relative h-56 sm:h-64 w-full overflow-hidden bg-gray-100">
        <Image
          src={trip.coverImage}
          alt={trip.title}
          fill
          sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
          className="object-cover group-hover:scale-105 transition-transform duration-500"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />

        {/* Top Badges */}
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between">
          <span className="px-3 py-1 text-xs font-bold uppercase tracking-wider rounded-full bg-emerald-600/90 text-white backdrop-blur-md shadow-sm">
            {trip.category}
          </span>
          <span className="px-3 py-1 text-xs font-semibold rounded-full bg-black/60 text-white backdrop-blur-md flex items-center gap-1">
            <svg className="w-3.5 h-3.5 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            {trip.durationLabel}
          </span>
        </div>

        {/* Rating overlay bottom left */}
        <div className="absolute bottom-3 left-3 flex items-center gap-1.5 text-white bg-black/50 px-2.5 py-1 rounded-lg backdrop-blur-sm">
          <svg className="w-4 h-4 text-amber-400 fill-amber-400" viewBox="0 0 20 20">
            <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
          </svg>
          <span className="font-bold text-xs">{trip.rating.toFixed(1)}</span>
          <span className="text-gray-300 text-[11px]">({trip.reviewCount})</span>
        </div>
      </div>

      {/* Content Body */}
      <div className="p-5 flex-1 flex flex-col justify-between">
        <div>
          <h3 className="text-lg font-bold text-gray-900 group-hover:text-emerald-700 transition-colors line-clamp-2 leading-snug">
            {trip.title}
          </h3>
          {trip.tagline && (
            <p className="mt-1.5 text-xs text-gray-500 line-clamp-2 leading-relaxed">
              {trip.tagline}
            </p>
          )}

          {/* Meeting Point */}
          <div className="mt-3 flex items-center gap-1.5 text-xs text-gray-600">
            <svg className="w-3.5 h-3.5 text-emerald-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
            <span className="truncate">{trip.meetingPointName}</span>
          </div>

          {/* Highlights tags */}
          {trip.highlights.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {trip.highlights.slice(0, 2).map((item, idx) => (
                <span
                  key={idx}
                  className="px-2 py-0.5 text-[11px] font-medium rounded-md bg-emerald-50 text-emerald-700 border border-emerald-100/60"
                >
                  ✓ {item}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Pricing & Booking Button Footer */}
        <div className="mt-5 pt-4 border-t border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[11px] text-gray-500 font-medium block">Mulai dari</span>
            <div className="flex items-baseline gap-1">
              <span className="text-lg font-extrabold text-emerald-700">
                {formattedPrice}
              </span>
              <span className="text-[11px] text-gray-500">
                /{trip.pricingType === "PER_GROUP" ? "grup" : "org"}
              </span>
            </div>
          </div>

          <Link
            href={`/trips/${trip.slug}`}
            className="px-4 py-2 text-xs font-bold rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm hover:shadow-md transition-all hover:scale-102"
          >
            Pesan Sekarang
          </Link>
        </div>
      </div>
    </div>
  );
}
