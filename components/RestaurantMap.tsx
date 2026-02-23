'use client';

import { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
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

const userIcon = L.divIcon({
  className: 'custom-user-icon',
  html: `<div style="width: 16px; height: 16px; background-color: #3b82f6; border: 3px solid white; border-radius: 50%; box-shadow: 0 0 10px rgba(0,0,0,0.5);"></div>`,
  iconSize: [16, 16],
  iconAnchor: [8, 8]
});

function MapController({ restaurantPos, userPos }: { restaurantPos: [number, number], userPos: [number, number] | null }) {
  const map = useMap();
  
  useEffect(() => {
    if (userPos) {
      const bounds = L.latLngBounds([restaurantPos, userPos]);
      map.fitBounds(bounds, { padding: [30, 30] });
    } else {
      map.setView(restaurantPos, 15);
    }
  }, [map, restaurantPos, userPos]);
  
  return null;
}

interface MapProps {
  lat: number;
  lng: number;
  name: string;
  address: string;
}

export default function RestaurantMap({ lat, lng, name, address }: MapProps) {
  const [isMounted, setIsMounted] = useState(false);
  const [userLocation, setUserLocation] = useState<[number, number] | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsMounted(true);
    
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setUserLocation([position.coords.latitude, position.coords.longitude]);
        },
        (error) => {
          console.error("Error getting user location:", error);
        }
      );
    }
  }, []);

  if (!isMounted) {
    return (
      <div className="w-full h-48 bg-slate-800 animate-pulse rounded-xl flex items-center justify-center">
        <span className="text-slate-500 text-sm">Loading map...</span>
      </div>
    );
  }

  return (
    <div className="w-full h-48 rounded-xl overflow-hidden border border-white/5 relative z-0">
      <MapContainer 
        center={[lat, lng]} 
        zoom={15} 
        scrollWheelZoom={false}
        style={{ height: '100%', width: '100%' }}
        attributionControl={false}
      >
        <MapController restaurantPos={[lat, lng]} userPos={userLocation} />
        <TileLayer
          url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
        />
        <Marker position={[lat, lng]} icon={icon}>
          <Popup>
            <div className="text-slate-900 font-display">
              <strong className="block text-sm">{name}</strong>
              <span className="text-xs">{address}</span>
            </div>
          </Popup>
        </Marker>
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
    </div>
  );
}
