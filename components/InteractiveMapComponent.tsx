'use client';

import { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import Link from 'next/link';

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

const userIcon = L.divIcon({
  className: 'custom-user-icon',
  html: `<div style="width: 16px; height: 16px; background-color: #3b82f6; border: 3px solid white; border-radius: 50%; box-shadow: 0 0 10px rgba(0,0,0,0.5);"></div>`,
  iconSize: [16, 16],
  iconAnchor: [8, 8]
});

interface MapLocationItem {
  id: string;
  name: string;
  lat: number;
  lng: number;
  type: string;
  price: string;
  slug: string;
}

function MapController({ userPos }: { userPos: [number, number] | null }) {
  const map = useMap();
  
  useEffect(() => {
    if (userPos) {
      map.setView(userPos, 13);
    }
  }, [map, userPos]);
  
  return null;
}

export default function InteractiveMapComponent() {
  const [isMounted, setIsMounted] = useState(false);
  const [userLocation, setUserLocation] = useState<[number, number] | null>(null);
  const [locations, setLocations] = useState<MapLocationItem[]>([]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsMounted(true);
    
    // Fetch restaurant locations from API
    fetch('/api/map/locations')
      .then(res => res.json())
      .then((data: MapLocationItem[]) => setLocations(data))
      .catch(err => console.warn('Failed to load map locations:', err));

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setUserLocation([position.coords.latitude, position.coords.longitude]);
        },
        (error) => {
          console.warn("User location unavailable:", error.message || "Permission denied or blocked");
        }
      );
    }
  }, []);

  if (!isMounted) {
    return (
      <div className="w-full h-full bg-slate-800 animate-pulse flex items-center justify-center">
        <span className="text-slate-500 text-sm">Loading map...</span>
      </div>
    );
  }

  return (
    <MapContainer 
      center={[-17.8216, 31.0492]} // Default to Harare center
      zoom={12} 
      scrollWheelZoom={true}
      style={{ height: '100%', width: '100%' }}
      attributionControl={false}
      zoomControl={false}
    >
      <MapController userPos={userLocation} />
      <TileLayer
        url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
      />
      
      {locations.map((loc) => (
        <Marker key={loc.id} position={[loc.lat, loc.lng]} icon={icon}>
          <Popup>
            <div className="text-slate-900 font-display">
              <strong className="block text-sm mb-1">{loc.name}</strong>
              <div className="flex justify-between items-center mb-2">
                <span className="text-xs uppercase text-slate-500">{loc.type}</span>
                <span className="text-xs font-bold text-primary">{loc.price}</span>
              </div>
              <Link href={`/restaurant/${loc.slug}`} className="block w-full text-center bg-primary text-white text-xs py-1 rounded">
                View Details
              </Link>
            </div>
          </Popup>
        </Marker>
      ))}

      {userLocation && (
        <Marker position={userLocation} icon={userIcon}>
          <Popup>
            <div className="text-slate-900 font-display">
              <strong className="block text-sm">You are here</strong>
            </div>
          </Popup>
        </Marker>
      )}
    </MapContainer>
  );
}
