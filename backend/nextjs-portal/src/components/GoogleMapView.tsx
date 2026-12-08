'use client';

import React, { useEffect, useRef, useState } from 'react';
import { MapPin, ExternalLink } from 'lucide-react';

export interface MapMarker {
  lat: number;
  lng: number;
  label: string;
  subtitle?: string;
  color?: 'red' | 'emerald' | 'sky';
}

interface GoogleMapViewProps {
  lat: number;
  lng: number;
  zoom?: number;
  queryText?: string;
  markers?: MapMarker[];
  heightClass?: string;
  onSelectLocation?: (lat: number, lng: number) => void;
}

declare global {
  interface Window {
    google?: any;
  }
}

export function GoogleMapView({
  lat,
  lng,
  zoom = 13,
  queryText,
  markers = [],
  heightClass = 'h-64',
  onSelectLocation,
}: GoogleMapViewProps) {
  const mapRef = useRef<HTMLDivElement | null>(null);
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '';
  const [sdkLoaded, setSdkLoaded] = useState(false);

  useEffect(() => {
    if (!apiKey) return;

    if (window.google?.maps) {
      setSdkLoaded(true);
      return;
    }

    const existing = document.getElementById('google-maps-sdk');
    if (existing) {
      existing.addEventListener('load', () => setSdkLoaded(true));
      return;
    }

    const script = document.createElement('script');
    script.id = 'google-maps-sdk';
    script.src = `https://maps.googleapis.com/maps/api/js?key=${apiKey}&libraries=places`;
    script.async = true;
    script.defer = true;
    script.onload = () => setSdkLoaded(true);
    document.head.appendChild(script);
  }, [apiKey]);

  useEffect(() => {
    if (!apiKey || !sdkLoaded || !mapRef.current || !window.google?.maps) return;

    const map = new window.google.maps.Map(mapRef.current, {
      center: { lat, lng },
      zoom,
      mapTypeControl: false,
      streetViewControl: false,
    });

    new window.google.maps.Marker({
      position: { lat, lng },
      map,
      title: queryText || 'Selected Pickup Location',
    });

    markers.forEach((m) => {
      const marker = new window.google.maps.Marker({
        position: { lat: m.lat, lng: m.lng },
        map,
        title: m.label,
      });
      const info = new window.google.maps.InfoWindow({
        content: `<div style="font-size:12px;"><strong>${m.label}</strong>${m.subtitle ? `<br/>${m.subtitle}` : ''}</div>`,
      });
      marker.addListener('click', () => info.open(map, marker));
    });

    if (onSelectLocation) {
      map.addListener('click', (e: any) => {
        if (e?.latLng) {
          onSelectLocation(e.latLng.lat(), e.latLng.lng());
        }
      });
    }
  }, [apiKey, sdkLoaded, lat, lng, zoom, queryText, markers, onSelectLocation]);

  const mapsExternalUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    queryText || `${lat},${lng}`
  )}`;
  const embedSrc = `https://maps.google.com/maps?q=${encodeURIComponent(
    queryText || `${lat},${lng}`
  )}&z=${zoom}&output=embed`;

  return (
    <div className="rounded-xl border border-slate-200 overflow-hidden bg-slate-100">
      <div className="px-3.5 py-2 bg-white border-b border-slate-200 flex items-center justify-between text-xs">
        <span className="font-semibold text-slate-700 flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-rose-600" />
          Google Maps {apiKey ? '(Interactive JS API)' : '(Embedded View)'}
        </span>
        <a
          href={mapsExternalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-sky-600 hover:underline flex items-center gap-1 font-medium"
        >
          Open in Google Maps <ExternalLink className="w-3 h-3" />
        </a>
      </div>

      {apiKey ? (
        <div ref={mapRef} className={`w-full ${heightClass}`} />
      ) : (
        <iframe
          title="Google Map Location"
          src={embedSrc}
          className={`w-full ${heightClass} border-0`}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
      )}
    </div>
  );
}
