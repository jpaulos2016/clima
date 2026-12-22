import type {
  CityLocation,
  CityWeatherPayload,
  DailySummary,
  HourlyPoint,
  OperatorComparisonItem,
  OperatorInfo,
  RouteSamplePoint,
  RouteWaypoint,
  RouteWeatherAnalysisPayload,
  SoilCondition,
  TerrainType,
  TrailStatus,
  WeatherOperator,
} from '../src/types';

export const WEATHER_OPERATORS: OperatorInfo[] = [
  {
    id: 'ecmwf_ifs025',
    name: 'ECMWF IFS',
    agency: 'Centro Europeu (ECMWF)',
    region: 'Global 0.25°',
    description: 'Referência global para previsão de chuva acumulada, frentes frias e vento em serras.',
  },
  {
    id: 'gfs_seamless',
    name: 'GFS',
    agency: 'NOAA (EUA)',
    region: 'Global',
    description: 'Atualizações frequentes, forte em convecção tropical e tempestades rápidas de verão.',
  },
  {
    id: 'icon_seamless',
    name: 'ICON',
    agency: 'Serviço Alemão (DWD)',
    region: 'Global / Alta resolução',
    description: 'Boa sensibilidade para rajadas de vento e precipitação localizada em relevo acidentado.',
  },
];

export const OPERATOR_MAP = new Map<WeatherOperator, OperatorInfo>(
  WEATHER_OPERATORS.map((op) => [op.id, op]),
);

export const DEFAULT_CITY: CityLocation = {
  id: 'default-hortolandia',
  name: 'Hortolândia',
  admin1: 'São Paulo',
  country: 'Brasil',
  latitude: -22.8583,
  longitude: -47.22,
  elevation: 645,
  source: 'default',
};

const KNOWN_HORTOLANDIA_NEIGHBORS: CityLocation[] = [
  { id: 'nb-sumare', name: 'Sumaré', admin1: 'São Paulo', country: 'Brasil', latitude: -22.8219, longitude: -47.2669, distanceKm: 6, bearing: 'NO', source: 'default' },
  { id: 'nb-campinas', name: 'Campinas', admin1: 'São Paulo', country: 'Brasil', latitude: -22.9056, longitude: -47.0608, distanceKm: 17, bearing: 'L', source: 'default' },
  { id: 'nb-americana', name: 'Americana', admin1: 'São Paulo', country: 'Brasil', latitude: -22.7392, longitude: -47.3314, distanceKm: 17, bearing: 'NO', source: 'default' },
  { id: 'nb-piracicaba', name: 'Piracicaba', admin1: 'São Paulo', country: 'Brasil', latitude: -22.7253, longitude: -47.6492, distanceKm: 46, bearing: 'O', source: 'default' },
];

// Simple TTL in-memory cache so the Debian server and API respect upstream rate limits.
const cache = new Map<string, { expiresAt: number; value: unknown }>();

function getCache<T>(key: string): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.value as T;
}

function setCache(key: string, value: unknown, ttlMs: number): void {
  if (cache.size > 400) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(key, { expiresAt: Date.now() + ttlMs, value });
}

export function isValidOperator(value: unknown): value is WeatherOperator {
  return typeof value === 'string' && OPERATOR_MAP.has(value as WeatherOperator);
}

