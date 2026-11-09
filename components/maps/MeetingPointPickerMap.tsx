"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";
import toast from "react-hot-toast";
import "leaflet/dist/leaflet.css";

// Default coordinate center: Banyuwangi Kota Center
const BANYUWANGI_DEFAULT_CENTER: [number, number] = [-8.2192, 114.3692];

// Popular Tour Meeting Points in Banyuwangi for one-click selection
export const POPULAR_MEETING_POINTS = [
  {
    name: "Stasiun Banyuwangi Kota (Karangasem)",
    address:
      "Jl. Stasiun Karangasem, Bakungan, Kec. Glagah, Kabupaten Banyuwangi, Jawa Timur",
    lat: -8.2192,
    lng: 114.3482,
    badge: "🚉 Stasiun Kota",
  },
  {
    name: "Pelabuhan Ketapang",
    address:
      "Jl. Gatot Subroto, Ketapang, Kec. Kalipuro, Kabupaten Banyuwangi, Jawa Timur",
    lat: -8.1481,
    lng: 114.3982,
    badge: "🚢 Pelabuhan Ketapang",
  },
  {
    name: "Bandara Banyuwangi (BWX)",
    address:
      "Jl. Agung Wilis, Blimbingsari, Kec. Blimbingsari, Kabupaten Banyuwangi, Jawa Timur",
    lat: -8.3124,
    lng: 114.3412,
    badge: "✈️ Bandara BWX",
  },
  {
    name: "Basecamp Paltuding (Kawah Ijen)",
    address:
      "Paltuding, Kawasan TWA Kawah Ijen, Tamansari, Kec. Licin, Kabupaten Banyuwangi",
    lat: -8.0748,
    lng: 114.2465,
    badge: "🌋 Paltuding Ijen",
  },
  {
    name: "Taman Sritanjung / Pusat Kota",
    address:
      "Jl. Sritanjung, Kepatihan, Kec. Banyuwangi, Kabupaten Banyuwangi, Jawa Timur",
    lat: -8.2115,
    lng: 114.3685,
    badge: "🌳 Taman Sritanjung",
  },
];

interface MeetingPointPickerMapProps {
  latitude: number | string | null | undefined;
  longitude: number | string | null | undefined;
  meetingPointName?: string;
  meetingPointAddress?: string;
  onChange: (coords: { latitude: number; longitude: number }) => void;
  onApplyDetails?: (details: { name?: string; address?: string }) => void;
  className?: string;
  height?: string;
  isVisible?: boolean;
}

// Map Controller for programmatic pan/flyTo and container size invalidation
function MapController({
  targetCenter,
  targetZoom,
  isVisible = true,
}: {
  targetCenter: [number, number] | null;
  targetZoom?: number;
  isVisible?: boolean;
}) {
  const map = useMap();

  useEffect(() => {
    if (!map) return;
    try {
      map.invalidateSize();
      const t1 = setTimeout(() => {
        try {
          map.invalidateSize();
        } catch {}
      }, 100);
      const t2 = setTimeout(() => {
        try {
          map.invalidateSize();
        } catch {}
      }, 350);
      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
      };
    } catch {}
  }, [map, isVisible]);

  useEffect(() => {
    if (!map || !targetCenter || !isVisible) return;
    try {
      const container = map.getContainer();
      if (!container || container.clientWidth === 0 || container.clientHeight === 0) {
        return;
      }
      const currentZoom = typeof map.getZoom === "function" ? map.getZoom() : 14;
      map.flyTo(targetCenter, targetZoom || Math.max(currentZoom, 15), {
        duration: 1.2,
      });
    } catch (err) {
      console.warn("[MapController flyTo caught]:", err);
    }
  }, [map, targetCenter, targetZoom, isVisible]);

  return null;
}

// Map Click Listener
function MapClickEvents({
  onSelect,
}: {
  onSelect: (lat: number, lng: number) => void;
}) {
  useMapEvents({
    click(e) {
      try {
        onSelect(e.latlng.lat, e.latlng.lng);
      } catch (err) {
        console.warn("[MapClickEvents caught]:", err);
      }
    },
  });
  return null;
}

