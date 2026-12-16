'use client';

import React, { useEffect, useRef } from 'react';
import type { LayerGroup, Map as LeafletMap } from 'leaflet';
import 'leaflet/dist/leaflet.css';

export interface Pin {
  id: string;
  coordinates: [number, number];
  color: string;
  label: string;
  /** Size in pixels; 9 when not given. */
  radius?: number;
  onClick?: () => void;
}

/** OpenStreetMap with coloured pins. The map moves to the pins only once, so it stays where staff moved it. */
export default function LiveMap({ pins, onPick, center, className = 'h-[520px]' }: {
  pins: Pin[];
  onPick?: (coordinates: [number, number]) => void;
  center?: [number, number];
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<{ map: LeafletMap; layer: LayerGroup; L: typeof import('leaflet') } | null>(null);
  const fitted = useRef(false);
  const state = useRef({ pins, onPick });
  state.current = { pins, onPick };
  const draw = useRef(() => {});
  draw.current = () => {
    if (!map.current) return;
    const { L, layer } = map.current;
    layer.clearLayers();
    for (const pin of state.current.pins) {
      const tooltip = document.createElement('span');
      tooltip.textContent = pin.label;
      const marker = L.circleMarker([pin.coordinates[1], pin.coordinates[0]], { radius: pin.radius ?? 9, color: '#fff', weight: 2, fillColor: pin.color, fillOpacity: 1 }).bindTooltip(tooltip);
      if (pin.onClick) marker.on('click', pin.onClick);
      marker.addTo(layer);
    }
    if (!fitted.current && state.current.pins.length) {
      fitted.current = true;
      map.current.map.fitBounds(L.latLngBounds(state.current.pins.map((pin) => [pin.coordinates[1], pin.coordinates[0]])), { maxZoom: 12, padding: [40, 40] });
    }
  };

  const start = useRef(center);
  useEffect(() => {
    let active = true;
    import('leaflet').then((module) => {
      if (!active || !box.current) return;
      const L = module.default;
      const instance = L.map(box.current).setView(start.current ? [start.current[1], start.current[0]] : [30.4, 70.5], start.current ? 10 : 5);
      L.tileLayer(process.env.NEXT_PUBLIC_MAP_TILES || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(instance);
      instance.on('click', (e) => state.current.onPick?.([Number(e.latlng.lng.toFixed(5)), Number(e.latlng.lat.toFixed(5))]));
      map.current = { map: instance, layer: L.layerGroup().addTo(instance), L };
      draw.current();
    });
    return () => {
      active = false;
      map.current?.map.remove();
      map.current = null;
      fitted.current = false;
    };
  }, []);
  useEffect(() => draw.current(), [pins]);

  return <div ref={box} className={`${className} rounded-xl border border-slate-200 z-0`} />;
}
