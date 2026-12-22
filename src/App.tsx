import { useCallback, useEffect, useState } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import { CitySearchBar } from './components/CitySearchBar';
import { WeatherOverview } from './components/WeatherOverview';
import { NeighborsPanel } from './components/NeighborsPanel';
import { RoutePlanner } from './components/RoutePlanner';
import { AiAnalysisPanel } from './components/AiAnalysisPanel';
import { DebianDeployGuide } from './components/DebianDeployGuide';
import { computeRouteDistanceKm } from './utils/gpx';
import type {
  ChatTurn,
  CityLocation,
  CityWeatherPayload,
  OperatorComparisonItem,
  OperatorInfo,
  RiderLevel,
  RouteAiVerdict,
  RouteWaypoint,
  RouteWeatherAnalysisPayload,
  SavedRoute,
  TerrainType,
  WeatherOperator,
} from './types';

type TabId = 'painel' | 'cidades' | 'rota' | 'ia' | 'debian';

const STORAGE_CITY_KEY = 'trilhaclima:city:v2';
const STORAGE_OPERATOR_KEY = 'trilhaclima:operator';
const STORAGE_ROUTES_KEY = 'trilhaclima:savedRoutes';

const DEFAULT_CITY: CityLocation = {
  id: 'default-hortolandia',
  name: 'Hortolândia',
  admin1: 'São Paulo',
  country: 'Brasil',
  latitude: -22.8583,
  longitude: -47.22,
  elevation: 645,
  source: 'default',
};

const DEFAULT_OPERATORS: OperatorInfo[] = [
  {
    id: 'ecmwf_ifs025',
    name: 'ECMWF IFS',
    agency: 'Centro Europeu (ECMWF)',
    region: 'Global 0.25°',
    description: 'Referência global para chuva acumulada e frentes em serras.',
  },
  {
    id: 'gfs_seamless',
    name: 'GFS',
    agency: 'NOAA (EUA)',
    region: 'Global',
    description: 'Forte em tempestades rápidas e convecção tropical.',
  },
  {
    id: 'icon_seamless',
    name: 'ICON',
    agency: 'Serviço Alemão (DWD)',
    region: 'Global',
    description: 'Sensibilidade elevada para rajadas e relevo acidentado.',
  },
];

