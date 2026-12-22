export type WeatherOperator = 'ecmwf_ifs025' | 'gfs_seamless' | 'icon_seamless';

export interface OperatorInfo {
  id: WeatherOperator;
  name: string;
  agency: string;
  region: string;
  description: string;
}

export interface CityLocation {
  id: string;
  name: string;
  admin1?: string;
  country?: string;
  latitude: number;
  longitude: number;
  elevation?: number;
  distanceKm?: number;
  bearing?: string;
  source?: 'search' | 'overpass' | 'sector' | 'default';
}

export interface CurrentConditions {
  time: string;
  temperature: number;
  apparentTemperature: number;
  humidity: number;
  dewPoint: number;
  precipitation: number;
  rain: number;
  weatherCode: number;
  weatherLabel: string;
  cloudCover: number;
  pressure: number;
  windSpeed: number;
  windDirection: number;
  windCardinal: string;
  windGusts: number;
  isDay: boolean;
  visibilityKm: number | null;
  uvIndex: number | null;
  soilMoisture: number | null;
}

export interface HourlyPoint {
  time: string;
  temperature: number;
  precipitation: number;
  precipitationProbability: number;
  windSpeed: number;
  windGusts: number;
  windDirection: number;
  humidity: number;
  weatherCode: number;
  weatherLabel: string;
  cloudCover: number;
  visibilityKm: number | null;
  uvIndex: number | null;
  soilMoisture: number | null;
}

export interface DailySummary {
  date: string;
  weatherCode: number;
  weatherLabel: string;
  tempMax: number;
  tempMin: number;
  precipitationSum: number;
  precipitationProbabilityMax: number;
  windSpeedMax: number;
  windGustsMax: number;
  sunrise: string;
  sunset: string;
  uvIndexMax: number | null;
}

export interface SoilCondition {
  level: 'seco' | 'firme' | 'umido' | 'lama_leve' | 'lama_pesada';
  label: string;
  description: string;
  rainPast24hMm: number;
  rainPast48hMm: number;
  soilMoisturePct: number | null;
}

export interface TrailStatus {
  level: 'ideal' | 'atencao' | 'risco';
  label: string;
  summary: string;
}

export interface CityWeatherPayload {
  city: CityLocation;
  operator: WeatherOperator;
  operatorName: string;
  updatedAt: string;
  timezone: string;
  current: CurrentConditions;
  soil: SoilCondition;
  trailStatus: TrailStatus;
  hourly: HourlyPoint[];
  daily: DailySummary[];
  airQuality: {
    pm25: number | null;
    pm10: number | null;
    aqi: number | null;
    aqiLabel: string;
  } | null;
}

export interface OperatorComparisonItem {
  operator: WeatherOperator;
  operatorName: string;
  agency: string;
  available: boolean;
  error?: string;
  temperature: number | null;
  apparentTemperature: number | null;
  humidity: number | null;
  precipitationNext6hMm: number | null;
  precipitationNext24hMm: number | null;
  maxPopNext24h: number | null;
  windSpeed: number | null;
  windGusts: number | null;
  pressure: number | null;
  weatherCode: number | null;
  weatherLabel: string;
}

export interface RouteWaypoint {
  lat: number;
  lng: number;
  label?: string;
  elevation?: number;
}

export interface RouteSamplePoint {
  index: number;
  km: number;
  lat: number;
  lng: number;
  elevation: number;
  etaIso: string;
  etaLabel: string;
  temperature: number;
  apparentTemperature: number;
  precipitation: number;
  precipitationProbability: number;
  rainPast48hMm: number;
  soilMoisturePct: number | null;
  windSpeed: number;
  windGusts: number;
  windCardinal: string;
  humidity: number;
  weatherCode: number;
  weatherLabel: string;
  uvIndex: number | null;
  visibilityKm: number | null;
  operatorRainSpreadMm: number;
  segmentRisk: 'baixo' | 'moderado' | 'alto';
}

export interface RouteWeatherAnalysisPayload {
  totalDistanceKm: number;
  elevationGainM: number;
  elevationLossM: number;
  minElevationM: number;
  maxElevationM: number;
  departureIso: string;
  durationHours: number;
  terrain: TerrainType;
  operator: WeatherOperator;
  operatorName: string;
  samples: RouteSamplePoint[];
  operatorSummaries: Array<{
    operator: WeatherOperator;
    operatorName: string;
    totalRouteRainMm: number;
    maxWindGustKmh: number;
    maxTempC: number;
    minTempC: number;
  }>;
}

export type TerrainType =
  | 'estradão'
  | 'singletrack'
  | 'cascalho'
  | 'misto'
  | 'mata_fechada';

export type RiderLevel = 'iniciante' | 'intermediario' | 'avancado';

export interface RouteRiskItem {
  kmRange: string;
  severity: 'baixo' | 'moderado' | 'alto';
  title: string;
  detail: string;
}

export interface RouteAiVerdict {
  verdict: 'liberada' | 'atencao' | 'adiar';
  verdictLabel: string;
  headline: string;
  summary: string;
  modelConfidence: 'alta' | 'media' | 'baixa';
  modelComparisonNote: string;
  trailConditions: string;
  bestWindow: string;
  risks: RouteRiskItem[];
  gearChecklist: string[];
  escapeTip: string;
  generatedAt: string;
}

export interface SavedRoute {
  id: string;
  name: string;
  cityName: string;
  terrain: TerrainType;
  durationHours: number;
  distanceKm: number;
  waypoints: RouteWaypoint[];
  createdAt: string;
}

export interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
}
