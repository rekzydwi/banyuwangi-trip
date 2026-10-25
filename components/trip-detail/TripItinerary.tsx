import type { TripDetailItineraryItem } from "@/lib/trip-service";

interface TripItineraryProps {
  itineraries: TripDetailItineraryItem[];
  durationLabel: string;
}

export function TripItinerary({ itineraries, durationLabel }: TripItineraryProps) {
  if (!itineraries || itineraries.length === 0) {
    return (
      <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-6 text-center text-slate-500">
        <svg
          className="w-8 h-8 text-slate-400 mx-auto mb-2"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.5}
            d="M9 6.75V15m6-6v8.25m.503 3.498 4.875-2.437c.381-.19.622-.58.622-1.006V4.82c0-.836-.88-1.38-1.628-1.006l-3.869 1.934c-.317.159-.69.159-1.006 0L9.503 3.284a2.25 2.25 0 0 0-2.006 0L2.622 5.72A1.125 1.125 0 0 0 2 6.726v11.93c0 .836.88 1.38 1.628 1.006l3.869-1.934c.317-.159.69-.159 1.006 0l4.994 2.497c.317.158.69.158 1.006 0Z"
          />
        </svg>
        <p className="text-sm font-semibold text-slate-700">
          Rencana Perjalanan Sedang Disiapkan
        </p>
        <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
          Rute perjalanan spesifik ({durationLabel}) akan dikoordinasikan secara langsung bersama pemandu tur profesional kami sebelum jadwal keberangkatan.
        </p>
      </div>
    );
  }

  // Group items by dayNumber
  const groupedByDay = itineraries.reduce<Record<number, TripDetailItineraryItem[]>>(
    (acc, item) => {
      const day = item.dayNumber || 1;
      if (!acc[day]) acc[day] = [];
      acc[day].push(item);
      return acc;
    },
    {}
  );

  const dayNumbers = Object.keys(groupedByDay)
    .map(Number)
    .sort((a, b) => a - b);

  return (
    <div className="space-y-6">
      {dayNumbers.map((day) => {
        const items = groupedByDay[day];
        return (
          <div
            key={day}
            className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-2xs"
          >
            {/* Day Header Badge */}
            <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100 mb-5">
              <span className="w-8 h-8 rounded-xl bg-primary-600 text-white font-bold text-xs sm:text-sm flex items-center justify-center shadow-xs">
                {day}
              </span>
              <div>
                <h4 className="font-bold text-slate-900 text-sm sm:text-base">
                  Hari Ke-{day}
                </h4>
                <p className="text-xs text-slate-500 font-medium">
                  {items.length} agenda kegiatan
                </p>
              </div>
            </div>

            {/* Timeline Items */}
            <div className="relative pl-6 sm:pl-8 space-y-6 before:absolute before:left-2.5 sm:before:left-3 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
              {items.map((it, idx) => (
                <div key={it.id || idx} className="relative group">
                  {/* Timeline Dot Node */}
                  <div className="absolute -left-6 sm:-left-8 top-1 w-3.5 h-3.5 rounded-full bg-white border-2 border-primary-500 group-hover:scale-125 group-hover:bg-primary-500 transition-all shadow-xs" />

                  {/* Header: Time Slot & Location */}
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    {it.timeSlot && (
                      <span className="inline-flex items-center text-[11px] font-bold px-2 py-0.5 rounded-md bg-sky-50 text-sky-700 border border-sky-200/60 font-mono">
                        {it.timeSlot}
                      </span>
                    )}
                    {it.locationName && (
                      <span className="inline-flex items-center text-[11px] font-medium text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md gap-1">
                        <svg
                          className="w-3 h-3 text-primary-500 shrink-0"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"
                          />
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1 1 15 0Z"
                          />
                        </svg>
                        <span className="truncate max-w-[220px]">{it.locationName}</span>
                      </span>
                    )}
                  </div>

                  {/* Title */}
                  <h5 className="text-sm font-bold text-slate-800 leading-snug group-hover:text-primary-700 transition-colors">
                    {it.title}
                  </h5>

                  {/* Description */}
                  {it.description && (
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed mt-1 whitespace-pre-line">
                      {it.description}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
