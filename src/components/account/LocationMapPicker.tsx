import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { LocateFixed, Move } from 'lucide-react';

export interface LatLngPoint {
  lat: number;
  lng: number;
}

interface LocationMapPickerProps {
  coordinates?: LatLngPoint;
  areaHint?: string;
  onChange: (coords: LatLngPoint) => void;
  dragHintText?: string;
  onUseCurrentLocation?: () => void;
  locating?: boolean;
  useCurrentLocationLabel?: string;
  locatingLabel?: string;
}

const DEFAULT_CENTER: LatLngPoint = { lat: 25.2048, lng: 55.2708 }; // Dubai

const AREA_CENTERS: Record<string, LatLngPoint> = {
  'dubai marina': { lat: 25.0805, lng: 55.1403 },
  'downtown dubai': { lat: 25.1972, lng: 55.2744 },
  'business bay': { lat: 25.185, lng: 55.2728 },
  deira: { lat: 25.2712, lng: 55.3296 },
  'bur dubai': { lat: 25.2532, lng: 55.2975 },
  'al barsha': { lat: 25.1118, lng: 55.2006 },
  jumeirah: { lat: 25.2116, lng: 55.2469 },
  'jumeirah lakes towers (jlt)': { lat: 25.0694, lng: 55.1413 },
  'palm jumeirah': { lat: 25.1124, lng: 55.139 },
  'jumeirah village circle (jvc)': { lat: 25.0553, lng: 55.2096 },
  'dubai silicon oasis': { lat: 25.1212, lng: 55.3773 },
  'al nahda': { lat: 25.2913, lng: 55.3694 },
  'al qusais': { lat: 25.2768, lng: 55.3886 },
  'international city': { lat: 25.1669, lng: 55.4094 },
  'discovery gardens': { lat: 25.0419, lng: 55.1355 },
  'dubai sports city': { lat: 25.0405, lng: 55.2191 },
  'motor city': { lat: 25.0478, lng: 55.2367 },
  'arabian ranches': { lat: 25.0543, lng: 55.2654 },
  mirdif: { lat: 25.222, lng: 55.4193 },
  'karama / oud metha': { lat: 25.2421, lng: 55.3061 },
  'dubai hills estate': { lat: 25.1072, lng: 55.2448 },
  'abu dhabi': { lat: 24.4539, lng: 54.3773 },
  sharjah: { lat: 25.3463, lng: 55.4209 },
  ajman: { lat: 25.4052, lng: 55.5136 },
  'al ain': { lat: 24.2075, lng: 55.7447 },
  'ras al khaimah': { lat: 25.7895, lng: 55.9432 },
  fujairah: { lat: 25.1288, lng: 56.3265 },
  'umm al quwain': { lat: 25.5647, lng: 55.5552 },
  muscat: { lat: 23.588, lng: 58.3829 },
  salalah: { lat: 17.0151, lng: 54.0924 },
  sohar: { lat: 24.3461, lng: 56.7075 },
  doha: { lat: 25.2854, lng: 51.531 },
  lusail: { lat: 25.4221, lng: 51.491 },
  'al wakrah': { lat: 25.1715, lng: 51.6034 },
};