export function isValidLatLng(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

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

function bearingLabel(lat1: number, lon1: number, lat2: number, lon2: number): string {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const toDeg = (r: number) => (r * 180) / Math.PI;
  const y = Math.sin(toRad(lon2 - lon1)) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(toRad(lon2 - lon1));
  const deg = (toDeg(Math.atan2(y, x)) + 360) % 360;
  const dirs = ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'];
  return dirs[Math.round(deg / 45) % 8];
}

export function degreesToCardinal(deg: number): string {
  const dirs = ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'];
  return dirs[Math.round(((deg % 360) + 360) % 360 / 45) % 8];
}

export function wmoLabelPt(code: number | null | undefined): string {
  if (code == null || !Number.isFinite(code)) return 'Indisponível';
  switch (code) {
    case 0: return 'Céu limpo';
    case 1: return 'Predominantemente limpo';
    case 2: return 'Parcialmente nublado';
    case 3: return 'Nublado';
    case 45:
    case 48: return 'Neblina';
    case 51: return 'Garoa leve';
    case 53: return 'Garoa moderada';
    case 55: return 'Garoa forte';
    case 56:
    case 57: return 'Garoa congelante';
    case 61: return 'Chuva fraca';
    case 63: return 'Chuva moderada';
    case 65: return 'Chuva forte';
    case 66:
    case 67: return 'Chuva congelante';
    case 71:
    case 73:
    case 75:
    case 77: return 'Neve / granizo fino';
    case 80: return 'Pancadas fracas';
    case 81: return 'Pancadas moderadas';
    case 82: return 'Pancadas fortes';
    case 85:
    case 86: return 'Pancadas de neve';
    case 95: return 'Trovoada';
    case 96:
    case 99: return 'Trovoada com granizo';
    default: return 'Instável';
  }
}

function aqiLabelPt(aqi: number | null): string {
  if (aqi == null) return 'Indisponível';
  if (aqi <= 50) return 'Boa';
  if (aqi <= 100) return 'Moderada';
  if (aqi <= 150) return 'Sensível';
  if (aqi <= 200) return 'Ruim';
  return 'Muito ruim';
}

function computeSoilCondition(
  rainPast24hMm: number,
  rainPast48hMm: number,
  soilMoisture: number | null,
): SoilCondition {
  const mPct = soilMoisture != null ? Math.round(soilMoisture * 100) : null;
  // Combine recent accumulated precipitation with volumetric soil water content (0..0.5 m³/m³ typical).
  const moistureScore = (mPct != null ? (mPct / 45) * 40 : 0) + rainPast24hMm * 2.1 + rainPast48hMm * 0.9;

  if (moistureScore >= 42 || rainPast24hMm >= 22) {
    return {
      level: 'lama_pesada',
      label: 'Lama pesada',
      description: 'Solo encharcado em trilhas de terra e mata; risco alto de patinar, danificar o traçado e acumular barro.',
      rainPast24hMm: round1(rainPast24hMm),
      rainPast48hMm: round1(rainPast48hMm),
      soilMoisturePct: mPct,
    };
  }
  if (moistureScore >= 24 || rainPast24hMm >= 10) {
    return {
      level: 'lama_leve',
      label: 'Lama leve',
      description: 'Trechos de baixada e sombra estarão escorregadios; raízes e pedras molhadas exigem cautela.',
      rainPast24hMm: round1(rainPast24hMm),
      rainPast48hMm: round1(rainPast48hMm),
      soilMoisturePct: mPct,
    };
  }
  if (moistureScore >= 12 || rainPast48hMm >= 5) {
    return {
      level: 'umido',
      label: 'Úmido com poças',
      description: 'Boa compactação em estradões, mas atenção a poças isoladas e pedras úmidas em descidas técnicas.',
      rainPast24hMm: round1(rainPast24hMm),
      rainPast48hMm: round1(rainPast48hMm),
      soilMoisturePct: mPct,
    };
  }
  if (moistureScore >= 4 || rainPast48hMm >= 1) {
    return {
      level: 'firme',
      label: 'Firme (hero dirt)',
      description: 'Aderência excelente para MTB, pouca poeira e traçado rápido em quase todo o terreno.',
      rainPast24hMm: round1(rainPast24hMm),
      rainPast48hMm: round1(rainPast48hMm),
      soilMoisturePct: mPct,
    };
  }
  return {
    level: 'seco',
    label: 'Seco e solto',
    description: 'Solo seco; atenção a poeira em grupo, cascalho solto nas curvas e maior hidratação.',
    rainPast24hMm: round1(rainPast24hMm),
    rainPast48hMm: round1(rainPast48hMm),
    soilMoisturePct: mPct,
  };
}

function computeTrailStatus(
  weatherCode: number,
  precipitation: number,
  windGusts: number,
  next6hRain: number,
  soil: SoilCondition,
): TrailStatus {
  const isStorm = weatherCode >= 95 || precipitation >= 8 || next6hRain >= 15 || windGusts >= 55;
  if (isStorm) {
    return {
      level: 'risco',
      label: 'Evitar trilha aberta',
      summary:
        weatherCode >= 95
          ? 'Alerta de trovoada: alto risco de raios em topos de serra e galhos soltos.'
          : windGusts >= 55
            ? 'Rajadas fortes de vento aumentam risco em cristas e áreas arborizadas.'
            : 'Chuva intensa prevista nas próximas horas com risco de erosão e baixa visibilidade.',
    };
  }
  const isCaution =
    precipitation >= 1.5 ||
    next6hRain >= 4 ||
    windGusts >= 38 ||
    soil.level === 'lama_pesada' ||
    soil.level === 'lama_leve' ||
    weatherCode === 45 ||
    weatherCode === 48;
  if (isCaution) {
    return {
      level: 'atencao',
      label: 'Pedalar com atenção',
      summary:
        soil.level === 'lama_pesada'
          ? 'Mesmo sem chuva agora, o solo está encharcado; prefira cascalho ou estradão drenado.'
          : next6hRain >= 4
            ? 'Chance relevante de chuva nas próximas horas; leve corta-vento e planeje rota de fuga.'
            : 'Condição moderada de vento, neblina ou solo úmido — reduza velocidade em descidas.',
    };
  }
  return {
    level: 'ideal',
    label: 'Condição favorável',
    summary: 'Clima estável, vento controlado e boa aderência estimada para sair de bike.',
  };
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function safeNum(val: unknown, fallback = 0): number {
  return typeof val === 'number' && Number.isFinite(val) ? val : fallback;
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 12000): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'TrilhaClima/1.0 (self-hosted MTB weather dashboard)',
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ao consultar ${new URL(url).hostname}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function searchCities(query: string): Promise<CityLocation[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];
  const cacheKey = `search:${trimmed.toLowerCase()}`;
  const cached = getCache<CityLocation[]>(cacheKey);
  if (cached) return cached;

  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(trimmed)}&count=8&language=pt&format=json`;
  const raw = (await fetchJsonWithTimeout(url, 8000)) as {
    results?: Array<{
      id: number;
      name: string;
      admin1?: string;
      country?: string;
      latitude: number;
      longitude: number;
      elevation?: number;
    }>;
  };

  const results: CityLocation[] = (raw.results ?? []).map((r) => ({
    id: `geo-${r.id}`,
    name: r.name,
    admin1: r.admin1,
    country: r.country,
    latitude: r.latitude,
    longitude: r.longitude,
    elevation: r.elevation,
    source: 'search',
  }));

  setCache(cacheKey, results, 1000 * 60 * 30);
  return results;
}

export async function fetchNeighboringCities(center: CityLocation, radiusKm = 45): Promise<CityLocation[]> {
  const roundedLat = center.latitude.toFixed(2);
  const roundedLng = center.longitude.toFixed(2);
  const cacheKey = `neighbors:${roundedLat}:${roundedLng}:${radiusKm}`;
  const cached = getCache<CityLocation[]>(cacheKey);
  if (cached) return cached;

  // Use the user's preferred neighboring cities for Hortolândia so they load instantaneously.
  if (haversineKm(center.latitude, center.longitude, DEFAULT_CITY.latitude, DEFAULT_CITY.longitude) < 5) {
    setCache(cacheKey, KNOWN_HORTOLANDIA_NEIGHBORS, 1000 * 60 * 60);
    return KNOWN_HORTOLANDIA_NEIGHBORS;
  }

  try {
    const radiusMeters = Math.min(Math.max(radiusKm, 15), 75) * 1000;
    const overpassQuery = `[out:json][timeout:10];(node["place"~"^(city|town)$"](around:${radiusMeters},${center.latitude},${center.longitude}););out body 40;`;
    const url = `https://overpass-api.de/api/interpreter?data=${encodeURIComponent(overpassQuery)}`;
    const raw = (await fetchJsonWithTimeout(url, 9000)) as {
      elements?: Array<{
        id: number;
        lat: number;
        lon: number;
        tags?: { name?: string; population?: string };
      }>;
    };

    const seen = new Set<string>([center.name.toLowerCase()]);
    const neighbors: CityLocation[] = [];

    for (const el of raw.elements ?? []) {
      const name = el.tags?.name?.trim();
      if (!name || seen.has(name.toLowerCase())) continue;
      const dist = haversineKm(center.latitude, center.longitude, el.lat, el.lon);
      if (dist < 4) continue;
      seen.add(name.toLowerCase());
      neighbors.push({
        id: `ov-${el.id}`,
        name,
        admin1: center.admin1,
        country: center.country,
        latitude: el.lat,
        longitude: el.lon,
        distanceKm: Math.round(dist),
        bearing: bearingLabel(center.latitude, center.longitude, el.lat, el.lon),
        source: 'overpass',
      });
    }

    if (neighbors.length >= 3) {
      const sorted = neighbors
        .sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999))
        .slice(0, 6);
      setCache(cacheKey, sorted, 1000 * 60 * 60 * 6);
      return sorted;
    }
  } catch {
    // Graceful fallback to real coordinate sampling sectors around the chosen city.
  }

  const sectorDistanceKm = 25;
  const latOffset = sectorDistanceKm / 111.32;
  const lonOffset = sectorDistanceKm / (111.32 * Math.max(0.2, Math.cos((center.latitude * Math.PI) / 180)));
  const sectors: Array<{ dir: string; dLat: number; dLon: number }> = [
    { dir: 'N', dLat: latOffset, dLon: 0 },
    { dir: 'NE', dLat: latOffset * 0.72, dLon: lonOffset * 0.72 },
    { dir: 'L', dLat: 0, dLon: lonOffset },
    { dir: 'S', dLat: -latOffset, dLon: 0 },
    { dir: 'SO', dLat: -latOffset * 0.72, dLon: -lonOffset * 0.72 },
    { dir: 'O', dLat: 0, dLon: -lonOffset },
  ];

  const fallback = sectors.map((s) => ({
    id: `sec-${roundedLat}-${roundedLng}-${s.dir}`,
    name: `Setor ${s.dir} (${sectorDistanceKm} km)`,
    admin1: center.name,
    country: center.country,
    latitude: Number((center.latitude + s.dLat).toFixed(4)),
    longitude: Number((center.longitude + s.dLon).toFixed(4)),
    distanceKm: sectorDistanceKm,
    bearing: s.dir,
    source: 'sector' as const,
  }));

  setCache(cacheKey, fallback, 1000 * 60 * 20);
  return fallback;
}

