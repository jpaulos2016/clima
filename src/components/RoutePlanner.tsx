import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  BookmarkPlus,
  Loader2,
  MapPin,
  Route,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react';
import type {
  CityLocation,
  RiderLevel,
  RouteSamplePoint,
  RouteWaypoint,
  RouteWeatherAnalysisPayload,
  SavedRoute,
  TerrainType,
} from '../types';
import { buildDemoLoopAroundCity, computeRouteDistanceKm } from '../utils/gpx';
import { parseRouteFile } from '../utils/fit';

interface RoutePlannerProps {
  centerCity: CityLocation;
  waypoints: RouteWaypoint[];
  onChangeWaypoints: (pts: RouteWaypoint[]) => void;
  routeName: string;
  onChangeRouteName: (name: string) => void;
  terrain: TerrainType;
  onChangeTerrain: (t: TerrainType) => void;
  durationHours: number;
  onChangeDurationHours: (h: number) => void;
  departureLocal: string;
  onChangeDepartureLocal: (isoLocal: string) => void;
  riderLevel: RiderLevel;
  onChangeRiderLevel: (lvl: RiderLevel) => void;
  routeWeather: RouteWeatherAnalysisPayload | null;
  loadingRouteWeather: boolean;
  onFetchRouteWeather: () => void;
  onRunAiAnalysis: () => void;
  analyzingAi: boolean;
  savedRoutes: SavedRoute[];
  onSaveRoute: () => void;
  onLoadSavedRoute: (route: SavedRoute) => void;
  onDeleteSavedRoute: (id: string) => void;
  onRouteImported?: (name: string, pts: RouteWaypoint[], format: 'FIT' | 'GPX') => void;
  error: string | null;
}

const TERRAIN_OPTIONS: Array<{ value: TerrainType; label: string }> = [
  { value: 'estradão', label: 'Estradão de terra' },
  { value: 'singletrack', label: 'Singletrack técnico' },
  { value: 'cascalho', label: 'Cascalho / cascalhão' },
  { value: 'misto', label: 'Misto (asfalto + terra)' },
  { value: 'mata_fechada', label: 'Trilha em mata fechada' },
];

const LEVEL_OPTIONS: Array<{ value: RiderLevel; label: string }> = [
  { value: 'iniciante', label: 'Iniciante' },
  { value: 'intermediario', label: 'Intermediário' },
  { value: 'avancado', label: 'Avançado' },
];

