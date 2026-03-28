/**
 * MapView component for WEB platform.
 * Uses Leaflet + OpenStreetMap for an interactive map experience.
 */
import React, {
  useEffect,
  useRef,
  createContext,
  useContext,
  useState,
  useCallback,
} from "react";
import { DEFAULT_MAP_REGION } from "@/lib/location-config";

interface Region {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
}

interface MarkerData {
  id: string;
  coordinate: { latitude: number; longitude: number };
  title?: string;
  description?: string;
  onPress?: () => void;
}

interface CircleData {
  id: string;
  center: { latitude: number; longitude: number };
  radius: number;
  fillColor?: string;
  strokeColor?: string;
  strokeWidth?: number;
}

interface MapContextType {
  registerMarker: (data: MarkerData) => void;
  unregisterMarker: (id: string) => void;
  registerCircle: (data: CircleData) => void;
  unregisterCircle: (id: string) => void;
}

const MapContext = createContext<MapContextType | null>(null);

let _markerIdCounter = 0;

export function Marker({
  coordinate,
  title,
  description,
  onPress,
}: {
  coordinate: { latitude: number; longitude: number };
  title?: string;
  description?: string;
  children?: React.ReactNode;
  onPress?: () => void;
}) {
  const ctx = useContext(MapContext);
  const idRef = useRef(String(++_markerIdCounter));
  const onPressRef = useRef(onPress);
  onPressRef.current = onPress;

  // Stable wrapper that always calls the latest onPress
  const stableOnPress = useCallback(() => {
    onPressRef.current?.();
  }, []);

  useEffect(() => {
    if (!ctx) return;
    const id = idRef.current;
    ctx.registerMarker({
      id,
      coordinate,
      title,
      description,
      onPress: stableOnPress,
    });
    return () => ctx.unregisterMarker(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    coordinate.latitude,
    coordinate.longitude,
    title,
    description,
    stableOnPress,
  ]);

  return null;
}

export function Callout({
  children,
}: {
  onPress?: () => void;
  tooltip?: boolean;
  children?: React.ReactNode;
}) {
  return null;
}

export function Circle({
  center,
  radius,
  fillColor,
  strokeColor,
  strokeWidth,
}: {
  center: { latitude: number; longitude: number };
  radius: number;
  fillColor?: string;
  strokeColor?: string;
  strokeWidth?: number;
}) {
  const ctx = useContext(MapContext);
  const idRef = useRef(String(++_markerIdCounter));

  useEffect(() => {
    if (!ctx) return;
    const id = idRef.current;
    ctx.registerCircle({
      id,
      center,
      radius,
      fillColor,
      strokeColor,
      strokeWidth,
    });
    return () => ctx.unregisterCircle(id);
  }, [
    center.latitude,
    center.longitude,
    radius,
    fillColor,
    strokeColor,
    strokeWidth,
    ctx,
  ]);

  return null;
}

export function MapView({
  style,
  initialRegion,
  region,
  children,
  onRegionChangeComplete,
  userLocation,
  radiusMeters,
}: {
  style?: any;
  initialRegion?: Region;
  region?: Region;
  mapType?: string;
  scrollEnabled?: boolean;
  zoomEnabled?: boolean;
  children?: React.ReactNode;
  onRegionChangeComplete?: (r: Region) => void;
  userLocation?: { latitude: number; longitude: number } | null;
  radiusMeters?: number;
}) {
  const divRef = useRef<HTMLDivElement>(null);
  const leafletMapRef = useRef<any>(null);
  const leafletRef = useRef<any>(null);
  const markersRef = useRef<Map<string, any>>(new Map());
  const circlesRef = useRef<Map<string, any>>(new Map());
  const [markersState, setMarkersState] = useState<MarkerData[]>([]);
  const [circlesState, setCirclesState] = useState<CircleData[]>([]);
  const [mapReady, setMapReady] = useState(false);

  const registerMarker = useCallback((data: MarkerData) => {
    setMarkersState((prev) => {
      const exists = prev.find((m) => m.id === data.id);
      if (exists) return prev.map((m) => (m.id === data.id ? data : m));
      return [...prev, data];
    });
  }, []);

  const unregisterMarker = useCallback((id: string) => {
    setMarkersState((prev) => prev.filter((m) => m.id !== id));
  }, []);

  const registerCircle = useCallback((data: CircleData) => {
    setCirclesState((prev) => {
      const exists = prev.find((c) => c.id === data.id);
      if (exists) return prev.map((c) => (c.id === data.id ? data : c));
      return [...prev, data];
    });
  }, []);

  const unregisterCircle = useCallback((id: string) => {
    setCirclesState((prev) => prev.filter((c) => c.id !== id));
  }, []);

  const center = region ?? initialRegion;

  // Inject Leaflet CSS + overrides once
  useEffect(() => {
    if (!document.getElementById("leaflet-css")) {
      const link = document.createElement("link");
      link.id = "leaflet-css";
      link.rel = "stylesheet";
      link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
      document.head.appendChild(link);
    }

    if (!document.getElementById("leaflet-overrides")) {
      const style = document.createElement("style");
      style.id = "leaflet-overrides";
      style.textContent = `
        /* Reset Leaflet z-index so sibling overlays (search bar, FABs) render above the map */
        .leaflet-container { z-index: 0 !important; }

        /* Custom brutalist popup styling */
        .leaflet-popup-content-wrapper {
          background: #0a0a0a !important;
          border: 1px solid #e5e5e5 !important;
          border-radius: 0 !important;
          box-shadow: 4px 4px 0 #e5e5e5 !important;
          padding: 0 !important;
          color: #e5e5e5 !important;
        }
        .leaflet-popup-content {
          margin: 0 !important;
          font-family: 'Menlo', 'Courier New', monospace !important;
          font-size: 12px !important;
          min-width: 200px !important;
        }
        .leaflet-popup-tip {
          background: #0a0a0a !important;
          border: 1px solid #e5e5e5 !important;
          box-shadow: none !important;
        }
        .leaflet-popup-close-button {
          color: #e5e5e5 !important;
          font-size: 18px !important;
          top: 6px !important;
          right: 8px !important;
        }
        .leaflet-popup-close-button:hover {
          color: #ffffff !important;
        }
      `;
      document.head.appendChild(style);
    }
  }, []);

  // Initialise Leaflet map
  useEffect(() => {
    if (!divRef.current || leafletMapRef.current) return;

    import("leaflet").then((L: any) => {
      if (!divRef.current || leafletMapRef.current) return;

      // Fix default icon paths broken by bundlers
      delete L.Icon.Default.prototype._getIconUrl;
      L.Icon.Default.mergeOptions({
        iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
        iconRetinaUrl:
          "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
        shadowUrl:
          "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
      });

      leafletRef.current = L;

      const map = L.map(divRef.current, {
        center: center
          ? [center.latitude, center.longitude]
          : [DEFAULT_MAP_REGION.latitude, DEFAULT_MAP_REGION.longitude],
        zoom: 14,
        zoomControl: true,
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        maxZoom: 19,
      }).addTo(map);

      leafletMapRef.current = map;
      setMapReady(true);
    });

    return () => {
      if (leafletMapRef.current) {
        leafletMapRef.current.remove();
        leafletMapRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pan map when region prop changes
  useEffect(() => {
    if (!mapReady || !leafletMapRef.current || !center) return;
    leafletMapRef.current.setView(
      [center.latitude, center.longitude],
      undefined,
      { animate: true },
    );
  }, [center?.latitude, center?.longitude, mapReady]);

  // Sync markers
  useEffect(() => {
    const L = leafletRef.current;
    const map = leafletMapRef.current;
    if (!mapReady || !L || !map) return;

    // Remove stale markers
    markersRef.current.forEach((m) => m.remove());
    markersRef.current.clear();

    // Add current markers
    markersState.forEach((data) => {
      const marker = L.marker([
        data.coordinate.latitude,
        data.coordinate.longitude,
      ]).addTo(map);

      // Parse description into type + price parts
      const descParts = (data.description ?? "")
        .split("•")
        .map((s: string) => s.trim());
      const locType = descParts[0] || "";
      const locPrice = descParts[1] || "";

      const popupContent = document.createElement("div");
      popupContent.style.cssText =
        "padding:14px;font-family:Menlo,Courier New,monospace;";

      // Name
      const nameEl = document.createElement("div");
      nameEl.textContent = data.title ?? "";
      nameEl.style.cssText =
        "font-size:13px;font-weight:900;text-transform:uppercase;letter-spacing:1px;color:#e5e5e5;margin-bottom:8px;padding-right:16px;";
      popupContent.appendChild(nameEl);

      // Tags row (type + price)
      if (locType || locPrice) {
        const tagsRow = document.createElement("div");
        tagsRow.style.cssText =
          "display:flex;align-items:center;gap:8px;margin-bottom:12px;";

        if (locType) {
          const typeTag = document.createElement("span");
          typeTag.textContent = locType.toUpperCase();
          typeTag.style.cssText =
            "font-size:9px;letter-spacing:1px;border:1px solid #e5e5e5;padding:2px 6px;color:#e5e5e5;";
          tagsRow.appendChild(typeTag);
        }
        if (locPrice) {
          const priceTag = document.createElement("span");
          priceTag.textContent = locPrice;
          priceTag.style.cssText = "font-size:10px;color:#a3a3a3;";
          tagsRow.appendChild(priceTag);
        }
        popupContent.appendChild(tagsRow);
      }

      // MEAL COMBOS button
      if (data.onPress) {
        const btn = document.createElement("button");
        btn.innerHTML = "&#9733; MEAL COMBOS";
        btn.style.cssText =
          "width:100%;padding:10px;border:1px solid #e5e5e5;background:#e5e5e5;color:#0a0a0a;font-family:Menlo,Courier New,monospace;font-size:10px;font-weight:900;letter-spacing:2px;cursor:pointer;text-transform:uppercase;transition:opacity 0.15s;";
        btn.onmouseenter = () => {
          btn.style.opacity = "0.85";
        };
        btn.onmouseleave = () => {
          btn.style.opacity = "1";
        };
        btn.onclick = (e) => {
          e.stopPropagation();
          marker.closePopup();
          data.onPress?.();
        };
        popupContent.appendChild(btn);
      }

      marker.bindPopup(popupContent, {
        minWidth: 200,
        maxWidth: 280,
        autoClose: true,
        closeOnClick: true,
      });

      if (data.onPress) {
        marker.on("dblclick", (e: any) => {
          e.originalEvent?.preventDefault?.();
          e.originalEvent?.stopPropagation?.();
          marker.closePopup();
          data.onPress?.();
        });
      }
      markersRef.current.set(data.id, marker);
    });
  }, [markersState, mapReady]);

  useEffect(() => {
    const L = leafletRef.current;
    const map = leafletMapRef.current;
    if (!mapReady || !L || !map) return;

    circlesRef.current.forEach((circle) => circle.remove());
    circlesRef.current.clear();

    circlesState.forEach((data) => {
      const circle = L.circle([data.center.latitude, data.center.longitude], {
        radius: data.radius,
        fillColor: data.fillColor ?? "#f59e0b",
        fillOpacity: 0.18,
        color: data.strokeColor ?? data.fillColor ?? "#f59e0b",
        weight: data.strokeWidth ?? 1,
      }).addTo(map);
      circlesRef.current.set(data.id, circle);
    });
  }, [circlesState, mapReady]);

  // User location blue dot + radius circle
  const userLayersRef = useRef<any[]>([]);
  useEffect(() => {
    const L = leafletRef.current;
    const map = leafletMapRef.current;
    if (!mapReady || !L || !map) return;

    // Clear previous user layers
    userLayersRef.current.forEach((layer) => map.removeLayer(layer));
    userLayersRef.current = [];

    if (!userLocation) return;

    // Blue dot for user position
    const dot = L.circleMarker(
      [userLocation.latitude, userLocation.longitude],
      {
        radius: 8,
        fillColor: "#4285F4",
        fillOpacity: 1,
        color: "#ffffff",
        weight: 3,
      },
    ).addTo(map);
    dot.bindTooltip("You are here", { direction: "top", offset: [0, -10] });
    userLayersRef.current.push(dot);

    // Radius circle
    if (radiusMeters && radiusMeters > 0) {
      const circle = L.circle([userLocation.latitude, userLocation.longitude], {
        radius: radiusMeters,
        fillColor: "#4285F4",
        fillOpacity: 0.08,
        color: "#4285F4",
        weight: 2,
        dashArray: "6 4",
      }).addTo(map);
      userLayersRef.current.push(circle);
    }
  }, [userLocation?.latitude, userLocation?.longitude, radiusMeters, mapReady]);

  // Flatten RN-style `style` prop to a CSS object
  const flatStyle: React.CSSProperties = {};
  const s = Array.isArray(style) ? Object.assign({}, ...style) : (style ?? {});
  if (s.flex) flatStyle.flex = s.flex;
  if (s.width !== undefined) flatStyle.width = s.width;
  if (s.height !== undefined) flatStyle.height = s.height;

  return (
    <MapContext.Provider
      value={{
        registerMarker,
        unregisterMarker,
        registerCircle,
        unregisterCircle,
      }}
    >
      <div
        style={{
          ...flatStyle,
          display: "flex",
          flexDirection: "column",
          minHeight: 0,
          position: "relative",
        }}
      >
        <div ref={divRef} style={{ flex: 1, width: "100%", minHeight: 0 }} />
      </div>
      {children}
    </MapContext.Provider>
  );
}

export type { Region, MapViewProps as MapPressEvent };
type MapViewProps = Parameters<typeof MapView>[0];
