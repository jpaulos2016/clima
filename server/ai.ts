import { GoogleGenAI } from '@google/genai';
import type {
  ChatTurn,
  CityWeatherPayload,
  RiderLevel,
  RouteAiVerdict,
  RouteWeatherAnalysisPayload,
} from '../src/types';

let cachedClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim().length === 0) {
    throw new Error('GEMINI_API_KEY não configurada no servidor. Configure a variável de ambiente GEMINI_API_KEY para ativar a análise com IA.');
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedClient;
}

const ROUTE_VERDICT_SCHEMA = {
  type: 'object',
  properties: {
    verdict: {
      type: 'string',
      enum: ['liberada', 'atencao', 'adiar'],
      description: 'Classificação geral da viabilidade climática da rota.',
    },
    verdictLabel: {
      type: 'string',
      description: 'Rótulo curto em português, ex: Rota liberada, Pedalar com atenção ou Melhor adiar.',
    },
    headline: {
      type: 'string',
      description: 'Manchete direta de até 12 palavras explicando o fator principal.',
    },
    summary: {
      type: 'string',
      description: 'Resumo executivo objetivo (2 a 3 frases) cruzando chuva, vento, solo e divergência entre operadoras.',
    },
    modelConfidence: {
      type: 'string',
      enum: ['alta', 'media', 'baixa'],
    },
    modelComparisonNote: {
      type: 'string',
      description: 'Explicação curta comparando ECMWF, GFS e ICON para esta rota.',
    },
    trailConditions: {
      type: 'string',
      description: 'Avaliação prática de lama, aderência, pedras/raízes molhadas, poeira e erosão conforme o terreno.',
    },
    bestWindow: {
      type: 'string',
      description: 'Melhor janela de horário nas próximas 48 horas com base nos dados horários reais.',
    },
    risks: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          kmRange: { type: 'string', description: 'Ex: km 0–8 ou Topo da serra' },
          severity: { type: 'string', enum: ['baixo', 'moderado', 'alto'] },
          title: { type: 'string', description: 'Título curto do risco' },
          detail: { type: 'string', description: 'Impacto concreto para o ciclista MTB' },
        },
        required: ['kmRange', 'severity', 'title', 'detail'],
      },
    },
    gearChecklist: {
      type: 'array',
      items: { type: 'string' },
      description: 'De 4 a 6 recomendações práticas de equipamento, calibragem de pneu, vestuário e hidratação.',
    },
    escapeTip: {
      type: 'string',
      description: 'Dica objetiva de contingência considerando as cidades vizinhas e o sentido do vento/chuva.',
    },
  },
  required: [
    'verdict',
    'verdictLabel',
    'headline',
    'summary',
    'modelConfidence',
    'modelComparisonNote',
    'trailConditions',
    'bestWindow',
    'risks',
    'gearChecklist',
    'escapeTip',
  ],
};

export interface AnalyzeRouteInput {
  routeName: string;
  riderLevel: RiderLevel;
  routeData: RouteWeatherAnalysisPayload;
  homeWeather: CityWeatherPayload | null;
  neighborsWeather: Array<{
    name: string;
    distanceKm?: number;
    bearing?: string;
    temperature: number;
    precipitation: number;
    windGusts: number;
    weatherLabel: string;
    soilLabel: string;
  }>;
}

