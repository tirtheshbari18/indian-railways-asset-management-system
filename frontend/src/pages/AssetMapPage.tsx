import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { MapContainer, TileLayer, CircleMarker, Popup } from "react-leaflet";
import { Info } from "lucide-react";
import { api } from "../api/endpoints";
import type { Asset, LocationItem } from "../api/types";
import { StatusBadge } from "../components/StatusBadge";

const CONDITION_COLOR: Record<string, string> = {
  EXCELLENT: "#059669",
  GOOD: "#0d9488",
  FAIR: "#d97706",
  POOR: "#ea580c",
  CRITICAL: "#dc2626",
};

export const AssetMapPage: React.FC = () => {
  const [locations, setLocations] = useState<LocationItem[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.listLocations(), api.listAssets({ page_size: 200 })])
      .then(([locs, res]) => {
        setLocations(locs);
        setAssets(res.items);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load map data."))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="h-96 rounded-xl bg-white border border-slate-200 animate-pulse" />;
  }
  if (error) {
    return <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-800">{error}</div>;
  }

  const mappableLocations = locations.filter((l) => l.latitude !== null && l.longitude !== null);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Infrastructure Corridor Map</h2>
          <p className="text-xs text-slate-500">
            OpenStreetMap view of synthetic demo stations, depots, bridges, and registered assets.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-[11px]">
          {Object.entries(CONDITION_COLOR).map(([cond, color]) => (
            <span key={cond} className="inline-flex items-center gap-1 rounded-full bg-white border border-slate-200 px-2.5 py-1">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
              {cond}
            </span>
          ))}
        </div>
      </div>

      <div className="rounded-lg border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs text-sky-900 flex items-center gap-2">
        <Info className="h-4 w-4 text-sky-700 shrink-0" />
        <span>
          Markers represent <strong>synthetic demonstration coordinates</strong> (`is_synthetic_demo=true`).
          Click any node to inspect assets stationed at that location.
        </span>
      </div>

      <div className="h-[520px] rounded-xl overflow-hidden border border-slate-200 shadow-sm bg-white">
        <MapContainer center={[21.1458, 79.0882]} zoom={5} className="h-full w-full">
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          {mappableLocations.map((loc) => {
            const locAssets = assets.filter((a) => a.location_id === loc.id);
            const worstColor = locAssets.some((a) => a.condition === "CRITICAL")
              ? CONDITION_COLOR.CRITICAL
              : locAssets.some((a) => a.condition === "POOR")
                ? CONDITION_COLOR.POOR
                : locAssets.some((a) => a.condition === "FAIR")
                  ? CONDITION_COLOR.FAIR
                  : CONDITION_COLOR.GOOD;

            return (
              <CircleMarker
                key={loc.id}
                center={[loc.latitude as number, loc.longitude as number]}
                radius={10 + Math.min(locAssets.length * 2, 10)}
                pathOptions={{
                  color: "#0F2942",
                  weight: 2,
                  fillColor: worstColor,
                  fillOpacity: 0.85,
                }}
              >
                <Popup>
                  <div className="min-w-[220px] text-xs space-y-2">
                    <div>
                      <div className="font-bold text-slate-900">{loc.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {loc.code} • {loc.km_chainage || loc.location_type}
                      </div>
                    </div>
                    <div className="border-t border-slate-200 pt-1.5 space-y-1.5">
                      {locAssets.length === 0 ? (
                        <p className="text-slate-500">No assets registered here.</p>
                      ) : (
                        locAssets.map((a) => (
                          <div key={a.id} className="flex items-center justify-between gap-2">
                            <Link
                              to={`/assets/${a.id}`}
                              className="font-medium text-rail-steel hover:underline truncate max-w-[145px]"
                            >
                              {a.asset_code}
                            </Link>
                            <StatusBadge value={a.condition} />
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </Popup>
              </CircleMarker>
            );
          })}
        </MapContainer>
      </div>
    </div>
  );
};