function getDefaultDepartureLocal(): string {
  const d = new Date();
  d.setMinutes(0, 0, 0);
  d.setHours(d.getHours() + 1);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function readLocalStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('painel');
  const [city, setCity] = useState<CityLocation>(() => readLocalStorage(STORAGE_CITY_KEY, DEFAULT_CITY));
  const [operator, setOperator] = useState<WeatherOperator>(() =>
    readLocalStorage<WeatherOperator>(STORAGE_OPERATOR_KEY, 'ecmwf_ifs025'),
  );
  const [operators, setOperators] = useState<OperatorInfo[]>(DEFAULT_OPERATORS);
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);

  const [homeWeather, setHomeWeather] = useState<CityWeatherPayload | null>(null);
  const [operatorComparison, setOperatorComparison] = useState<OperatorComparisonItem[]>([]);
  const [neighbors, setNeighbors] = useState<CityWeatherPayload[]>([]);
  const [loadingDashboard, setLoadingDashboard] = useState(true);
  const [dashboardError, setDashboardError] = useState<string | null>(null);

  // Route planner state
  const [routeName, setRouteName] = useState(`Pedal ${city.name}`);
  const [waypoints, setWaypoints] = useState<RouteWaypoint[]>([]);
  const [terrain, setTerrain] = useState<TerrainType>('estradão');
  const [durationHours, setDurationHours] = useState(3);
  const [departureLocal, setDepartureLocal] = useState<string>(() => getDefaultDepartureLocal());
  const [riderLevel, setRiderLevel] = useState<RiderLevel>('intermediario');
  const [routeWeather, setRouteWeather] = useState<RouteWeatherAnalysisPayload | null>(null);
  const [loadingRouteWeather, setLoadingRouteWeather] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [savedRoutes, setSavedRoutes] = useState<SavedRoute[]>(() =>
    readLocalStorage<SavedRoute[]>(STORAGE_ROUTES_KEY, []),
  );

  // AI state
  const [verdict, setVerdict] = useState<RouteAiVerdict | null>(null);
  const [analyzingAi, setAnalyzingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [chatHistory, setChatHistory] = useState<ChatTurn[]>([]);
  const [chatLoading, setChatLoading] = useState(false);

  // Check health and operator list once
  useEffect(() => {
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && typeof data.aiConfigured === 'boolean') {
          setAiConfigured(data.aiConfigured);
        }
      })
      .catch(() => {});

    fetch('/api/weather/operators')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.operators && Array.isArray(data.operators)) {
          setOperators(data.operators);
        }
      })
      .catch(() => {});
  }, []);

  const loadDashboard = useCallback(async (targetCity: CityLocation, targetOp: WeatherOperator) => {
    setLoadingDashboard(true);
    setDashboardError(null);
    try {
      const params = new URLSearchParams({
        lat: String(targetCity.latitude),
        lng: String(targetCity.longitude),
        name: targetCity.name,
        operator: targetOp,
      });
      if (targetCity.admin1) params.set('admin1', targetCity.admin1);
      if (targetCity.country) params.set('country', targetCity.country);

      const res = await fetch(`/api/weather/dashboard?${params.toString()}`);
      const data = (await res.json()) as {
        homeWeather?: CityWeatherPayload;
        operatorComparison?: OperatorComparisonItem[];
        neighbors?: CityWeatherPayload[];
        error?: string;
      };
      if (!res.ok || !data.homeWeather) {
        throw new Error(data.error ?? 'Erro ao carregar dados das operadoras de clima.');
      }
      setHomeWeather(data.homeWeather);
      setOperatorComparison(data.operatorComparison ?? []);
      setNeighbors(data.neighbors ?? []);
    } catch (err) {
      setDashboardError(
        err instanceof Error ? err.message : 'Não foi possível consultar o clima no momento.',
      );
    } finally {
      setLoadingDashboard(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard(city, operator);
    try {
      localStorage.setItem(STORAGE_CITY_KEY, JSON.stringify(city));
      localStorage.setItem(STORAGE_OPERATOR_KEY, JSON.stringify(operator));
    } catch {
      // Ignore storage quota issues
    }
  }, [city, operator, loadDashboard]);

  const handleSelectCity = (nextCity: CityLocation) => {
    setCity(nextCity);
    setRouteName(`Pedal ${nextCity.name}`);
    setWaypoints([]);
    setRouteWeather(null);
    setVerdict(null);
  };

  const handleChangeWaypoints = (pts: RouteWaypoint[]) => {
    setWaypoints(pts);
    setRouteWeather(null);
    setRouteError(null);
  };

  const fetchRouteWeatherData = useCallback(
    async (ptsOverride?: RouteWaypoint[]): Promise<RouteWeatherAnalysisPayload | null> => {
      const targetPts = ptsOverride ?? waypoints;
      if (targetPts.length < 2) {
        setRouteError('Marque pelo menos 2 pontos no mapa ou importe um arquivo GPX.');
        return null;
      }
      setLoadingRouteWeather(true);
      setRouteError(null);
      try {
        const departureIso = departureLocal
          ? new Date(departureLocal).toISOString()
          : new Date().toISOString();

        const res = await fetch('/api/weather/route', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            waypoints: targetPts,
            departureIso,
            durationHours,
            terrain,
            operator,
          }),
        });
        const data = (await res.json()) as RouteWeatherAnalysisPayload & { error?: string };
        if (!res.ok) {
          throw new Error(data.error ?? 'Erro ao consultar clima da rota.');
        }
        setRouteWeather(data);
        return data;
      } catch (err) {
        setRouteError(err instanceof Error ? err.message : 'Erro ao consultar clima da rota.');
        return null;
      } finally {
        setLoadingRouteWeather(false);
      }
    },
    [waypoints, departureLocal, durationHours, terrain, operator],
  );

  const handleRunAiAnalysis = async (
    routeOverride?: RouteWeatherAnalysisPayload | null,
    nameOverride?: string,
  ) => {
    setAiError(null);
    let activeRouteData = routeOverride ?? routeWeather;
    if (!activeRouteData) {
      if (waypoints.length < 2) {
        setActiveTab('rota');
        setRouteError('Envie um arquivo .FIT/.GPX ou trace uma rota no mapa antes de analisar.');
        return;
      }
      activeRouteData = await fetchRouteWeatherData();
      if (!activeRouteData) return;
    }

    setActiveTab('ia');
    setAnalyzingAi(true);
    try {
      const res = await fetch('/api/ai/analyze-route', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          routeName: nameOverride || routeName || `Rota ${city.name}`,
          riderLevel,
          routeData: activeRouteData,
          homeWeather,
          neighborsWeather: neighbors.map((n) => ({
            name: n.city.name,
            distanceKm: n.city.distanceKm,
            bearing: n.city.bearing,
            temperature: n.current.temperature,
            precipitation: n.current.precipitation,
            windGusts: n.current.windGusts,
            weatherLabel: n.current.weatherLabel,
            soilLabel: n.soil.label,
          })),
        }),
      });
      const data = (await res.json()) as { verdict?: RouteAiVerdict; error?: string };
      if (!res.ok || !data.verdict) {
        throw new Error(data.error ?? 'Não foi possível gerar o parecer de IA.');
      }
      setVerdict(data.verdict);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Erro ao comunicar com o serviço de IA.');
    } finally {
      setAnalyzingAi(false);
    }
  };

  const handleImportRoute = async (
    name: string,
    pts: RouteWaypoint[],
    _format: 'FIT' | 'GPX',
    autoAnalyze: boolean,
  ) => {
    setRouteName(name);
    setWaypoints(pts);
    setRouteWeather(null);
    setVerdict(null);
    setRouteError(null);
    setAiError(null);
    const data = await fetchRouteWeatherData(pts);
    if (autoAnalyze && data) {
      await handleRunAiAnalysis(data, name);
    }
  };

  const handleSendChat = async (question: string) => {
    const userTurn: ChatTurn = {
      role: 'user',
      text: question,
      createdAt: new Date().toISOString(),
    };
    setChatHistory((prev) => [...prev, userTurn]);
    setChatLoading(true);
    setAiError(null);
    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question,
          history: [...chatHistory, userTurn],
          routeData: routeWeather,
          homeWeather,
          neighborsSummary: neighbors.map((n) => ({
            name: n.city.name,
            temp: n.current.temperature,
            rain: n.current.precipitation,
            windGusts: n.current.windGusts,
            label: n.current.weatherLabel,
          })),
        }),
      });
      const data = (await res.json()) as { reply?: string; error?: string };
      if (!res.ok || !data.reply) {
        throw new Error(data.error ?? 'Não foi possível responder agora.');
      }
      setChatHistory((prev) => [
        ...prev,
        { role: 'assistant', text: data.reply!, createdAt: new Date().toISOString() },
      ]);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Erro ao consultar o assistente.');
    } finally {
      setChatLoading(false);
    }
  };

  const handleSaveRoute = () => {
    if (waypoints.length < 2) return;
    const newRoute: SavedRoute = {
      id: `rt-${Date.now()}`,
      name: routeName.trim() || `Rota ${city.name}`,
      cityName: city.name,
      terrain,
      durationHours,
      distanceKm: computeRouteDistanceKm(waypoints),
      waypoints,
      createdAt: new Date().toISOString(),
    };
    const next = [newRoute, ...savedRoutes].slice(0, 12);
    setSavedRoutes(next);
    try {
      localStorage.setItem(STORAGE_ROUTES_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  };

  const handleLoadSavedRoute = (sr: SavedRoute) => {
    setRouteName(sr.name);
    setTerrain(sr.terrain);
    setDurationHours(sr.durationHours);
    setWaypoints(sr.waypoints);
    setRouteWeather(null);
    setActiveTab('rota');
  };

  const handleDeleteSavedRoute = (id: string) => {
    const next = savedRoutes.filter((r) => r.id !== id);
    setSavedRoutes(next);
    try {
      localStorage.setItem(STORAGE_ROUTES_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  };

  const handlePlanRouteToNeighbor = (target: CityLocation) => {
    const pts: RouteWaypoint[] = [
      { lat: city.latitude, lng: city.longitude, label: city.name },
      { lat: target.latitude, lng: target.longitude, label: target.name },
    ];
    setRouteName(`${city.name} → ${target.name}`);
    setWaypoints(pts);
    setRouteWeather(null);
    setActiveTab('rota');
    fetchRouteWeatherData(pts);
  };

  const navItems: Array<{ id: TabId; label: string }> = [
    { id: 'painel', label: 'Painel' },
    { id: 'cidades', label: 'Cidades' },
    { id: 'rota', label: 'Rota' },
    { id: 'ia', label: 'Análise IA' },
    { id: 'debian', label: 'Debian' },
  ];

  return (
    <div className="min-h-screen bg-[#F4F6F5] text-[#0E1D1B] flex flex-col">
      {/* Strict 3-Zone Single-Row Header */}
      <header className="sticky top-0 z-30 border-b border-[#D5DEDA] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 h-16">
          <button
            type="button"
            onClick={() => setActiveTab('painel')}
            className="font-display text-lg font-bold tracking-tight text-[#0E1D1B] whitespace-nowrap shrink-0"
          >
            TrilhaClima
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#4C615D]">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                    active
                      ? 'border-[#0F766E] text-[#0E1D1B]'
                      : 'border-transparent hover:text-[#0E1D1B]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => {
              if (waypoints.length >= 2) handleRunAiAnalysis();
              else setActiveTab('rota');
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#115E59] transition-colors whitespace-nowrap shrink-0"
          >
            <Sparkles size={14} />
            Analisar rota
          </button>
        </div>

        {/* Compact Mobile Navigation Row */}
        <nav className="flex md:hidden items-center gap-1 overflow-x-auto border-t border-[#E4EBE8] px-3 py-1.5 bg-white">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active ? 'bg-[#EFF5F3] text-[#0E1D1B]' : 'text-[#4C615D]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content Workspace */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* Global City Search Toolbar (on weather/neighbor/route views) */}
        {activeTab !== 'debian' && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <CitySearchBar currentCity={city} onSelectCity={handleSelectCity} />
            {homeWeather && (
              <div className="text-xs font-mono text-[#5B706C] tabular-nums">
                Atualizado {new Date(homeWeather.updatedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                {' · '}
                {neighbors.length} cidades vizinhas
              </div>
            )}
          </div>
        )}

        {/* Loading / Error states */}
        {loadingDashboard && !homeWeather && activeTab !== 'debian' ? (
          <div className="rounded-xl border border-[#D1DCD8] bg-white p-14 text-center space-y-3">
            <Loader2 size={28} className="mx-auto animate-spin text-[#0F766E]" />
            <p className="font-display text-lg font-semibold text-[#0E1D1B]">
              Consultando ECMWF, GFS e ICON para {city.name}...
            </p>
            <p className="text-xs text-[#5B706C]">
              Buscando também condições das cidades vizinhas e umidade recente do solo.
            </p>
          </div>
        ) : dashboardError && !homeWeather && activeTab !== 'debian' ? (
          <div className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] p-8 text-center space-y-3">
            <p className="font-semibold text-[#991B1B]">{dashboardError}</p>
            <button
              type="button"
              onClick={() => loadDashboard(city, operator)}
              className="rounded-lg bg-[#0E1D1B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1A312E]"
            >
              Tentar novamente
            </button>
          </div>
        ) : (
          <>
            {activeTab === 'painel' && homeWeather && (
              <WeatherOverview
                weather={homeWeather}
                operators={operators}
                comparison={operatorComparison}
                activeOperator={operator}
                onChangeOperator={(op) => setOperator(op)}
                onRefresh={() => loadDashboard(city, operator)}
                refreshing={loadingDashboard}
                onGoToRoute={() => setActiveTab('rota')}
              />
            )}

            {activeTab === 'cidades' && homeWeather && (
              <NeighborsPanel
                homeWeather={homeWeather}
                neighbors={neighbors}
                onSelectCity={(c) => {
                  handleSelectCity(c);
                  setActiveTab('painel');
                }}
                onPlanRouteTo={handlePlanRouteToNeighbor}
              />
            )}

            {activeTab === 'rota' && (
              <RoutePlanner
                centerCity={city}
                waypoints={waypoints}
                onChangeWaypoints={handleChangeWaypoints}
                routeName={routeName}
                onChangeRouteName={setRouteName}
                terrain={terrain}
                onChangeTerrain={setTerrain}
                durationHours={durationHours}
                onChangeDurationHours={setDurationHours}
                departureLocal={departureLocal}
                onChangeDepartureLocal={setDepartureLocal}
                riderLevel={riderLevel}
                onChangeRiderLevel={setRiderLevel}
                routeWeather={routeWeather}
                loadingRouteWeather={loadingRouteWeather}
                onFetchRouteWeather={() => {
                  fetchRouteWeatherData();
                }}
                onRunAiAnalysis={() => {
                  handleRunAiAnalysis();
                }}
                analyzingAi={analyzingAi}
                savedRoutes={savedRoutes}
                onSaveRoute={handleSaveRoute}
                onLoadSavedRoute={handleLoadSavedRoute}
                onDeleteSavedRoute={handleDeleteSavedRoute}
                onRouteImported={(name, pts, format) => {
                  handleImportRoute(name, pts, format, false);
                }}
                error={routeError}
              />
            )}

            {activeTab === 'ia' && (
              <AiAnalysisPanel
                routeName={routeName}
                routeWeather={routeWeather}
                verdict={verdict}
                analyzing={analyzingAi}
                aiError={aiError}
                aiConfigured={aiConfigured}
                onRunAnalysis={() => {
                  handleRunAiAnalysis();
                }}
                onGoToRoute={() => setActiveTab('rota')}
                onUploadAndAnalyze={(name, pts, format) => {
                  handleImportRoute(name, pts, format, true);
                }}
                chatHistory={chatHistory}
                chatLoading={chatLoading}
                onSendChat={handleSendChat}
              />
            )}

            {activeTab === 'debian' && <DebianDeployGuide />}
          </>
        )}
      </main>

      <footer className="border-t border-[#D5DEDA] bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 sm:px-6 py-4 text-xs text-[#5B706C]">
          <span>TrilhaClima · Dados reais via Open-Meteo (ECMWF, GFS, ICON) e OpenTopoMap</span>
          <button
            type="button"
            onClick={() => setActiveTab('debian')}
            className="hover:text-[#0E1D1B] underline-offset-2 hover:underline"
          >
            Guia de instalação em Debian
          </button>
        </div>
      </footer>
    </div>
  );
}