function ElevationWeatherChart({ samples }: { samples: RouteSamplePoint[] }) {
  if (samples.length < 2) return null;

  const width = 920;
  const height = 210;
  const padL = 48;
  const padR = 46;
  const padT = 20;
  const padB = 34;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const maxKm = Math.max(0.5, samples[samples.length - 1].km);
  const elevs = samples.map((s) => s.elevation);
  const minE = Math.floor(Math.min(...elevs) - 25);
  const maxE = Math.ceil(Math.max(...elevs) + 25);
  const maxRain = Math.max(3, ...samples.map((s) => s.precipitation));

  const xAt = (km: number) => padL + (km / maxKm) * innerW;
  const yElev = (e: number) => padT + innerH - ((e - minE) / Math.max(10, maxE - minE)) * innerH;

  const linePath = samples
    .map((s, i) => `${i === 0 ? 'M' : 'L'} ${xAt(s.km).toFixed(1)} ${yElev(s.elevation).toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${xAt(samples[samples.length - 1].km).toFixed(1)} ${padT + innerH} L ${padL} ${padT + innerH} Z`;

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full min-w-[600px] h-auto"
        role="img"
        aria-label="Perfil altimétrico e risco de chuva ao longo da rota"
      >
        {[0, 0.5, 1].map((frac) => {
          const y = padT + innerH * frac;
          const label = `${Math.round(maxE - frac * (maxE - minE))} m`;
          return (
            <g key={frac}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#E4EBE8" strokeWidth="1" />
              <text x={padL - 8} y={y + 4} textAnchor="end" fill="#5B706C" fontSize="11" className="font-mono">
                {label}
              </text>
            </g>
          );
        })}

        <path d={areaPath} fill="#0F766E" opacity="0.12" />

        {samples.map((s) => {
          const barH = Math.max(s.precipitation > 0 ? 4 : 0, (s.precipitation / maxRain) * innerH * 0.75);
          if (barH <= 0) return null;
          return (
            <rect
              key={`rain-${s.index}`}
              x={xAt(s.km) - 6}
              y={padT + innerH - barH}
              width="12"
              height={barH}
              rx="2"
              fill="#0284C7"
              opacity="0.35"
            />
          );
        })}

        <path d={linePath} fill="none" stroke="#0E1D1B" strokeWidth="2.4" strokeLinejoin="round" />

        {samples.map((s) => {
          const color =
            s.segmentRisk === 'alto' ? '#DC2626' : s.segmentRisk === 'moderado' ? '#D97706' : '#16A34A';
          return (
            <g key={`pt-${s.index}`}>
              <circle cx={xAt(s.km)} cy={yElev(s.elevation)} r="5" fill={color} stroke="#FFFFFF" strokeWidth="2" />
              <text x={xAt(s.km)} y={height - 10} textAnchor="middle" fill="#4C615D" fontSize="10" className="font-mono">
                {s.km} km
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function RoutePlanner({
  centerCity,
  waypoints,
  onChangeWaypoints,
  routeName,
  onChangeRouteName,
  terrain,
  onChangeTerrain,
  durationHours,
  onChangeDurationHours,
  departureLocal,
  onChangeDepartureLocal,
  riderLevel,
  onChangeRiderLevel,
  routeWeather,
  loadingRouteWeather,
  onFetchRouteWeather,
  onRunAiAnalysis,
  analyzingAi,
  savedRoutes,
  onSaveRoute,
  onLoadSavedRoute,
  onDeleteSavedRoute,
  onRouteImported,
  error,
}: RoutePlannerProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const waypointsRef = useRef<RouteWaypoint[]>(waypoints);
  const onChangeWaypointsRef = useRef(onChangeWaypoints);

  const [mapStyle, setMapStyle] = useState<'topo' | 'osm'>('topo');
  const [gpxMessage, setGpxMessage] = useState<string | null>(null);
  const [snapping, setSnapping] = useState(false);
  const [draggingFile, setDraggingFile] = useState(false);

  waypointsRef.current = waypoints;
  onChangeWaypointsRef.current = onChangeWaypoints;

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [centerCity.latitude, centerCity.longitude],
      zoom: 12,
      zoomControl: true,
    });

    const layer = L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
      maxZoom: 17,
      attribution: '© OpenTopoMap · © OpenStreetMap',
    }).addTo(map);

    const group = L.layerGroup().addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      const next = [
        ...waypointsRef.current,
        {
          lat: Number(e.latlng.lat.toFixed(5)),
          lng: Number(e.latlng.lng.toFixed(5)),
        },
      ];
      onChangeWaypointsRef.current(next);
    });

    mapRef.current = map;
    tileLayerRef.current = layer;
    layerGroupRef.current = group;

    const resizeTimer = setTimeout(() => map.invalidateSize(), 150);

    return () => {
      clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  // Re-center map when user switches base city and has no custom route or very few points
  useEffect(() => {
    if (!mapRef.current) return;
    if (waypoints.length === 0) {
      mapRef.current.setView([centerCity.latitude, centerCity.longitude], 12);
    }
  }, [centerCity.latitude, centerCity.longitude]);

  // Switch tile layer between OpenTopoMap (contours) and standard OpenStreetMap
  useEffect(() => {
    if (!mapRef.current || !tileLayerRef.current) return;
    mapRef.current.removeLayer(tileLayerRef.current);
    const url =
      mapStyle === 'topo'
        ? 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png'
        : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
    const attribution =
      mapStyle === 'topo'
        ? '© OpenTopoMap · © OpenStreetMap'
        : '© OpenStreetMap contributors';
    tileLayerRef.current = L.tileLayer(url, { maxZoom: mapStyle === 'topo' ? 17 : 19, attribution }).addTo(
      mapRef.current,
    );
  }, [mapStyle]);

  // Render polyline and numbered waypoint markers (strictly numeric safe strings)
  useEffect(() => {
    const group = layerGroupRef.current;
    const map = mapRef.current;
    if (!group || !map) return;

    group.clearLayers();
    if (waypoints.length === 0) return;

    const latLngs: L.LatLngExpression[] = waypoints.map((w) => [w.lat, w.lng]);
    if (latLngs.length >= 2) {
      L.polyline(latLngs, {
        color: '#0F766E',
        weight: 4,
        opacity: 0.9,
      }).addTo(group);
    }

    // Draw markers for start, end, and sparse intermediate points (or sample risk markers when loaded)
    if (routeWeather && routeWeather.samples.length > 0) {
      for (const s of routeWeather.samples) {
        const bg =
          s.segmentRisk === 'alto' ? '#DC2626' : s.segmentRisk === 'moderado' ? '#D97706' : '#15803D';
        const icon = L.divIcon({
          className: '',
          html: `<div style="width:24px;height:24px;border-radius:9999px;background:${bg};color:#fff;font-size:10px;font-weight:700;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.28);font-family:JetBrains Mono,monospace;">${Math.round(s.km)}</div>`,
          iconSize: [24, 24],
          iconAnchor: [12, 12],
        });
        L.marker([s.lat, s.lng], { icon })
          .bindTooltip(`${s.km} km · ${s.etaLabel} · ${s.temperature}°C · ${s.precipitation} mm/h`, {
            direction: 'top',
          })
          .addTo(group);
      }
    } else {
      const markerStep = waypoints.length > 16 ? Math.ceil(waypoints.length / 10) : 1;
      waypoints.forEach((w, idx) => {
        const isFirst = idx === 0;
        const isLast = idx === waypoints.length - 1;
        if (!isFirst && !isLast && idx % markerStep !== 0) return;
        const bg = isFirst ? '#15803D' : isLast ? '#0E1D1B' : '#0F766E';
        const numText = isFirst ? 'A' : isLast && waypoints.length > 1 ? 'B' : String(idx + 1);
        const icon = L.divIcon({
          className: '',
          html: `<div style="width:24px;height:24px;border-radius:9999px;background:${bg};color:#fff;font-size:11px;font-weight:700;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 2px 5px rgba(0,0,0,0.28);">${numText}</div>`,
          iconSize: [24, 24],
          iconAnchor: [12, 12],
        });
        L.marker([w.lat, w.lng], { icon }).addTo(group);
      });
    }

    if (waypoints.length >= 2) {
      const bounds = L.latLngBounds(latLngs);
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 14 });
    }
  }, [waypoints, routeWeather]);

  const processRouteFile = async (file: File) => {
    setGpxMessage(null);
    try {
      const parsed = await parseRouteFile(file);
      if (onRouteImported) {
        onRouteImported(parsed.name, parsed.waypoints, parsed.format);
      } else {
        onChangeRouteName(parsed.name);
        onChangeWaypoints(parsed.waypoints);
      }
      setGpxMessage(`${parsed.format} carregado: ${parsed.name} (${parsed.waypoints.length} pontos).`);
    } catch (err) {
      setGpxMessage(err instanceof Error ? err.message : 'Erro ao ler arquivo .FIT ou .GPX.');
    }
  };

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processRouteFile(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    await processRouteFile(file);
  };

  const handleSnapToCycling = async () => {
    if (waypoints.length < 2 || waypoints.length > 15) return;
    setSnapping(true);
    setGpxMessage(null);
    try {
      const res = await fetch('/api/route/snap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ waypoints }),
      });
      if (!res.ok) throw new Error('Falha ao ajustar rota pelas vias cicláveis.');
      const data = (await res.json()) as { waypoints?: RouteWaypoint[] };
      if (data.waypoints && data.waypoints.length >= 2) {
        onChangeWaypoints(data.waypoints);
        setGpxMessage(`Rota ajustada por vias e estradas (${data.waypoints.length} pontos).`);
      }
    } catch (err) {
      setGpxMessage(err instanceof Error ? err.message : 'Não foi possível ajustar o traçado.');
    } finally {
      setSnapping(false);
    }
  };

  const approxDistanceKm = computeRouteDistanceKm(waypoints);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#0E1D1B]">
            Planejar rota de MTB
          </h2>
          <p className="text-sm text-[#4C615D] mt-1 max-w-2xl">
            Envie um arquivo <span className="font-mono font-medium text-[#0E1D1B]">.FIT</span> ou <span className="font-mono font-medium text-[#0E1D1B]">.GPX</span> (Garmin, Strava, Wikiloc, IGPSport, Wahoo), clique no mapa topográfico ou gere um circuito em {centerCity.name}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".fit,.gpx,.xml,application/gpx+xml,application/octet-stream"
            onChange={handleFileInputChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E1D1B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1B3330] transition-colors whitespace-nowrap"
          >
            <Upload size={14} />
            Enviar .FIT ou .GPX
          </button>
          <button
            type="button"
            onClick={() => {
              onChangeRouteName(`Circuito ${centerCity.name}`);
              onChangeWaypoints(buildDemoLoopAroundCity(centerCity.latitude, centerCity.longitude));
              setGpxMessage(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D1DCD8] bg-white px-3 py-2 text-xs font-medium text-[#0E1D1B] hover:bg-[#F7F9F8] transition-colors whitespace-nowrap"
          >
            <Route size={14} />
            Circuito exemplo
          </button>
        </div>
      </div>

      {/* Compact Drag-and-Drop Strip for .FIT / .GPX */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDraggingFile(true);
        }}
        onDragLeave={() => setDraggingFile(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed px-5 py-3.5 cursor-pointer transition-colors ${
          draggingFile
            ? 'border-[#0F766E] bg-[#EFF7F5]'
            : 'border-[#B8CAC4] bg-white hover:border-[#0F766E] hover:bg-[#F8FBFA]'
        }`}
      >
        <div className="flex items-center gap-3 text-sm">
          <Upload size={18} className="shrink-0 text-[#0F766E]" />
          <span className="text-[#0E1D1B] font-medium">
            Arraste seu arquivo <span className="font-mono">.FIT</span> ou <span className="font-mono">.GPX</span> aqui para carregar a rota e buscar o clima automaticamente
          </span>
        </div>
        <span className="text-xs text-[#5B706C] font-mono">
          {gpxMessage ?? 'Garmin · Wahoo · Strava · Wikiloc'}
        </span>
      </div>

      {/* Main Split: Topographic Map + Route Controls */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-8 flex flex-col rounded-xl border border-[#D1DCD8] bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4EBE8] px-4 py-3 bg-[#F8FAF9]">
            <div className="flex items-center gap-1 rounded-lg bg-[#E9EFED] p-0.5">
              <button
                type="button"
                onClick={() => setMapStyle('topo')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  mapStyle === 'topo' ? 'bg-white text-[#0E1D1B] shadow-xs' : 'text-[#4C615D]'
                }`}
              >
                Relevo (OpenTopoMap)
              </button>
              <button
                type="button"
                onClick={() => setMapStyle('osm')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  mapStyle === 'osm' ? 'bg-white text-[#0E1D1B] shadow-xs' : 'text-[#4C615D]'
                }`}
              >
                Ruas (OSM)
              </button>
            </div>

            <div className="flex items-center gap-2">
              {waypoints.length >= 2 && waypoints.length <= 15 && (
                <button
                  type="button"
                  onClick={handleSnapToCycling}
                  disabled={snapping}
                  className="inline-flex items-center gap-1 rounded-md border border-[#D1DCD8] bg-white px-2.5 py-1 text-xs font-medium text-[#0E1D1B] hover:bg-[#F4F6F5] disabled:opacity-60 whitespace-nowrap"
                >
                  {snapping ? <Loader2 size={12} className="animate-spin" /> : <MapPin size={12} />}
                  Ajustar por vias
                </button>
              )}
              <button
                type="button"
                onClick={() => onChangeWaypoints(waypoints.slice(0, -1))}
                disabled={waypoints.length === 0}
                title="Desfazer último ponto"
                className="inline-flex items-center gap-1 rounded-md border border-[#D1DCD8] bg-white px-2.5 py-1 text-xs font-medium text-[#0E1D1B] hover:bg-[#F4F6F5] disabled:opacity-40 whitespace-nowrap"
              >
                <Undo2 size={12} />
                Desfazer
              </button>
              <button
                type="button"
                onClick={() => {
                  onChangeWaypoints([]);
                  setGpxMessage(null);
                }}
                disabled={waypoints.length === 0}
                title="Limpar rota"
                className="inline-flex items-center gap-1 rounded-md border border-[#D1DCD8] bg-white px-2.5 py-1 text-xs font-medium text-[#B91C1C] hover:bg-[#FEF2F2] disabled:opacity-40 whitespace-nowrap"
              >
                <Trash2 size={12} />
                Limpar
              </button>
            </div>
          </div>

          <div ref={mapContainerRef} className="h-[460px] w-full flex-1" />

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E4EBE8] px-4 py-2.5 text-xs text-[#4C615D] bg-[#F8FAF9]">
            <span className="font-mono tabular-nums">
              {waypoints.length} ponto{waypoints.length === 1 ? '' : 's'} · aprox. {approxDistanceKm} km
            </span>
            <span>
              {gpxMessage ?? 'Dica: clique em sequência no mapa para desenhar o traçado do pedal.'}
            </span>
          </div>
        </div>

        {/* Route Parameters Form */}
        <div className="lg:col-span-4 rounded-xl border border-[#D1DCD8] bg-white p-5 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#4C615D] mb-1.5" htmlFor="route-name">
                Nome da rota
              </label>
              <input
                id="route-name"
                type="text"
                value={routeName}
                onChange={(e) => onChangeRouteName(e.target.value)}
                placeholder="Ex: Pedra Grande via estradão"
                className="w-full rounded-lg border border-[#D1DCD8] bg-white px-3 py-2 text-sm text-[#0E1D1B] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/15"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4C615D] mb-1.5" htmlFor="route-terrain">
                Tipo de terreno predominante
              </label>
              <select
                id="route-terrain"
                value={terrain}
                onChange={(e) => onChangeTerrain(e.target.value as TerrainType)}
                className="w-full rounded-lg border border-[#D1DCD8] bg-white px-3 py-2 text-sm text-[#0E1D1B] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/15"
              >
                {TERRAIN_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#4C615D] mb-1.5" htmlFor="route-duration">
                  Duração (h)
                </label>
                <input
                  id="route-duration"
                  type="number"
                  min={0.5}
                  max={14}
                  step={0.5}
                  value={durationHours}
                  onChange={(e) => onChangeDurationHours(Math.max(0.5, Math.min(14, Number(e.target.value) || 2)))}
                  className="w-full rounded-lg border border-[#D1DCD8] bg-white px-3 py-2 text-sm font-mono tabular-nums text-[#0E1D1B] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/15"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#4C615D] mb-1.5" htmlFor="route-level">
                  Seu nível
                </label>
                <select
                  id="route-level"
                  value={riderLevel}
                  onChange={(e) => onChangeRiderLevel(e.target.value as RiderLevel)}
                  className="w-full rounded-lg border border-[#D1DCD8] bg-white px-3 py-2 text-sm text-[#0E1D1B] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/15"
                >
                  {LEVEL_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4C615D] mb-1.5" htmlFor="route-departure">
                Data e hora prevista de saída
              </label>
              <input
                id="route-departure"
                type="datetime-local"
                value={departureLocal}
                onChange={(e) => onChangeDepartureLocal(e.target.value)}
                className="w-full rounded-lg border border-[#D1DCD8] bg-white px-3 py-2 text-sm font-mono tabular-nums text-[#0E1D1B] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/15"
              />
            </div>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-[#E4EBE8]">
            {error && <p className="text-xs text-[#B91C1C]">{error}</p>}

            <button
              type="button"
              onClick={onFetchRouteWeather}
              disabled={waypoints.length < 2 || loadingRouteWeather}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-[#0F766E] bg-white px-4 py-2.5 text-sm font-semibold text-[#0F766E] hover:bg-[#F0F7F5] transition-colors disabled:opacity-50"
            >
              {loadingRouteWeather ? <Loader2 size={16} className="animate-spin" /> : <Route size={16} />}
              Consultar clima do traçado
            </button>

            <button
              type="button"
              onClick={onRunAiAnalysis}
              disabled={waypoints.length < 2 || analyzingAi || loadingRouteWeather}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#115E59] transition-colors disabled:opacity-50"
            >
              {analyzingAi ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
              Analisar rota com IA
            </button>

            <button
              type="button"
              onClick={onSaveRoute}
              disabled={waypoints.length < 2}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium text-[#4C615D] hover:text-[#0E1D1B] transition-colors disabled:opacity-40"
            >
              <BookmarkPlus size={14} />
              Salvar esta rota no navegador
            </button>
          </div>
        </div>
      </div>

      {/* Elevation & Segment Weather Table */}
      {routeWeather && (
        <section className="rounded-xl border border-[#D1DCD8] bg-white p-6 space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-[#E4EBE8] pb-4">
            <div>
              <h3 className="font-display text-xl font-semibold text-[#0E1D1B]">
                Perfil altimétrico e clima por trecho
              </h3>
              <p className="text-xs text-[#5B706C] mt-0.5 font-mono tabular-nums">
                {routeWeather.totalDistanceKm} km · D+ {routeWeather.elevationGainM} m · D- {routeWeather.elevationLossM} m · Alt. {routeWeather.minElevationM}–{routeWeather.maxElevationM} m · Operadora {routeWeather.operatorName}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-[#4C615D] font-mono tabular-nums">
              {routeWeather.operatorSummaries.map((op) => (
                <span key={op.operator}>
                  <strong className="text-[#0E1D1B]">{op.operatorName}:</strong> {op.totalRouteRainMm} mm · {op.maxWindGustKmh} km/h
                </span>
              ))}
            </div>
          </div>

          <ElevationWeatherChart samples={routeWeather.samples} />

          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-[#D1DCD8] text-left text-xs font-medium text-[#5B706C]">
                  <th className="py-2.5 pr-3">Trecho</th>
                  <th className="py-2.5 px-3 text-right">Hora est.</th>
                  <th className="py-2.5 px-3 text-right">Alt.</th>
                  <th className="py-2.5 px-3 text-right">Temp.</th>
                  <th className="py-2.5 px-3 text-right">Chuva (h)</th>
                  <th className="py-2.5 px-3 text-right">Chuva 48h</th>
                  <th className="py-2.5 px-3 text-right">Rajada</th>
                  <th className="py-2.5 pl-3">Risco</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF1F0]">
                {routeWeather.samples.map((s) => (
                  <tr key={s.index} className="hover:bg-[#F7F9F8]">
                    <td className="py-2.5 pr-3 font-mono tabular-nums font-medium text-[#0E1D1B]">
                      km {s.km}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#4C615D]">
                      {s.etaLabel}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#0E1D1B]">
                      {s.elevation} m
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#0E1D1B]">
                      {s.temperature}°C
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#0F766E]">
                      {s.precipitation} mm · {s.precipitationProbability}%
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#4C615D]">
                      {s.rainPast48hMm} mm
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#0E1D1B]">
                      {s.windGusts} km/h
                    </td>
                    <td className="py-2.5 pl-3 text-xs font-medium">
                      <span
                        className={
                          s.segmentRisk === 'alto'
                            ? 'text-[#B91C1C]'
                            : s.segmentRisk === 'moderado'
                              ? 'text-[#B45309]'
                              : 'text-[#15803D]'
                        }
                      >
                        {s.segmentRisk === 'alto' ? 'Alto' : s.segmentRisk === 'moderado' ? 'Moderado' : 'Baixo'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Saved Routes List */}
      {savedRoutes.length > 0 && (
        <section className="rounded-xl border border-[#D1DCD8] bg-white p-6">
          <h3 className="font-display text-lg font-semibold text-[#0E1D1B] mb-3">
            Rotas salvas neste navegador
          </h3>
          <div className="divide-y divide-[#EDF1F0]">
            {savedRoutes.map((sr) => (
              <div key={sr.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-medium text-[#0E1D1B]">{sr.name}</p>
                  <p className="text-xs text-[#5B706C] font-mono tabular-nums">
                    {sr.cityName} · {sr.distanceKm} km · {sr.terrain} · {sr.durationHours}h
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onLoadSavedRoute(sr)}
                    className="text-xs font-semibold text-[#0F766E] hover:text-[#115E59]"
                  >
                    Carregar
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSavedRoute(sr.id)}
                    className="text-xs text-[#B91C1C] hover:underline"
                  >
                    Remover
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