// eslint-disable-next-line react-refresh/only-export-components
export function parseGoogleMapsCoords(url: string): LatLngPoint | null {
  const trimmed = url.trim();
  if (!trimmed) return null;

  const patterns = [
    /[?&](?:q|query|ll)=(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/i,
    /@(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/,
    /!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/,
  ];

  for (const regex of patterns) {
    const match = trimmed.match(regex);
    if (match) {
      const lat = Number(match[1]);
      const lng = Number(match[2]);
      if (
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        lat >= -90 &&
        lat <= 90 &&
        lng >= -180 &&
        lng <= 180
      ) {
        return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
      }
    }
  }
  return null;
}

function getCenterForArea(areaHint?: string): LatLngPoint {
  if (!areaHint) return DEFAULT_CENTER;
  const key = areaHint.trim().toLowerCase();
  if (AREA_CENTERS[key]) return AREA_CENTERS[key];
  for (const [k, pt] of Object.entries(AREA_CENTERS)) {
    if (key.includes(k) || k.includes(key)) return pt;
  }
  return DEFAULT_CENTER;
}

function createPinIcon(): L.DivIcon {
  return L.divIcon({
    className: 'arsouq-map-pin',
    iconSize: [36, 44],
    iconAnchor: [18, 42],
    html: `<div style="position:relative;width:36px;height:44px;display:flex;align-items:center;justify-content:center;filter:drop-shadow(0 8px 14px rgba(0,0,0,0.38));cursor:grab;">
      <svg width="36" height="44" viewBox="0 0 36 44" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M18 1C9.163 1 2 8.163 2 17c0 11.2 13.7 23.8 15.1 25.05a1.35 1.35 0 0 0 1.8 0C20.3 40.8 34 28.2 34 17 34 8.163 26.837 1 18 1Z" fill="#08141E" stroke="#FFFFFF" stroke-width="2.5"/>
        <circle cx="18" cy="17" r="5.5" fill="#FFFFFF"/>
      </svg>
    </div>`,
  });
}

export const LocationMapPicker: React.FC<LocationMapPickerProps> = ({
  coordinates,
  areaHint,
  onChange,
  dragHintText = 'Drag pin or tap map to set exact spot',
  onUseCurrentLocation,
  locating = false,
  useCurrentLocationLabel = 'Use my current location',
  locatingLabel = 'Getting location...',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onChangeRef = useRef(onChange);
  const lastEmittedRef = useRef<string>('');

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const initial = coordinates ?? getCenterForArea(areaHint);
    const map = L.map(el, {
      center: [initial.lat, initial.lng],
      zoom: coordinates ? 15 : 12,
      zoomControl: true,
      scrollWheelZoom: false,
      attributionControl: true,
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const marker = L.marker([initial.lat, initial.lng], {
      draggable: true,
      icon: createPinIcon(),
      autoPan: true,
    }).addTo(map);

    const emitPosition = (latLng: L.LatLng) => {
      const next: LatLngPoint = {
        lat: Number(latLng.lat.toFixed(6)),
        lng: Number(latLng.lng.toFixed(6)),
      };
      lastEmittedRef.current = `${next.lat},${next.lng}`;
      onChangeRef.current(next);
    };

    marker.on('dragend', () => {
      emitPosition(marker.getLatLng());
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      marker.setLatLng(e.latlng);
      emitPosition(e.latlng);
    });

    mapRef.current = map;
    markerRef.current = marker;

    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 120);

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            map.invalidateSize();
          })
        : null;
    resizeObserver?.observe(el);

    return () => {
      window.clearTimeout(resizeTimer);
      resizeObserver?.disconnect();
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync external coordinate updates (GPS button or pasted Google Maps link)
  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    if (!map || !marker || !coordinates) return;
    const key = `${coordinates.lat},${coordinates.lng}`;
    if (key === lastEmittedRef.current) return;

    marker.setLatLng([coordinates.lat, coordinates.lng]);
    map.setView([coordinates.lat, coordinates.lng], Math.max(map.getZoom(), 15), {
      animate: true,
    });
  }, [coordinates]);

  // Re-center map on selected city/area if user hasn't pinned exact coordinates yet
  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    if (!map || !marker || coordinates) return;
    const center = getCenterForArea(areaHint);
    marker.setLatLng([center.lat, center.lng]);
    map.setView([center.lat, center.lng], 12, { animate: true });
  }, [areaHint, coordinates]);

  return (
    <div className="arsouq-bw-map relative isolate z-0 overflow-hidden rounded-2xl border border-[#CBD5E1] bg-[#F1F5F9] shadow-sm">
      <div
        ref={containerRef}
        aria-label="Interactive location map"
        className="h-60 w-full sm:h-64"
      />

      <div className="pointer-events-none absolute top-2.5 right-2.5 left-12 z-[500] flex justify-end">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-black/10 bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-[#08141E] shadow-sm backdrop-blur-md">
          <Move className="h-3 w-3 shrink-0 text-[#08141E]" />
          <span>{dragHintText}</span>
        </span>
      </div>

      {onUseCurrentLocation && (
        <div className="absolute bottom-3 left-3 z-[500]">
          <button
            type="button"
            disabled={locating}
            onMouseDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onUseCurrentLocation();
            }}
            className="btn-press inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-[#08141E]/95 px-3.5 text-xs font-semibold text-white shadow-[0_8px_20px_-6px_rgba(0,0,0,0.45)] backdrop-blur-md transition-colors hover:bg-black disabled:opacity-60"
          >
            <LocateFixed className={`h-3.5 w-3.5 shrink-0 ${locating ? 'animate-pulse' : ''}`} />
            <span>{locating ? locatingLabel : useCurrentLocationLabel}</span>
          </button>
        </div>
      )}
    </div>
  );
};
