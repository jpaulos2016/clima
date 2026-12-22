import type { RouteWaypoint } from '../types';

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function computeRouteDistanceKm(waypoints: RouteWaypoint[]): number {
  let total = 0;
  for (let i = 1; i < waypoints.length; i++) {
    total += haversineKm(waypoints[i - 1].lat, waypoints[i - 1].lng, waypoints[i].lat, waypoints[i].lng);
  }
  return Math.round(total * 10) / 10;
}

export function parseGpxFile(xmlText: string): { name: string; waypoints: RouteWaypoint[] } {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  const parseError = doc.querySelector('parsererror');
  if (parseError) {
    throw new Error('Arquivo GPX inválido ou corrompido.');
  }

  const nameEl = doc.querySelector('trk > name') ?? doc.querySelector('rte > name') ?? doc.querySelector('metadata > name');
  const name = nameEl?.textContent?.trim() || 'Trilha importada (GPX)';

  let nodes = Array.from(doc.querySelectorAll('trkpt'));
  if (nodes.length < 2) {
    nodes = Array.from(doc.querySelectorAll('rtept'));
  }
  if (nodes.length < 2) {
    nodes = Array.from(doc.querySelectorAll('wpt'));
  }
  if (nodes.length < 2) {
    throw new Error('O arquivo GPX precisa conter pelo menos 2 pontos de traçado.');
  }

  const rawPoints: RouteWaypoint[] = [];
  for (const el of nodes) {
    const lat = Number(el.getAttribute('lat'));
    const lng = Number(el.getAttribute('lon'));
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      continue;
    }
    const eleText = el.querySelector('ele')?.textContent;
    const ele = eleText ? Number(eleText) : undefined;
    rawPoints.push({
      lat,
      lng,
      elevation: ele !== undefined && Number.isFinite(ele) ? ele : undefined,
    });
  }

  if (rawPoints.length < 2) {
    throw new Error('Não foi possível ler coordenadas válidas neste arquivo GPX.');
  }

  // Decimate huge GPX tracks cleanly while keeping start and end points intact.
  const maxPoints = 120;
  if (rawPoints.length <= maxPoints) {
    return { name, waypoints: rawPoints };
  }
  const step = (rawPoints.length - 1) / (maxPoints - 1);
  const decimated: RouteWaypoint[] = [];
  for (let i = 0; i < maxPoints; i++) {
    decimated.push(rawPoints[Math.round(i * step)]);
  }
  return { name, waypoints: decimated };
}

export function buildDemoLoopAroundCity(lat: number, lng: number): RouteWaypoint[] {
  // Generates a realistic ~18km MTB ridge loop around the selected city center for immediate exploration.
  const offsets: Array<[number, number, string]> = [
    [0.0, 0.0, 'Largada'],
    [0.028, 0.024, 'Subida da encosta'],
    [0.056, 0.012, 'Crista alta'],
    [0.068, -0.025, 'Mirante'],
    [0.036, -0.052, 'Descida técnica'],
    [0.008, -0.032, 'Estradão de retorno'],
    [0.0, 0.0, 'Chegada'],
  ];
  return offsets.map(([dLat, dLng, label]) => ({
    lat: Number((lat + dLat).toFixed(5)),
    lng: Number((lng + dLng).toFixed(5)),
    label,
  }));
}

export function formatHourShort(iso: string): string {
  const match = iso.match(/T(\d{2}:\d{2})/);
  if (match) return match[1];
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

export function formatDateShort(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });
}