export default function MeetingPointPickerMap({
  latitude,
  longitude,
  onChange,
  onApplyDetails,
  className = "",
  height = "380px",
  isVisible = true,
}: MeetingPointPickerMapProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [gettingGps, setGettingGps] = useState(false);
  const [geocoding, setGeocoding] = useState(false);
  const [detectedLocation, setDetectedLocation] = useState<{
    name: string;
    address: string;
  } | null>(null);

  const [targetFly, setTargetFly] = useState<{
    center: [number, number];
    zoom?: number;
  } | null>(null);

  // Parse current numeric coords
  const parsedLat = useMemo(() => {
    if (latitude === null || latitude === undefined || latitude === "") return null;
    const n = typeof latitude === "number" ? latitude : parseFloat(String(latitude));
    return !isNaN(n) && n >= -90 && n <= 90 ? n : null;
  }, [latitude]);

  const parsedLng = useMemo(() => {
    if (longitude === null || longitude === undefined || longitude === "") return null;
    const n = typeof longitude === "number" ? longitude : parseFloat(String(longitude));
    return !isNaN(n) && n >= -180 && n <= 180 ? n : null;
  }, [longitude]);

  const hasCoords = parsedLat !== null && parsedLng !== null;

  // Compute initial center based on coords
  const initialCenter = useMemo<[number, number]>(() => {
    if (hasCoords) {
      return [parsedLat!, parsedLng!];
    }
    return BANYUWANGI_DEFAULT_CENTER;
  }, [hasCoords, parsedLat, parsedLng]);

  // When external coords change and targetFly is not synced, update center during render
  const [prevCoords, setPrevCoords] = useState<{ lat: number | null; lng: number | null }>({
    lat: parsedLat,
    lng: parsedLng,
  });

  if (prevCoords.lat !== parsedLat || prevCoords.lng !== parsedLng) {
    setPrevCoords({ lat: parsedLat, lng: parsedLng });
    if (hasCoords) {
      setTargetFly((prev) => {
        if (!prev) return { center: [parsedLat!, parsedLng!], zoom: 15 };
        const [curLat, curLng] = prev.center;
        if (Math.abs(curLat - parsedLat!) > 0.0001 || Math.abs(curLng - parsedLng!) > 0.0001) {
          return { center: [parsedLat!, parsedLng!], zoom: prev.zoom || 15 };
        }
        return prev;
      });
    }
  }

  // Custom modern marker with Emerald/Teal gradient to match BanyuwangiTrip brand
  const markerIcon = useMemo(() => {
    return L.divIcon({
      className: "custom-coordinate-picker-marker",
      html: `
        <div style="position: relative; display: flex; flex-direction: column; align-items: center; pointer-events: auto;">
          <div style="
            width: 36px;
            height: 36px;
            border-radius: 50%;
            background: linear-gradient(135deg, #059669 0%, #0d9488 100%);
            border: 3px solid #ffffff;
            box-shadow: 0 10px 20px -3px rgba(13, 148, 136, 0.45), 0 4px 6px -2px rgba(0, 0, 0, 0.1);
            display: flex;
            align-items: center;
            justify-content: center;
            color: #ffffff;
            cursor: grab;
            transition: transform 0.15s ease;
          ">
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
              <path fill-rule="evenodd" d="m11.54 22.351.07.04.028.016a.76.76 0 0 0 .723 0l.028-.015.071-.041a16.975 16.975 0 0 0 1.144-.742 19.58 19.58 0 0 0 2.683-2.282c1.944-1.99 3.963-4.98 3.963-8.827a8.25 8.25 0 0 0-16.5 0c0 3.846 2.02 6.837 3.963 8.827a19.58 19.58 0 0 0 2.682 2.282 16.975 16.975 0 0 0 1.145.742ZM12 13.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" clip-rule="evenodd" />
            </svg>
          </div>
          <div style="
            width: 0;
            height: 0;
            border-left: 6px solid transparent;
            border-right: 6px solid transparent;
            border-top: 7px solid #0d9488;
            margin-top: -2px;
          "></div>
          <div style="
            width: 14px;
            height: 4px;
            background: rgba(15, 23, 42, 0.25);
            border-radius: 50%;
            filter: blur(1px);
            margin-top: 1px;
          "></div>
        </div>
      `,
      iconSize: [36, 46],
      iconAnchor: [18, 45],
      popupAnchor: [0, -45],
    });
  }, []);

  // Reverse geocode to find road/place name from coordinates
  const reverseGeocode = useCallback(async (lat: number, lng: number) => {
    setGeocoding(true);
    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`;
      const res = await fetch(url, {
        headers: { "Accept-Language": "id,en" },
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.display_name) {
        const parts = data.display_name.split(",");
        const placeName = data.name || parts[0]?.trim() || "Titik Kumpul Banyuwangi";
        setDetectedLocation({
          name: placeName,
          address: data.display_name,
        });
      }
    } catch {
      // Quiet fail if network / rate limit
    } finally {
      setGeocoding(false);
    }
  }, []);

  const handleSelectLocation = useCallback(
    (lat: number, lng: number, zoom?: number) => {
      const roundLat = parseFloat(lat.toFixed(6));
      const roundLng = parseFloat(lng.toFixed(6));
      onChange({ latitude: roundLat, longitude: roundLng });
      if (zoom) {
        setTargetFly({ center: [roundLat, roundLng], zoom });
      }
      reverseGeocode(roundLat, roundLng);
    },
    [onChange, reverseGeocode]
  );

  // Search location using OpenStreetMap Nominatim
  const handleSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const query = searchQuery.trim();
    if (!query) return;

    setSearching(true);
    try {
      const q = query.toLowerCase().includes("banyuwangi")
        ? query
        : `${query}, Banyuwangi, Jawa Timur`;
      const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
        q
      )}&limit=1&addressdetails=1`;
      const res = await fetch(url, {
        headers: { "Accept-Language": "id,en" },
      });
      const data = await res.json();

      if (data && data.length > 0) {
        const item = data[0];
        const lat = parseFloat(item.lat);
        const lng = parseFloat(item.lon);
        handleSelectLocation(lat, lng, 16);

        const placeName = item.name || item.display_name.split(",")[0]?.trim();
        setDetectedLocation({
          name: placeName,
          address: item.display_name,
        });

        toast.success(`Lokasi ditemukan: ${placeName}`);
      } else {
        // Fallback search without Banyuwangi restriction if user searched a specific landmark
        const fallbackUrl = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
          query
        )}&limit=1&addressdetails=1`;
        const fallbackRes = await fetch(fallbackUrl, {
          headers: { "Accept-Language": "id,en" },
        });
        const fallbackData = await fallbackRes.json();

        if (fallbackData && fallbackData.length > 0) {
          const item = fallbackData[0];
          const lat = parseFloat(item.lat);
          const lng = parseFloat(item.lon);
          handleSelectLocation(lat, lng, 16);
          const placeName = item.name || item.display_name.split(",")[0]?.trim();
          setDetectedLocation({
            name: placeName,
            address: item.display_name,
          });
          toast.success(`Lokasi ditemukan: ${placeName}`);
        } else {
          toast.error(
            "Lokasi tidak ditemukan di Banyuwangi. Coba kata kunci yang lebih spesifik atau pilih langsung pada peta."
          );
        }
      }
    } catch {
      toast.error("Gagal melakukan pencarian lokasi.");
    } finally {
      setSearching(false);
    }
  };

  // Get current GPS location
  const handleGetCurrentLocation = () => {
    if (typeof window === "undefined" || !navigator.geolocation) {
      toast.error("Browser Anda tidak mendukung deteksi lokasi GPS.");
      return;
    }

    setGettingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude: lat, longitude: lng } = pos.coords;
        handleSelectLocation(lat, lng, 17);
        toast.success("Titik berhasil diatur ke posisi GPS Anda!");
        setGettingGps(false);
      },
      (err) => {
        setGettingGps(false);
        toast.error(`Gagal mendapatkan lokasi GPS: ${err.message}`);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // Handle Preset Hub Click
  const handleSelectPreset = (point: (typeof POPULAR_MEETING_POINTS)[0]) => {
    handleSelectLocation(point.lat, point.lng, 16);
    setDetectedLocation({
      name: point.name,
      address: point.address,
    });
    if (onApplyDetails) {
      onApplyDetails({
        name: point.name,
        address: point.address,
      });
      toast.success(`Titik kumpul & alamat diatur ke ${point.name}!`);
    } else {
      toast.success(`Peta diarahkan ke ${point.name}`);
    }
  };

  return (
    <div className={`space-y-3 ${className}`}>
      {/* ─── Search Bar & Quick GPS ─── */}
      <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center justify-between">
        {/* Search input */}
        <div className="flex-1 flex gap-1.5 min-w-0">
          <div className="relative flex-1">
            <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-400">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="w-4 h-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z"
                />
              </svg>
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleSearch();
                }
              }}
              placeholder="Cari nama stasiun, pelabuhan, jalan, atau landmark Banyuwangi..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 hover:bg-white focus:bg-white border border-slate-300 rounded-xl focus:outline-emerald-600 focus:ring-1 focus:ring-emerald-600 transition shadow-2xs"
            />
          </div>
          <button
            type="button"
            onClick={() => handleSearch()}
            disabled={searching || !searchQuery.trim()}
            className="px-3.5 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white rounded-xl transition cursor-pointer shadow-2xs disabled:opacity-50 flex items-center gap-1.5 shrink-0"
          >
            {searching ? (
              <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <span>Cari Lokasi</span>
            )}
          </button>
        </div>

        {/* GPS Button */}
        <button
          type="button"
          onClick={handleGetCurrentLocation}
          disabled={gettingGps}
          className="px-3 py-2 text-xs font-medium bg-white hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-300 hover:border-emerald-300 rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5 shadow-2xs disabled:opacity-50 shrink-0"
          title="Gunakan posisi GPS perangkat Anda saat ini"
        >
          {gettingGps ? (
            <span className="w-3.5 h-3.5 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin" />
          ) : (
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="w-3.5 h-3.5 text-emerald-600"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 2v2m0 16v2m10-10h-2M4 12H2m15.071-7.071-1.414 1.414M8.343 15.657l-1.414 1.414m10.142 0-1.414-1.414M8.343 8.343 6.929 6.929M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z"
              />
            </svg>
          )}
          <span>Posisi GPS Saya</span>
        </button>
      </div>

      {/* ─── Popular Meeting Points Presets ─── */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-semibold text-slate-400 mr-1">
          Preset Cepat:
        </span>
        {POPULAR_MEETING_POINTS.map((point) => (
          <button
            key={point.name}
            type="button"
            onClick={() => handleSelectPreset(point)}
            className="px-2.5 py-1 text-[11px] font-medium bg-slate-100 hover:bg-emerald-100 text-slate-700 hover:text-emerald-800 rounded-lg transition cursor-pointer border border-slate-200 hover:border-emerald-300"
            title={`Atur titik kumpul ke ${point.name}`}
          >
            {point.badge}
          </button>
        ))}
      </div>

      {/* ─── Map Container Box ─── */}
      <div className="relative z-0 isolate rounded-2xl overflow-hidden border border-slate-200 shadow-xs bg-slate-100">
        <MapContainer
          center={initialCenter}
          zoom={hasCoords ? 15 : 12}
          scrollWheelZoom={false}
          dragging={true}
          attributionControl={false}
          style={{ width: "100%", height, zIndex: 1 }}
        >
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            maxZoom={19}
            attribution="&copy; OpenStreetMap contributors"
          />

          <MapController
            targetCenter={targetFly?.center || null}
            targetZoom={targetFly?.zoom}
            isVisible={isVisible}
          />

          <MapClickEvents onSelect={handleSelectLocation} />

          {hasCoords && (
            <Marker
              position={[parsedLat!, parsedLng!]}
              draggable={true}
              icon={markerIcon}
              eventHandlers={{
                dragend(e) {
                  const marker = e.target;
                  const pos = marker.getLatLng();
                  handleSelectLocation(pos.lat, pos.lng);
                },
              }}
            />
          )}
        </MapContainer>

        {/* Floating Instruction Banner at Top Center */}
        <div className="absolute top-3 inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 z-20 pointer-events-none">
          <div className="bg-slate-900/80 backdrop-blur-md text-white text-[11px] font-medium px-3.5 py-1.5 rounded-full shadow-lg border border-white/10 flex items-center justify-center gap-1.5 text-center">
            <span>📍</span>
            <span>Klik peta atau geser pin hijau untuk menandai titik kumpul</span>
          </div>
        </div>

        {/* Floating Coordinates Status Pill at Bottom Right */}
        <div className="absolute bottom-3 right-3 z-20">
          {hasCoords ? (
            <div className="bg-white/95 backdrop-blur-sm border border-emerald-200 text-slate-800 px-3 py-1.5 rounded-xl shadow-lg flex items-center gap-2 text-xs">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="font-mono text-[11px] font-semibold text-emerald-800">
                {parsedLat?.toFixed(6)}, {parsedLng?.toFixed(6)}
              </span>
              <button
                type="button"
                onClick={() => {
                  window.open(
                    `https://www.google.com/maps?q=${parsedLat},${parsedLng}`,
                    "_blank",
                    "noopener,noreferrer"
                  );
                }}
                className="text-[10px] text-emerald-700 hover:text-emerald-900 underline ml-1 cursor-pointer font-medium"
                title="Buka titik koordinat ini di Google Maps"
              >
                Cek Google Maps ↗
              </button>
            </div>
          ) : (
            <div className="bg-white/90 backdrop-blur-sm border border-slate-200 text-slate-500 px-3 py-1.5 rounded-xl shadow-sm text-xs flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-400" />
              <span>Belum ada titik dipilih</span>
            </div>
          )}
        </div>
      </div>

      {/* ─── Detected Address Bar / Auto Fill ─── */}
      {detectedLocation && onApplyDetails && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 animate-in fade-in duration-200">
          <div className="min-w-0 flex-1">
            <p className="font-bold text-emerald-900 truncate">
              {detectedLocation.name}
            </p>
            <p className="text-[11px] text-emerald-700 line-clamp-1 mt-0.5">
              {detectedLocation.address}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              onApplyDetails({
                name: detectedLocation.name,
                address: detectedLocation.address,
              });
              toast.success("Nama dan alamat berhasil diterapkan ke formulir!");
            }}
            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs shrink-0 cursor-pointer shadow-xs transition"
          >
            ✓ Terapkan ke Nama & Alamat
          </button>
        </div>
      )}

      {geocoding && (
        <div className="text-[11px] text-slate-400 italic flex items-center gap-1.5">
          <span className="w-3 h-3 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin" />
          <span>Mengambil informasi alamat dari titik peta...</span>
        </div>
      )}
    </div>
  );
}
