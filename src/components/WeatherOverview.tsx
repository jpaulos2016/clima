import { ArrowRight, RefreshCw, ShieldAlert, ShieldCheck, AlertTriangle } from 'lucide-react';
import type {
  CityWeatherPayload,
  OperatorComparisonItem,
  OperatorInfo,
  WeatherOperator,
} from '../types';
import { formatDateShort, formatHourShort } from '../utils/gpx';

const HERO_IMAGE_PATH = '/src/assets/images/hero_mtb_ridge_1797942688424.jpg';

interface WeatherOverviewProps {
  weather: CityWeatherPayload;
  operators: OperatorInfo[];
  comparison: OperatorComparisonItem[];
  activeOperator: WeatherOperator;
  onChangeOperator: (op: WeatherOperator) => void;
  onRefresh: () => void;
  refreshing: boolean;
  onGoToRoute: () => void;
}

function StatusBadgeText({ level, label }: { level: 'ideal' | 'atencao' | 'risco'; label: string }) {
  if (level === 'ideal') {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#86EFAC]">
        <ShieldCheck size={16} />
        {label}
      </span>
    );
  }
  if (level === 'atencao') {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#FCD34D]">
        <AlertTriangle size={16} />
        {label}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#FCA5A5]">
      <ShieldAlert size={16} />
      {label}
    </span>
  );
}