interface OpenMeteoForecastResponse {
  latitude: number;
  longitude: number;
  elevation?: number;
  timezone?: string;
  current?: {
    time: string;
    temperature_2m?: number;
    relative_humidity_2m?: number;
    apparent_temperature?: number;
    is_day?: number;
    precipitation?: number;
    rain?: number;
    weather_code?: number;
    cloud_cover?: number;
    surface_pressure?: number;
    wind_speed_10m?: number;
    wind_direction_10m?: number;
    wind_gusts_10m?: number;
  };
  hourly?: {
    time: string[];
    temperature_2m?: Array<number | null>;
    relative_humidity_2m?: Array<number | null>;
    dew_point_2m?: Array<number | null>;
    precipitation_probability?: Array<number | null>;
    precipitation?: Array<number | null>;
    weather_code?: Array<number | null>;
    cloud_cover?: Array<number | null>;
    visibility?: Array<number | null>;
    wind_speed_10m?: Array<number | null>;
    wind_direction_10m?: Array<number | null>;
    wind_gusts_10m?: Array<number | null>;
    uv_index?: Array<number | null>;
    soil_moisture_0_to_1cm?: Array<number | null>;
  };
  daily?: {
    time: string[];
    weather_code?: Array<number | null>;
    temperature_2m_max?: Array<number | null>;
    temperature_2m_min?: Array<number | null>;
    sunrise?: string[];
    sunset?: string[];
    uv_index_max?: Array<number | null>;
    precipitation_sum?: Array<number | null>;
    precipitation_probability_max?: Array<number | null>;
    wind_speed_10m_max?: Array<number | null>;
    wind_gusts_10m_max?: Array<number | null>;
  };
}

