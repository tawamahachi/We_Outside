'use client';

import { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Marker, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';

// Fix for default marker icon in Next.js
const icon = L.icon({
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41]
});

interface LocationPickerMapProps {
  onLocationSelect: (lat: number, lng: number, address: string) => void;
}

function MapEvents({ onSelect }: { onSelect: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onSelect(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

export default function LocationPickerMap({ onLocationSelect }: LocationPickerMapProps) {
  const [isMounted, setIsMounted] = useState(false);
  const [position, setPosition] = useState<[number, number] | null>(null);
  const [center, setCenter] = useState<[number, number]>([-17.8216, 31.0492]); // Default to Harare

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsMounted(true);
    
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setCenter([pos.coords.latitude, pos.coords.longitude]);
        },
        (error) => {
          console.warn("User location unavailable:", error.message || "Permission denied or blocked");
        }
      );
    }
  }, []);

  const handleSelect = async (lat: number, lng: number) => {
    setPosition([lat, lng]);
    
    try {
      // Reverse geocoding using OpenStreetMap Nominatim API
      const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`);
      const data = await response.json();
      
      if (data && data.display_name) {
        onLocationSelect(lat, lng, data.display_name);
      } else {
        onLocationSelect(lat, lng, `${lat.toFixed(4)}, ${lng.toFixed(4)}`);
      }
    } catch (error: any) {
      console.error("Error reverse geocoding:", error.message || error);
      onLocationSelect(lat, lng, `${lat.toFixed(4)}, ${lng.toFixed(4)}`);
    }
  };

  if (!isMounted) {
    return (
      <div className="w-full h-64 bg-slate-800 animate-pulse rounded-xl flex items-center justify-center">
        <span className="text-slate-500 text-sm">Loading map...</span>
      </div>
    );
  }

  return (
    <div className="w-full h-64 rounded-xl overflow-hidden border border-white/10 relative z-0">
      <MapContainer 
        center={center} 
        zoom={13} 
        scrollWheelZoom={true}
        style={{ height: '100%', width: '100%' }}
        attributionControl={false}
      >
        <TileLayer
          url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
        />
        <MapEvents onSelect={handleSelect} />
        {position && <Marker position={position} icon={icon} />}
      </MapContainer>
      <div className="absolute top-2 left-2 right-2 z-[400] pointer-events-none">
        <div className="bg-background-dark/80 backdrop-blur-md text-white text-xs py-1.5 px-3 rounded-lg border border-white/10 text-center shadow-lg">
          Tap anywhere on the map to drop a pin
        </div>
      </div>
    </div>
  );
}
