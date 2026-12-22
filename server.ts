import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import { createServer as createViteServer } from 'vite';
import {
  DEFAULT_CITY,
  WEATHER_OPERATORS,
  compareOperators,
  fetchCityWeather,
  fetchNeighboringCities,
  fetchRouteWeather,
  isValidLatLng,
  isValidOperator,
  searchCities,
  snapCyclingRoute,
} from './server/weather';
import { analyzeRouteWithAI, askRouteAssistant } from './server/ai';
import type {
  CityLocation,
  RiderLevel,
  RouteWaypoint,
  TerrainType,
  WeatherOperator,
} from './src/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_TERRAINS = new Set<TerrainType>([
  'estradão',
  'singletrack',
  'cascalho',
  'misto',
  'mata_fechada',
]);

const ALLOWED_LEVELS = new Set<RiderLevel>(['iniciante', 'intermediario', 'avancado']);

function parseCoord(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim().length > 0) {
    const n = Number(val);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function getSafeOperator(raw: unknown): WeatherOperator {
  return isValidOperator(raw) ? raw : 'ecmwf_ifs025';
}

function sanitizeWaypoints(raw: unknown): RouteWaypoint[] | null {
  if (!Array.isArray(raw) || raw.length < 2 || raw.length > 500) return null;
  const clean: RouteWaypoint[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') return null;
    const w = item as Record<string, unknown>;
    if (!isValidLatLng(w.lat, w.lng)) return null;
    clean.push({
      lat: Number(w.lat),
      lng: Number(w.lng),
      label: typeof w.label === 'string' ? w.label.slice(0, 80) : undefined,
      elevation: typeof w.elevation === 'number' && Number.isFinite(w.elevation) ? w.elevation : undefined,
    });
  }
  return clean;
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      service: 'TrilhaClima',
      aiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()),
      operators: WEATHER_OPERATORS.map((o) => ({ id: o.id, name: o.name })),
    });
  });

  app.get('/api/weather/operators', (_req: Request, res: Response) => {
    res.json({ operators: WEATHER_OPERATORS, defaultCity: DEFAULT_CITY });
  });

  app.get('/api/weather/search', async (req: Request, res: Response) => {
    const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 80) : '';
    if (q.trim().length < 2) {
      res.json({ results: [] });
      return;
    }
    try {
      const results = await searchCities(q);
      res.json({ results });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Falha ao buscar cidades.',
      });
    }
  });

  app.get('/api/weather/dashboard', async (req: Request, res: Response) => {
    const lat = parseCoord(req.query.lat) ?? DEFAULT_CITY.latitude;
    const lng = parseCoord(req.query.lng) ?? DEFAULT_CITY.longitude;
    if (!isValidLatLng(lat, lng)) {
      res.status(400).json({ error: 'Coordenadas inválidas.' });
      return;
    }
    const name = typeof req.query.name === 'string' && req.query.name.trim()
      ? req.query.name.trim().slice(0, 80)
      : DEFAULT_CITY.name;
    const admin1 = typeof req.query.admin1 === 'string' ? req.query.admin1.trim().slice(0, 80) : undefined;
    const country = typeof req.query.country === 'string' ? req.query.country.trim().slice(0, 80) : undefined;
    const operator = getSafeOperator(req.query.operator);

    const city: CityLocation = {
      id: `city-${lat.toFixed(3)}-${lng.toFixed(3)}`,
      name,
      admin1,
      country,
      latitude: lat,
      longitude: lng,
    };

    try {
      const [homeWeather, operatorComparison, neighborCities] = await Promise.all([
        fetchCityWeather(city, operator),
        compareOperators(lat, lng),
        fetchNeighboringCities(city, 45),
      ]);

      const neighborsWeather = await Promise.all(
        neighborCities.map(async (nb) => {
          try {
            return await fetchCityWeather(nb, operator);
          } catch {
            return null;
          }
        }),
      );

      res.json({
        homeWeather,
        operatorComparison,
        neighbors: neighborsWeather.filter((n): n is NonNullable<typeof n> => n !== null),
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Não foi possível obter os dados das operadoras climáticas.',
      });
    }
  });

  app.post('/api/weather/route', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const waypoints = sanitizeWaypoints(body.waypoints);
    if (!waypoints) {
      res.status(400).json({ error: 'Envie pelo menos 2 pontos válidos na rota (máximo 500).' });
      return;
    }

    const departureIso =
      typeof body.departureIso === 'string' && !Number.isNaN(new Date(body.departureIso).getTime())
        ? body.departureIso
        : new Date().toISOString();

    const durationRaw = typeof body.durationHours === 'number' ? body.durationHours : 3;
    const durationHours = Math.min(Math.max(Number.isFinite(durationRaw) ? durationRaw : 3, 0.5), 14);

    const terrain: TerrainType =
      typeof body.terrain === 'string' && ALLOWED_TERRAINS.has(body.terrain as TerrainType)
        ? (body.terrain as TerrainType)
        : 'estradão';

    const operator = getSafeOperator(body.operator);

    try {
      const payload = await fetchRouteWeather(waypoints, departureIso, durationHours, terrain, operator);
      res.json(payload);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Erro ao consultar clima ao longo da rota.',
      });
    }
  });

  app.post('/api/route/snap', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const waypoints = sanitizeWaypoints(body.waypoints);
    if (!waypoints) {
      res.status(400).json({ error: 'Pontos inválidos para ajustar a rota.' });
      return;
    }
    try {
      const snapped = await snapCyclingRoute(waypoints);
      res.json({ waypoints: snapped });
    } catch {
      res.status(502).json({ error: 'Serviço de traçado de ciclismo indisponível no momento.' });
    }
  });

  app.post('/api/ai/analyze-route', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const routeName =
      typeof body.routeName === 'string' && body.routeName.trim()
        ? body.routeName.trim().slice(0, 100)
        : 'Rota planejada';
    const riderLevel: RiderLevel =
      typeof body.riderLevel === 'string' && ALLOWED_LEVELS.has(body.riderLevel as RiderLevel)
        ? (body.riderLevel as RiderLevel)
        : 'intermediario';

    if (!body.routeData || typeof body.routeData !== 'object') {
      res.status(400).json({ error: 'Dados climáticos da rota não fornecidos.' });
      return;
    }

    try {
      const verdict = await analyzeRouteWithAI({
        routeName,
        riderLevel,
        routeData: body.routeData as Parameters<typeof analyzeRouteWithAI>[0]['routeData'],
        homeWeather: (body.homeWeather as Parameters<typeof analyzeRouteWithAI>[0]['homeWeather']) ?? null,
        neighborsWeather: Array.isArray(body.neighborsWeather)
          ? (body.neighborsWeather.slice(0, 8) as Parameters<typeof analyzeRouteWithAI>[0]['neighborsWeather'])
          : [],
      });
      res.json({ verdict });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro desconhecido ao analisar rota com IA.';
      const status = msg.includes('GEMINI_API_KEY') ? 503 : 502;
      res.status(status).json({ error: msg });
    }
  });

  app.post('/api/ai/chat', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const question = typeof body.question === 'string' ? body.question.trim().slice(0, 400) : '';
    if (!question) {
      res.status(400).json({ error: 'Digite uma pergunta sobre a rota ou o clima.' });
      return;
    }
    try {
      const reply = await askRouteAssistant(
        question,
        Array.isArray(body.history) ? (body.history.slice(-8) as Parameters<typeof askRouteAssistant>[1]) : [],
        (body.routeData as Parameters<typeof askRouteAssistant>[2]) ?? null,
        (body.homeWeather as Parameters<typeof askRouteAssistant>[3]) ?? null,
        Array.isArray(body.neighborsSummary)
          ? (body.neighborsSummary.slice(0, 8) as Parameters<typeof askRouteAssistant>[4])
          : [],
      );
      res.json({ reply });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao consultar o assistente de IA.';
      const status = msg.includes('GEMINI_API_KEY') ? 503 : 502;
      res.status(status).json({ error: msg });
    }
  });

  // Serve Vite dev middleware in development or static dist/ in production (Debian server)
  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, isProd ? '.' : 'dist');
  const prodIndex = path.join(distDir, 'index.html');

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(prodIndex)) {
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Endpoint não encontrado.' });
        return;
      }
      res.sendFile(prodIndex);
    });
  }

  const port = Number(process.env.PORT ?? 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`TrilhaClima ativo na porta ${port}`);
  });
}

createApp().catch((err) => {
  console.error('Falha ao iniciar servidor TrilhaClima:', err);
  process.exit(1);
});