function findNearestHourIndex(times: string[], targetIso?: string): number {
  if (!times.length) return 0;
  const targetMs = targetIso ? new Date(targetIso).getTime() : Date.now();
  let bestIdx = 0;
  let bestDiff = Infinity;
  for (let i = 0; i < times.length; i++) {
    const diff = Math.abs(new Date(times[i]).getTime() - targetMs);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestIdx = i;
    }
  }
  return bestIdx;
}

async function fetchOpenMeteoForecast(
  lat: number,
  lng: number,
  operator: WeatherOperator,
  pastDays = 2,
  forecastDays = 5,
): Promise<OpenMeteoForecastResponse> {
  const cacheKey = `om:${operator}:${lat.toFixed(3)}:${lng.toFixed(3)}:${pastDays}:${forecastDays}`;
  const cached = getCache<OpenMeteoForecastResponse>(cacheKey);
  if (cached) return cached;

  const hourlyVars = [
    'temperature_2m',
    'relative_humidity_2m',
    'dew_point_2m',
    'precipitation_probability',
    'precipitation',
    'weather_code',
    'cloud_cover',
    'visibility',
    'wind_speed_10m',
    'wind_direction_10m',
    'wind_gusts_10m',
    'uv_index',
    'soil_moisture_0_to_1cm',
  ].join(',');

  const currentVars = [
    'temperature_2m',
    'relative_humidity_2m',
    'apparent_temperature',
    'is_day',
    'precipitation',
    'rain',
    'weather_code',
    'cloud_cover',
    'surface_pressure',
    'wind_speed_10m',
    'wind_direction_10m',
    'wind_gusts_10m',
  ].join(',');

  const dailyVars = [
    'weather_code',
    'temperature_2m_max',
    'temperature_2m_min',
    'sunrise',
    'sunset',
    'uv_index_max',
    'precipitation_sum',
    'precipitation_probability_max',
    'wind_speed_10m_max',
    'wind_gusts_10m_max',
  ].join(',');

  const params = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lng.toFixed(4),
    timezone: 'auto',
    past_days: String(pastDays),
    forecast_days: String(forecastDays),
    models: operator,
    current: currentVars,
    hourly: hourlyVars,
    daily: dailyVars,
  });

  // Fallback gracefully without soil_moisture/visibility if a specific model omits a field on Open-Meteo
  try {
    const data = (await fetchJsonWithTimeout(`https://api.open-meteo.com/v1/forecast?${params.toString()}`, 12000)) as OpenMeteoForecastResponse;
    setCache(cacheKey, data, 1000 * 60 * 10);
    return data;
  } catch {
    const basicParams = new URLSearchParams({
      latitude: lat.toFixed(4),
      longitude: lng.toFixed(4),
      timezone: 'auto',
      past_days: String(pastDays),
      forecast_days: String(forecastDays),
      models: operator,
      current: currentVars,
      hourly: 'temperature_2m,relative_humidity_2m,precipitation_probability,precipitation,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,wind_gusts_10m',
      daily: 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max',
    });
    const data = (await fetchJsonWithTimeout(`https://api.open-meteo.com/v1/forecast?${basicParams.toString()}`, 12000)) as OpenMeteoForecastResponse;
    setCache(cacheKey, data, 1000 * 60 * 10);
    return data;
  }
}