export async function analyzeRouteWithAI(input: AnalyzeRouteInput): Promise<RouteAiVerdict> {
  const ai = getGeminiClient();

  const contextPayload = {
    rota: input.routeName,
    nivelCiclista: input.riderLevel,
    terreno: input.routeData.terrain,
    distanciaTotalKm: input.routeData.totalDistanceKm,
    ganhoElevacaoM: input.routeData.elevationGainM,
    perdaElevacaoM: input.routeData.elevationLossM,
    altitudeMinM: input.routeData.minElevationM,
    altitudeMaxM: input.routeData.maxElevationM,
    saidaPrevista: input.routeData.departureIso,
    duracaoEstimadaHoras: input.routeData.durationHours,
    operadoraPrincipal: input.routeData.operatorName,
    comparativoOperadorasNaRota: input.routeData.operatorSummaries,
    amostrasPorTrecho: input.routeData.samples.map((s) => ({
      km: s.km,
      horarioEstimado: s.etaLabel,
      altitudeM: s.elevation,
      tempC: s.temperature,
      chuvaMmHora: s.precipitation,
      probChuvaPct: s.precipitationProbability,
      chuvaUltimas48hMm: s.rainPast48hMm,
      umidadeSoloPct: s.soilMoisturePct,
      ventoKmh: s.windSpeed,
      rajadaKmh: s.windGusts,
      direcaoVento: s.windCardinal,
      condicao: s.weatherLabel,
      visibilidadeKm: s.visibilityKm,
      riscoCalculado: s.segmentRisk,
    })),
    cidadeBase: input.homeWeather
      ? {
          nome: input.homeWeather.city.name,
          solo: input.homeWeather.soil,
          status: input.homeWeather.trailStatus,
          qualidadeAr: input.homeWeather.airQuality,
          proximas24h: input.homeWeather.hourly.slice(0, 24).map((h) => ({
            hora: h.time,
            temp: h.temperature,
            chuvaMm: h.precipitation,
            probPct: h.precipitationProbability,
            rajadaKmh: h.windGusts,
          })),
        }
      : null,
    cidadesVizinhas: input.neighborsWeather,
  };

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    store: false,
    system_instruction:
      'Você é um especialista brasileiro em meteorologia aplicada ao mountain bike (MTB), cicloturismo e segurança em trilhas. Analise exclusivamente os dados reais fornecidos (múltiplos modelos meteorológicos ECMWF, GFS e ICON, chuva acumulada das últimas 48h, umidade do solo, altitude, vento, rajadas, terreno e clima nas cidades vizinhas). Nunca invente dados que não estejam no JSON. Se houver divergência entre ECMWF/GFS/ICON, aponte explicitamente e reduza a confiança. Seja direto, prático e focado em decisão de pedal seguro em português do Brasil.',
    input: `Analise esta rota de mountain bike e retorne o parecer técnico completo em JSON.\n\nDados reais:\n${JSON.stringify(contextPayload)}`,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: ROUTE_VERDICT_SCHEMA,
    },
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('A IA não retornou conteúdo para esta análise.');
  }

  const parsed = JSON.parse(rawText) as Omit<RouteAiVerdict, 'generatedAt'>;
  return {
    ...parsed,
    generatedAt: new Date().toISOString(),
  };
}

export async function askRouteAssistant(
  question: string,
  history: ChatTurn[],
  routeData: RouteWeatherAnalysisPayload | null,
  homeWeather: CityWeatherPayload | null,
  neighborsSummary: Array<{ name: string; temp: number; rain: number; windGusts: number; label: string }>,
): Promise<string> {
  const ai = getGeminiClient();

  const summaryContext = {
    cidadeBase: homeWeather
      ? {
          nome: homeWeather.city.name,
          operadora: homeWeather.operatorName,
          atual: homeWeather.current,
          solo: homeWeather.soil,
          proximas36h: homeWeather.hourly.slice(0, 36).map((h) => ({
            hora: h.time,
            tempC: h.temperature,
            chuvaMm: h.precipitation,
            probPct: h.precipitationProbability,
            ventoKmh: h.windSpeed,
            rajadaKmh: h.windGusts,
          })),
        }
      : null,
    rotaPlanejada: routeData
      ? {
          terreno: routeData.terrain,
          kmTotal: routeData.totalDistanceKm,
          ganhoElevacaoM: routeData.elevationGainM,
          saida: routeData.departureIso,
          duracaoH: routeData.durationHours,
          operadoras: routeData.operatorSummaries,
          trechos: routeData.samples.map((s) => ({
            km: s.km,
            hora: s.etaLabel,
            elevM: s.elevation,
            tempC: s.temperature,
            chuvaMm: s.precipitation,
            probPct: s.precipitationProbability,
            chuva48hMm: s.rainPast48hMm,
            rajadaKmh: s.windGusts,
            condicao: s.weatherLabel,
          })),
        }
      : null,
    vizinhas: neighborsSummary,
  };

  const compactHistory = history.slice(-6).map((m) => `${m.role === 'user' ? 'Ciclista' : 'Analista'}: ${m.text}`).join('\n');

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    store: false,
    system_instruction:
      'Você é um consultor prático de mountain bike e clima no Brasil. Responda em português do Brasil, em 1 a 2 parágrafos curtos e objetivos (máximo 150 palavras), baseando-se exclusivamente nos dados meteorológicos fornecidos. Não invente previsões fora da janela informada.',
    input: `Contexto meteorológico real:\n${JSON.stringify(summaryContext)}\n\n${compactHistory ? `Histórico recente:\n${compactHistory}\n\n` : ''}Pergunta do ciclista: ${question}`,
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('Não foi possível gerar resposta para sua pergunta.');
  }
  return text;
}