function HourlyRainChart({ weather }: { weather: CityWeatherPayload }) {
  const hours = weather.hourly.slice(0, 24);
  if (hours.length < 2) return null;

  const width = 920;
  const height = 220;
  const padL = 42;
  const padR = 42;
  const padT = 22;
  const padB = 34;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const temps = hours.map((h) => h.temperature);
  const minT = Math.floor(Math.min(...temps) - 2);
  const maxT = Math.ceil(Math.max(...temps) + 2);
  const maxRain = Math.max(4, ...hours.map((h) => h.precipitation));

  const xAt = (i: number) => padL + (i / (hours.length - 1)) * innerW;
  const yTemp = (t: number) => padT + innerH - ((t - minT) / Math.max(1, maxT - minT)) * innerH;
  const barW = Math.max(8, innerW / hours.length - 6);

  const linePath = hours
    .map((h, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yTemp(h.temperature).toFixed(1)}`)
    .join(' ');

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full min-w-[640px] h-auto"
        role="img"
        aria-label="Previsão horária de temperatura e chuva para as próximas 24 horas"
      >
        {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
          const y = padT + innerH * frac;
          const tLabel = Math.round(maxT - frac * (maxT - minT));
          const rLabel = (maxRain * (1 - frac)).toFixed(1);
          return (
            <g key={frac}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#E4EBE8" strokeWidth="1" />
              <text x={padL - 8} y={y + 4} textAnchor="end" fill="#5B706C" fontSize="11" className="font-mono">
                {tLabel}°
              </text>
              <text x={width - padR + 8} y={y + 4} textAnchor="start" fill="#0F766E" fontSize="11" className="font-mono">
                {rLabel}mm
              </text>
            </g>
          );
        })}

        {hours.map((h, i) => {
          const barH = Math.max(h.precipitation > 0 ? 3 : 0, (h.precipitation / maxRain) * innerH);
          const x = xAt(i) - barW / 2;
          const y = padT + innerH - barH;
          return (
            <g key={h.time}>
              {barH > 0 && (
                <rect x={x} y={y} width={barW} height={barH} rx="2" fill="#0F766E" opacity="0.28" />
              )}
              {h.precipitationProbability >= 35 && (
                <text
                  x={xAt(i)}
                  y={Math.max(padT + 10, y - 4)}
                  textAnchor="middle"
                  fill="#0F766E"
                  fontSize="9"
                  className="font-mono"
                >
                  {h.precipitationProbability}%
                </text>
              )}
              {i % 3 === 0 && (
                <text x={xAt(i)} y={height - 10} textAnchor="middle" fill="#4C615D" fontSize="11" className="font-mono">
                  {formatHourShort(h.time)}
                </text>
              )}
            </g>
          );
        })}

        <path d={linePath} fill="none" stroke="#0E1D1B" strokeWidth="2.2" strokeLinejoin="round" />

        {hours.map((h, i) =>
          i % 3 === 0 ? (
            <circle key={`pt-${h.time}`} cx={xAt(i)} cy={yTemp(h.temperature)} r="3.2" fill="#FFFFFF" stroke="#0E1D1B" strokeWidth="2" />
          ) : null,
        )}
      </svg>
    </div>
  );
}

export function WeatherOverview({
  weather,
  operators,
  comparison,
  activeOperator,
  onChangeOperator,
  onRefresh,
  refreshing,
  onGoToRoute,
}: WeatherOverviewProps) {
  const today = weather.daily[0];
  const soilTextColor =
    weather.soil.level === 'lama_pesada'
      ? 'text-[#B91C1C]'
      : weather.soil.level === 'lama_leve'
        ? 'text-[#B45309]'
        : 'text-[#15803D]';

  return (
    <div className="space-y-8">
      {/* Primary Hero Anchor with Atmospheric Photography + Measured Contrast Scrim */}
      <section className="relative overflow-hidden rounded-xl border border-[#D1DCD8] bg-[#0F2421]">
        <img
          src={HERO_IMAGE_PATH}
          alt="Trilha de mountain bike em crista de montanha com névoa ao amanhecer"
          referrerPolicy="no-referrer"
          className="h-[340px] sm:h-[360px] w-full object-cover object-center opacity-85"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#091715]/92 via-[#091715]/55 to-[#091715]/25" />

        <div className="absolute inset-0 flex flex-col justify-between p-6 sm:p-8 text-white">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-white/80 font-mono tabular-nums">
              <span>{weather.city.admin1 ? `${weather.city.name}, ${weather.city.admin1}` : weather.city.name}</span>
              <span aria-hidden="true">·</span>
              <span>{weather.city.elevation ? `${weather.city.elevation} m alt.` : `${weather.city.latitude.toFixed(2)}, ${weather.city.longitude.toFixed(2)}`}</span>
              <span aria-hidden="true">·</span>
              <span>Operadora {weather.operatorName}</span>
            </div>
            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-black/25 px-3 py-1.5 text-xs font-medium text-white hover:bg-black/40 transition-colors whitespace-nowrap shrink-0 backdrop-blur-sm disabled:opacity-60"
            >
              <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
              Atualizar dados
            </button>
          </div>

          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl space-y-2">
              <StatusBadgeText level={weather.trailStatus.level} label={weather.trailStatus.label} />
              <div className="flex items-baseline gap-4">
                <h1 className="font-display text-5xl sm:text-6xl font-bold tracking-tight tabular-nums leading-none">
                  {Math.round(weather.current.temperature)}°C
                </h1>
                <div className="space-y-0.5 text-sm text-white/85">
                  <p className="font-medium">{weather.current.weatherLabel}</p>
                  <p className="text-xs text-white/75 tabular-nums">
                    Sensação {Math.round(weather.current.apparentTemperature)}°C
                    {today ? ` · Máx ${Math.round(today.tempMax)}° / Mín ${Math.round(today.tempMin)}°` : ''}
                  </p>
                </div>
              </div>
              <p className="text-sm text-white/85 max-w-xl leading-relaxed">
                {weather.trailStatus.summary}
              </p>
            </div>

            <button
              type="button"
              onClick={onGoToRoute}
              className="inline-flex w-fit items-center gap-2 rounded-lg bg-[#0F766E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#115E59] transition-colors whitespace-nowrap shrink-0"
            >
              Planejar e analisar rota
              <ArrowRight size={16} />
            </button>
          </div>
        </div>
      </section>

      {/* Full-Width Key MTB Weather Strip (Single-Elevation, Hairline Divided) */}
      <section className="rounded-xl border border-[#D1DCD8] bg-white">
        <div className="grid grid-cols-2 divide-x divide-y divide-[#E4EBE8] md:grid-cols-4 md:divide-y-0">
          <div className="p-5">
            <p className="text-xs font-medium text-[#5B706C]">Condição do solo</p>
            <p className={`mt-1 font-display text-lg font-semibold ${soilTextColor}`}>
              {weather.soil.label}
            </p>
            <p className="mt-1 text-xs text-[#4C615D] tabular-nums">
              Chuva 24h: {weather.soil.rainPast24hMm} mm · 48h: {weather.soil.rainPast48hMm} mm
            </p>
          </div>
          <div className="p-5">
            <p className="text-xs font-medium text-[#5B706C]">Vento e rajadas</p>
            <p className="mt-1 font-display text-lg font-semibold text-[#0E1D1B] tabular-nums">
              {weather.current.windSpeed} km/h · {weather.current.windCardinal}
            </p>
            <p className="mt-1 text-xs text-[#4C615D] tabular-nums">
              Rajadas até {weather.current.windGusts} km/h
            </p>
          </div>
          <div className="p-5">
            <p className="text-xs font-medium text-[#5B706C]">Umidade e pressão</p>
            <p className="mt-1 font-display text-lg font-semibold text-[#0E1D1B] tabular-nums">
              {weather.current.humidity}% · {weather.current.pressure} hPa
            </p>
            <p className="mt-1 text-xs text-[#4C615D] tabular-nums">
              Ponto de orvalho {weather.current.dewPoint}°C · Nuvens {weather.current.cloudCover}%
            </p>
          </div>
          <div className="p-5">
            <p className="text-xs font-medium text-[#5B706C]">Visibilidade e ar</p>
            <p className="mt-1 font-display text-lg font-semibold text-[#0E1D1B] tabular-nums">
              {weather.current.visibilityKm != null ? `${weather.current.visibilityKm} km` : 'Normal'}
              {weather.airQuality?.aqi != null ? ` · AQI ${weather.airQuality.aqi}` : ''}
            </p>
            <p className="mt-1 text-xs text-[#4C615D] tabular-nums">
              {weather.airQuality ? `Ar ${weather.airQuality.aqiLabel.toLowerCase()}` : 'Sem leitura de ar'}
              {weather.current.uvIndex != null ? ` · UV ${weather.current.uvIndex}` : ''}
            </p>
          </div>
        </div>
        <div className="border-t border-[#E4EBE8] px-5 py-3 text-xs text-[#4C615D]">
          <strong className="font-medium text-[#0E1D1B]">Leitura do solo:</strong> {weather.soil.description}
          {weather.soil.soilMoisturePct != null ? ` (umidade superficial estimada: ${weather.soil.soilMoisturePct}%).` : ''}
        </div>
      </section>

      {/* Operator Selector + 24h Chart */}
      <section className="rounded-xl border border-[#D1DCD8] bg-white p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-[#E4EBE8] pb-4 mb-5">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#0E1D1B]">
              Evolução nas próximas 24 horas
            </h2>
            <p className="text-xs text-[#5B706C] mt-0.5">
              Linha preta: temperatura (°C) · Barras: chuva (mm/h) e probabilidade acima de 35%
            </p>
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-[#EFF3F1] p-1 w-fit">
            {operators.map((op) => {
              const active = op.id === activeOperator;
              return (
                <button
                  key={op.id}
                  type="button"
                  onClick={() => onChangeOperator(op.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-[#0E1D1B] shadow-xs'
                      : 'text-[#4C615D] hover:text-[#0E1D1B]'
                  }`}
                >
                  {op.name}
                </button>
              );
            })}
          </div>
        </div>

        <HourlyRainChart weather={weather} />
      </section>

      {/* Side-by-side Operator Comparison & 5-Day Forecast */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-7 rounded-xl border border-[#D1DCD8] bg-white p-6 flex flex-col">
          <div className="mb-4">
            <h2 className="font-display text-xl font-semibold text-[#0E1D1B]">
              Comparativo entre operadoras
            </h2>
            <p className="text-xs text-[#5B706C] mt-0.5">
              Compare ECMWF, GFS e ICON ao mesmo tempo para identificar divergências antes de sair
            </p>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-[#D1DCD8] text-left text-xs font-medium text-[#5B706C]">
                  <th className="py-2.5 pr-3">Modelo</th>
                  <th className="py-2.5 px-3 text-right">Temp.</th>
                  <th className="py-2.5 px-3 text-right">Chuva 6h</th>
                  <th className="py-2.5 px-3 text-right">Chuva 24h</th>
                  <th className="py-2.5 px-3 text-right">Prob. máx.</th>
                  <th className="py-2.5 pl-3 text-right">Rajada</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF1F0]">
                {comparison.map((item) => {
                  const isActive = item.operator === activeOperator;
                  return (
                    <tr
                      key={item.operator}
                      onClick={() => onChangeOperator(item.operator)}
                      className={`cursor-pointer transition-colors ${
                        isActive ? 'bg-[#F0F7F5]' : 'hover:bg-[#F7F9F8]'
                      }`}
                    >
                      <td className="py-3 pr-3">
                        <div className="font-medium text-[#0E1D1B]">
                          {item.operatorName}
                          {isActive ? ' · ativa' : ''}
                        </div>
                        <div className="text-xs text-[#5B706C]">{item.agency}</div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#0E1D1B]">
                        {item.available && item.temperature != null ? `${item.temperature}°` : '—'}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#0E1D1B]">
                        {item.available && item.precipitationNext6hMm != null ? `${item.precipitationNext6hMm} mm` : '—'}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#0E1D1B]">
                        {item.available && item.precipitationNext24hMm != null ? `${item.precipitationNext24hMm} mm` : '—'}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#0F766E]">
                        {item.available && item.maxPopNext24h != null ? `${item.maxPopNext24h}%` : '—'}
                      </td>
                      <td className="py-3 pl-3 text-right font-mono tabular-nums text-[#0E1D1B]">
                        {item.available && item.windGusts != null ? `${item.windGusts} km/h` : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-4 text-xs text-[#5B706C]">
            Clique em qualquer linha acima para definir a operadora ativa em todo o painel e no planejamento de rota.
          </p>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-[#D1DCD8] bg-white p-6 flex flex-col">
          <div className="mb-4">
            <h2 className="font-display text-xl font-semibold text-[#0E1D1B]">
              Próximos 5 dias
            </h2>
            <p className="text-xs text-[#5B706C] mt-0.5">
              Resumo diário de temperatura, chuva acumulada e vento ({weather.operatorName})
            </p>
          </div>
          <div className="divide-y divide-[#EDF1F0] flex-1">
            {weather.daily.map((day, i) => (
              <div key={day.date} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#0E1D1B] capitalize">
                    {i === 0 ? 'Hoje' : formatDateShort(day.date)}
                  </p>
                  <p className="text-xs text-[#5B706C] truncate">{day.weatherLabel}</p>
                </div>
                <div className="flex items-center gap-4 shrink-0 font-mono text-xs tabular-nums">
                  <span className="text-[#0F766E]">
                    {day.precipitationSum} mm · {day.precipitationProbabilityMax}%
                  </span>
                  <span className="text-[#0E1D1B] font-medium">
                    {Math.round(day.tempMin)}° / {Math.round(day.tempMax)}°
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
