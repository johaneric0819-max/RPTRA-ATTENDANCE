"use client";

import { MapPin, ExternalLink } from "lucide-react";

export default function MapPreview({
  latitude,
  longitude,
  label = "Lokasi GPS",
  radiusMeters = null,
  height = 240,
}) {
  const lat = Number(latitude);
  const lng = Number(longitude);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return (
      <div className="flex items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-xs text-slate-500">
        Koordinat lokasi belum tersedia.
      </div>
    );
  }

  const delta = 0.0028;
  const bbox = `${lng - delta},${lat - delta},${lng + delta},${lat + delta}`;
  const osmEmbedUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(
    bbox
  )}&layer=mapnik&marker=${lat},${lng}`;
  const gmapsUrl = `https://www.google.com/maps?q=${lat},${lng}`;

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex items-center justify-between px-3.5 py-2 bg-slate-50 border-b border-slate-200">
        <div className="flex items-center gap-2 min-w-0">
          <MapPin className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="text-xs font-semibold text-slate-700 truncate">{label}</span>
          {radiusMeters ? (
            <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
              Radius {radiusMeters}m
            </span>
          ) : null}
        </div>
        <a
          href={gmapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-xs font-semibold text-navy-700 hover:text-navy-900 shrink-0"
        >
          <span>Google Maps</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>
      <iframe
        title={label}
        src={osmEmbedUrl}
        style={{ height }}
        className="w-full border-0 block"
        loading="lazy"
      />
      <div className="px-3.5 py-1.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px] font-mono text-slate-500">
        <span>Lat: {lat.toFixed(6)}</span>
        <span>Lng: {lng.toFixed(6)}</span>
      </div>
    </div>
  );
}