async function fetchAirQuality(lat: number, lng: number) {
  const cacheKey = `aq:${lat.toFixed(2)}:${lng.toFixed(2)}`;
  const cached = getCache<CityWeatherPayload['airQuality']>(cacheKey);
  if (cached) return cached;

  try {
    const url = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}&current=pm10,pm2_5,us_aqi&timezone=auto`;
    const raw = (await fetchJsonWithTimeout(url, 6000)) as {
      current?: { pm10?: number; pm2_5?: number; us_aqi?: number };
    };
    const aqi = typeof raw.current?.us_aqi === 'number' ? Math.round(raw.current.us_aqi) : null;
    const payload: CityWeatherPayload['airQuality'] = {
      pm25: typeof raw.current?.pm2_5 === 'number' ? round1(raw.current.pm2_5) : null,
      pm10: typeof raw.current?.pm10 === 'number' ? round1(raw.current.pm10) : null,
      aqi,
      aqiLabel: aqiLabelPt(aqi),
    };
    setCache(cacheKey, payload, 1000 * 60 * 20);
    return payload;
  } catch {
    return null;
  }
}

export async function fetchCityWeather(
  city: CityLocation,
  operator: WeatherOperator = 'ecmwf_ifs025',
): Promise<CityWeatherPayload> {
  const opInfo = OPERATOR_MAP.get(operator) ?? WEATHER_OPERATORS[0];
  const [forecast, airQuality] = await Promise.all([
    fetchOpenMeteoForecast(city.latitude, city.longitude, opInfo.id, 2, 5),
    fetchAirQuality(city.latitude, city.longitude),
  ]);

  const times = forecast.hourly?.time ?? [];
  const nowIdx = findNearestHourIndex(times, forecast.current?.time);

  // Sum real past precipitation for mud/soil estimation
  let rainPast24hMm = 0;
  let rainPast48hMm = 0;
  for (let i = Math.max(0, nowIdx - 48); i < nowIdx; i++) {
    const p = safeNum(forecast.hourly?.precipitation?.[i], 0);
    rainPast48hMm += p;
    if (i >= nowIdx - 24) rainPast24hMm += p;
  }

  let next6hRain = 0;
  for (let i = nowIdx; i < Math.min(times.length, nowIdx + 6); i++) {
    next6hRain += safeNum(forecast.hourly?.precipitation?.[i], 0);
  }

  const curSoilRaw = forecast.hourly?.soil_moisture_0_to_1cm?.[nowIdx] ?? null;
  const soil = computeSoilCondition(rainPast24hMm, rainPast48hMm, curSoilRaw);

  const curCode = safeNum(forecast.current?.weather_code, safeNum(forecast.hourly?.weather_code?.[nowIdx], 0));
  const curWindDir = safeNum(forecast.current?.wind_direction_10m, 0);
  const curWindSpeed = safeNum(forecast.current?.wind_speed_10m, 0);
  const curWindGusts = safeNum(forecast.current?.wind_gusts_10m, curWindSpeed);
  const curPrecip = safeNum(forecast.current?.precipitation, 0);
  const visMeters = forecast.hourly?.visibility?.[nowIdx];

  const hourly: HourlyPoint[] = times.slice(nowIdx, nowIdx + 48).map((t, offset) => {
    const i = nowIdx + offset;
    const code = safeNum(forecast.hourly?.weather_code?.[i], 0);
    const vM = forecast.hourly?.visibility?.[i];
    const sm = forecast.hourly?.soil_moisture_0_to_1cm?.[i];
    return {
      time: t,
      temperature: round1(safeNum(forecast.hourly?.temperature_2m?.[i], 0)),
      precipitation: round1(safeNum(forecast.hourly?.precipitation?.[i], 0)),
      precipitationProbability: Math.round(safeNum(forecast.hourly?.precipitation_probability?.[i], 0)),
      windSpeed: round1(safeNum(forecast.hourly?.wind_speed_10m?.[i], 0)),
      windGusts: round1(safeNum(forecast.hourly?.wind_gusts_10m?.[i], 0)),
      windDirection: Math.round(safeNum(forecast.hourly?.wind_direction_10m?.[i], 0)),
      humidity: Math.round(safeNum(forecast.hourly?.relative_humidity_2m?.[i], 0)),
      weatherCode: code,
      weatherLabel: wmoLabelPt(code),
      cloudCover: Math.round(safeNum(forecast.hourly?.cloud_cover?.[i], 0)),
      visibilityKm: typeof vM === 'number' && Number.isFinite(vM) ? round1(vM / 1000) : null,
      uvIndex:
        typeof forecast.hourly?.uv_index?.[i] === 'number'
          ? round1(forecast.hourly.uv_index[i] as number)
          : null,
      soilMoisture: typeof sm === 'number' && Number.isFinite(sm) ? round1(sm * 100) : null,
    };
  });

  // Skip past_days entries from daily summary so index 0 is today
  const todayStr = (forecast.current?.time ?? new Date().toISOString()).slice(0, 10);
  const dailyTimes = forecast.daily?.time ?? [];
  const startDayIdx = Math.max(
    0,
    dailyTimes.findIndex((d) => d >= todayStr),
  );
  const daily: DailySummary[] = dailyTimes.slice(startDayIdx, startDayIdx + 5).map((d, offset) => {
    const i = startDayIdx + offset;
    const code = safeNum(forecast.daily?.weather_code?.[i], 0);
    return {
      date: d,
      weatherCode: code,
      weatherLabel: wmoLabelPt(code),
      tempMax: round1(safeNum(forecast.daily?.temperature_2m_max?.[i], 0)),
      tempMin: round1(safeNum(forecast.daily?.temperature_2m_min?.[i], 0)),
      precipitationSum: round1(safeNum(forecast.daily?.precipitation_sum?.[i], 0)),
      precipitationProbabilityMax: Math.round(safeNum(forecast.daily?.precipitation_probability_max?.[i], 0)),
      windSpeedMax: round1(safeNum(forecast.daily?.wind_speed_10m_max?.[i], 0)),
      windGustsMax: round1(safeNum(forecast.daily?.wind_gusts_10m_max?.[i], 0)),
      sunrise: forecast.daily?.sunrise?.[i] ?? '',
      sunset: forecast.daily?.sunset?.[i] ?? '',
      uvIndexMax:
        typeof forecast.daily?.uv_index_max?.[i] === 'number'
          ? round1(forecast.daily.uv_index_max[i] as number)
          : null,
    };
  });

  const dewPoint = safeNum(forecast.hourly?.dew_point_2m?.[nowIdx], safeNum(forecast.current?.temperature_2m, 18) - 4);
  const trailStatus = computeTrailStatus(curCode, curPrecip, curWindGusts, next6hRain, soil);

  return {
    city: {
      ...city,
      elevation: typeof forecast.elevation === 'number' ? Math.round(forecast.elevation) : city.elevation,
    },
    operator: opInfo.id,
    operatorName: opInfo.name,
    updatedAt: new Date().toISOString(),
    timezone: forecast.timezone ?? 'America/Sao_Paulo',
    current: {
      time: forecast.current?.time ?? new Date().toISOString(),
      temperature: round1(safeNum(forecast.current?.temperature_2m, 0)),
      apparentTemperature: round1(safeNum(forecast.current?.apparent_temperature, 0)),
      humidity: Math.round(safeNum(forecast.current?.relative_humidity_2m, 0)),
      dewPoint: round1(dewPoint),
      precipitation: round1(curPrecip),
      rain: round1(safeNum(forecast.current?.rain, curPrecip)),
      weatherCode: curCode,
      weatherLabel: wmoLabelPt(curCode),
      cloudCover: Math.round(safeNum(forecast.current?.cloud_cover, 0)),
      pressure: Math.round(safeNum(forecast.current?.surface_pressure, 1013)),
      windSpeed: round1(curWindSpeed),
      windDirection: Math.round(curWindDir),
      windCardinal: degreesToCardinal(curWindDir),
      windGusts: round1(curWindGusts),
      isDay: forecast.current?.is_day === 1,
      visibilityKm: typeof visMeters === 'number' && Number.isFinite(visMeters) ? round1(visMeters / 1000) : null,
      uvIndex:
        typeof forecast.hourly?.uv_index?.[nowIdx] === 'number'
          ? round1(forecast.hourly.uv_index[nowIdx] as number)
          : null,
      soilMoisture: typeof curSoilRaw === 'number' && Number.isFinite(curSoilRaw) ? round1(curSoilRaw * 100) : null,
    },
    soil,
    trailStatus,
    hourly,
    daily,
    airQuality,
  };
}

export async function compareOperators(lat: number, lng: number): Promise<OperatorComparisonItem[]> {
  const results = await Promise.all(
    WEATHER_OPERATORS.map(async (op): Promise<OperatorComparisonItem> => {
      try {
        const fc = await fetchOpenMeteoForecast(lat, lng, op.id, 0, 2);
        const times = fc.hourly?.time ?? [];
        const nowIdx = findNearestHourIndex(times, fc.current?.time);
        let rain6 = 0;
        let rain24 = 0;
        let maxPop = 0;
        for (let i = nowIdx; i < Math.min(times.length, nowIdx + 24); i++) {
          const p = safeNum(fc.hourly?.precipitation?.[i], 0);
          rain24 += p;
          if (i < nowIdx + 6) rain6 += p;
          maxPop = Math.max(maxPop, safeNum(fc.hourly?.precipitation_probability?.[i], 0));
        }
        const code = safeNum(fc.current?.weather_code, 0);
        return {
          operator: op.id,
          operatorName: op.name,
          agency: op.agency,
          available: true,
          temperature: round1(safeNum(fc.current?.temperature_2m, 0)),
          apparentTemperature: round1(safeNum(fc.current?.apparent_temperature, 0)),
          humidity: Math.round(safeNum(fc.current?.relative_humidity_2m, 0)),
          precipitationNext6hMm: round1(rain6),
          precipitationNext24hMm: round1(rain24),
          maxPopNext24h: Math.round(maxPop),
          windSpeed: round1(safeNum(fc.current?.wind_speed_10m, 0)),
          windGusts: round1(safeNum(fc.current?.wind_gusts_10m, 0)),
          pressure: Math.round(safeNum(fc.current?.surface_pressure, 1013)),
          weatherCode: code,
          weatherLabel: wmoLabelPt(code),
        };
      } catch (err) {
        return {
          operator: op.id,
          operatorName: op.name,
          agency: op.agency,
          available: false,
          error: err instanceof Error ? err.message : 'Operadora indisponível',
          temperature: null,
          apparentTemperature: null,
          humidity: null,
          precipitationNext6hMm: null,
          precipitationNext24hMm: null,
          maxPopNext24h: null,
          windSpeed: null,
          windGusts: null,
          pressure: null,
          weatherCode: null,
          weatherLabel: 'Indisponível',
        };
      }
    }),
  );
  return results;
}

export function resampleRouteWaypoints(
  waypoints: RouteWaypoint[],
  maxSamples = 8,
): { sampled: Array<{ lat: number; lng: number; km: number }>; totalDistanceKm: number } {
  if (waypoints.length === 0) {
    return { sampled: [], totalDistanceKm: 0 };
  }
  if (waypoints.length === 1) {
    return { sampled: [{ lat: waypoints[0].lat, lng: waypoints[0].lng, km: 0 }], totalDistanceKm: 0 };
  }

  const cumKm: number[] = [0];
  for (let i = 1; i < waypoints.length; i++) {
    const seg = haversineKm(waypoints[i - 1].lat, waypoints[i - 1].lng, waypoints[i].lat, waypoints[i].lng);
    cumKm.push(cumKm[i - 1] + seg);
  }
  const totalDistanceKm = cumKm[cumKm.length - 1];

  const targetCount = Math.min(maxSamples, Math.max(2, Math.min(waypoints.length + 2, 8)));
  const sampled: Array<{ lat: number; lng: number; km: number }> = [];

  for (let s = 0; s < targetCount; s++) {
    const targetKm = targetCount === 1 ? 0 : (totalDistanceKm * s) / (targetCount - 1);
    let segIdx = 0;
    while (segIdx < cumKm.length - 2 && cumKm[segIdx + 1] < targetKm) {
      segIdx++;
    }
    const segStart = cumKm[segIdx];
    const segEnd = cumKm[segIdx + 1];
    const t = segEnd > segStart ? (targetKm - segStart) / (segEnd - segStart) : 0;
    const p1 = waypoints[segIdx];
    const p2 = waypoints[segIdx + 1];
    sampled.push({
      lat: Number((p1.lat + (p2.lat - p1.lat) * t).toFixed(5)),
      lng: Number((p1.lng + (p2.lng - p1.lng) * t).toFixed(5)),
      km: round1(targetKm),
    });
  }

  return { sampled, totalDistanceKm: round1(totalDistanceKm) };
}

export async function fetchRouteWeather(
  waypoints: RouteWaypoint[],
  departureIso: string,
  durationHours: number,
  terrain: TerrainType,
  operator: WeatherOperator,
): Promise<RouteWeatherAnalysisPayload> {
  const opInfo = OPERATOR_MAP.get(operator) ?? WEATHER_OPERATORS[0];
  const { sampled, totalDistanceKm } = resampleRouteWaypoints(waypoints, 8);
  const departureMs = Number.isNaN(new Date(departureIso).getTime()) ? Date.now() : new Date(departureIso).getTime();

  // Compute primary operator + secondary operator comparison per sampled point
  const primaryResults = await Promise.all(
    sampled.map((pt) => fetchOpenMeteoForecast(pt.lat, pt.lng, opInfo.id, 2, 4)),
  );

  // Also fetch GFS/ECMWF/ICON at midpoint so rider sees real cross-operator agreement along the route
  const midPt = sampled[Math.floor(sampled.length / 2)] ?? sampled[0];
  const secondaryOperators: WeatherOperator[] = ['ecmwf_ifs025', 'gfs_seamless', 'icon_seamless'];
  const midModelForecasts = await Promise.all(
    secondaryOperators.map(async (opId) => {
      try {
        const fc = await fetchOpenMeteoForecast(midPt.lat, midPt.lng, opId, 0, 4);
        return { opId, fc };
      } catch {
        return { opId, fc: null };
      }
    }),
  );

  const operatorSummaries = secondaryOperators.map((opId) => {
    const info = OPERATOR_MAP.get(opId)!;
    const entry = midModelForecasts.find((m) => m.opId === opId);
    const fc = entry?.fc;
    if (!fc || !fc.hourly?.time?.length) {
      return {
        operator: opId,
        operatorName: info.name,
        totalRouteRainMm: 0,
        maxWindGustKmh: 0,
        maxTempC: 0,
        minTempC: 0,
      };
    }
    const startIdx = findNearestHourIndex(fc.hourly.time, new Date(departureMs).toISOString());
    const hoursSpan = Math.max(1, Math.ceil(durationHours));
    let totalRain = 0;
    let maxGust = 0;
    let maxT = -999;
    let minT = 999;
    for (let i = startIdx; i < Math.min(fc.hourly.time.length, startIdx + hoursSpan); i++) {
      totalRain += safeNum(fc.hourly.precipitation?.[i], 0);
      maxGust = Math.max(maxGust, safeNum(fc.hourly.wind_gusts_10m?.[i], 0));
      const t = safeNum(fc.hourly.temperature_2m?.[i], 0);
      maxT = Math.max(maxT, t);
      minT = Math.min(minT, t);
    }
    return {
      operator: opId,
      operatorName: info.name,
      totalRouteRainMm: round1(totalRain),
      maxWindGustKmh: round1(maxGust),
      maxTempC: maxT === -999 ? 0 : round1(maxT),
      minTempC: minT === 999 ? 0 : round1(minT),
    };
  });

  const rainValues = operatorSummaries.map((s) => s.totalRouteRainMm);
  const spreadMm = rainValues.length ? round1(Math.max(...rainValues) - Math.min(...rainValues)) : 0;

  let elevationGainM = 0;
  let elevationLossM = 0;
  let minElevationM = Infinity;
  let maxElevationM = -Infinity;

  const samples: RouteSamplePoint[] = sampled.map((pt, idx) => {
    const fc = primaryResults[idx];
    const times = fc.hourly?.time ?? [];
    const progress = sampled.length > 1 ? idx / (sampled.length - 1) : 0;
    const etaDate = new Date(departureMs + progress * durationHours * 3600 * 1000);
    const etaIso = etaDate.toISOString();
    const hourIdx = findNearestHourIndex(times, etaIso);

    let past48 = 0;
    for (let h = Math.max(0, hourIdx - 48); h < hourIdx; h++) {
      past48 += safeNum(fc.hourly?.precipitation?.[h], 0);
    }

    const elevation = Math.round(safeNum(fc.elevation, waypoints[idx]?.elevation ?? 0));
    minElevationM = Math.min(minElevationM, elevation);
    maxElevationM = Math.max(maxElevationM, elevation);
    if (idx > 0) {
      const prevElev = Math.round(safeNum(primaryResults[idx - 1].elevation, 0));
      const diff = elevation - prevElev;
      if (diff > 0) elevationGainM += diff;
      else elevationLossM += Math.abs(diff);
    }

    const precipitation = round1(safeNum(fc.hourly?.precipitation?.[hourIdx], 0));
    const pop = Math.round(safeNum(fc.hourly?.precipitation_probability?.[hourIdx], 0));
    const windSpeed = round1(safeNum(fc.hourly?.wind_speed_10m?.[hourIdx], 0));
    const windGusts = round1(safeNum(fc.hourly?.wind_gusts_10m?.[hourIdx], windSpeed));
    const weatherCode = safeNum(fc.hourly?.weather_code?.[hourIdx], 0);
    const soilRaw = fc.hourly?.soil_moisture_0_to_1cm?.[hourIdx];
    const soilMoisturePct = typeof soilRaw === 'number' && Number.isFinite(soilRaw) ? round1(soilRaw * 100) : null;
    const visM = fc.hourly?.visibility?.[hourIdx];

    let segmentRisk: 'baixo' | 'moderado' | 'alto' = 'baixo';
    if (weatherCode >= 95 || precipitation >= 5 || windGusts >= 50 || past48 >= 35) {
      segmentRisk = 'alto';
    } else if (
      precipitation >= 0.8 ||
      pop >= 55 ||
      windGusts >= 35 ||
      past48 >= 15 ||
      (terrain === 'singletrack' && past48 >= 10)
    ) {
      segmentRisk = 'moderado';
    }

    return {
      index: idx,
      km: pt.km,
      lat: pt.lat,
      lng: pt.lng,
      elevation,
      etaIso,
      etaLabel: etaDate.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
      temperature: round1(safeNum(fc.hourly?.temperature_2m?.[hourIdx], 0)),
      apparentTemperature: round1(safeNum(fc.hourly?.temperature_2m?.[hourIdx], 0)),
      precipitation,
      precipitationProbability: pop,
      rainPast48hMm: round1(past48),
      soilMoisturePct,
      windSpeed,
      windGusts,
      windCardinal: degreesToCardinal(safeNum(fc.hourly?.wind_direction_10m?.[hourIdx], 0)),
      humidity: Math.round(safeNum(fc.hourly?.relative_humidity_2m?.[hourIdx], 0)),
      weatherCode,
      weatherLabel: wmoLabelPt(weatherCode),
      uvIndex:
        typeof fc.hourly?.uv_index?.[hourIdx] === 'number'
          ? round1(fc.hourly.uv_index[hourIdx] as number)
          : null,
      visibilityKm: typeof visM === 'number' && Number.isFinite(visM) ? round1(visM / 1000) : null,
      operatorRainSpreadMm: spreadMm,
      segmentRisk,
    };
  });

  // If the user uploaded a detailed GPX with waypoints that include elevation, prefer higher-resolution gain/loss
  const gpxHasElevation = waypoints.length > 4 && waypoints.every((w) => typeof w.elevation === 'number');
  if (gpxHasElevation) {
    let gpxGain = 0;
    let gpxLoss = 0;
    let gpxMin = Infinity;
    let gpxMax = -Infinity;
    for (let i = 0; i < waypoints.length; i++) {
      const e = waypoints[i].elevation ?? 0;
      gpxMin = Math.min(gpxMin, e);
      gpxMax = Math.max(gpxMax, e);
      if (i > 0) {
        const diff = e - (waypoints[i - 1].elevation ?? e);
        if (diff > 2) gpxGain += diff;
        else if (diff < -2) gpxLoss += Math.abs(diff);
      }
    }
    elevationGainM = Math.round(gpxGain);
    elevationLossM = Math.round(gpxLoss);
    minElevationM = Math.round(gpxMin);
    maxElevationM = Math.round(gpxMax);
  }

  return {
    totalDistanceKm,
    elevationGainM: Math.round(elevationGainM),
    elevationLossM: Math.round(elevationLossM),
    minElevationM: minElevationM === Infinity ? 0 : minElevationM,
    maxElevationM: maxElevationM === -Infinity ? 0 : maxElevationM,
    departureIso: new Date(departureMs).toISOString(),
    durationHours,
    terrain,
    operator: opInfo.id,
    operatorName: opInfo.name,
    samples,
    operatorSummaries,
  };
}

export async function snapCyclingRoute(waypoints: RouteWaypoint[]): Promise<RouteWaypoint[]> {
  if (waypoints.length < 2 || waypoints.length > 15) return waypoints;
  const coords = waypoints.map((w) => `${w.lng.toFixed(5)},${w.lat.toFixed(5)}`).join(';');
  const url = `https://router.project-osrm.org/route/v1/cycling/${coords}?overview=full&geometries=geojson`;
  const raw = (await fetchJsonWithTimeout(url, 8000)) as {
    routes?: Array<{ geometry?: { coordinates?: Array<[number, number]> } }>;
  };
  const line = raw.routes?.[0]?.geometry?.coordinates;
  if (!line || line.length < 2) return waypoints;

  // Decimate to <= 80 points for snappy frontend rendering and storage
  const step = Math.max(1, Math.floor(line.length / 80));
  const result: RouteWaypoint[] = [];
  for (let i = 0; i < line.length; i += step) {
    result.push({ lat: line[i][1], lng: line[i][0] });
  }
  const last = line[line.length - 1];
  if (result[result.length - 1]?.lat !== last[1] || result[result.length - 1]?.lng !== last[0]) {
    result.push({ lat: last[1], lng: last[0] });
  }
  return result;
}
