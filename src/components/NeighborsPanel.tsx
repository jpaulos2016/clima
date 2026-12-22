import { ArrowUpRight, Compass, MapPin } from 'lucide-react';
import type { CityLocation, CityWeatherPayload } from '../types';

interface NeighborsPanelProps {
  homeWeather: CityWeatherPayload;
  neighbors: CityWeatherPayload[];
  onSelectCity: (city: CityLocation) => void;
  onPlanRouteTo: (target: CityLocation) => void;
}

function RiskText({ level, label }: { level: 'ideal' | 'atencao' | 'risco'; label: string }) {
  const cls =
    level === 'ideal'
      ? 'text-[#15803D]'
      : level === 'atencao'
        ? 'text-[#B45309]'
        : 'text-[#B91C1C]';
  return <span className={`font-medium ${cls}`}>{label}</span>;
}

export function NeighborsPanel({
  homeWeather,
  neighbors,
  onSelectCity,
  onPlanRouteTo,
}: NeighborsPanelProps) {
  const rainingNeighbors = neighbors.filter((n) => n.current.precipitation >= 0.5);
  const stormNeighbors = neighbors.filter((n) => n.trailStatus.level === 'risco');

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#0E1D1B]">
            Clima nas cidades vizinhas
          </h2>
          <p className="text-sm text-[#4C615D] mt-1 max-w-2xl">
            Referência regional ao redor de {homeWeather.city.name} pela operadora {homeWeather.operatorName}. Útil para notar frentes de chuva se aproximando ou escolher uma região mais seca para pedalar.
          </p>
        </div>
        <div className="text-xs font-mono text-[#5B706C] tabular-nums shrink-0">
          {stormNeighbors.length > 0
            ? `${stormNeighbors.length} em alerta de risco · ${rainingNeighbors.length} com chuva`
            : rainingNeighbors.length > 0
              ? `${rainingNeighbors.length} de ${neighbors.length} com chuva agora`
              : `Sem chuva ativa nas ${neighbors.length} cidades próximas`}
        </div>
      </div>

      {neighbors.length === 0 ? (
        <div className="rounded-xl border border-[#D1DCD8] bg-white p-10 text-center">
          <Compass size={24} className="mx-auto text-[#5B706C]" />
          <p className="mt-3 text-sm font-medium text-[#0E1D1B]">
            Nenhuma cidade vizinha retornada para este ponto.
          </p>
          <p className="mt-1 text-xs text-[#5B706C]">
            Tente buscar uma cidade polo próxima na barra de pesquisa acima.
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-[#D1DCD8] bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-[#D1DCD8] bg-[#F8FAF9] text-left text-xs font-medium text-[#5B706C]">
                  <th className="py-3 px-5">Cidade / Direção</th>
                  <th className="py-3 px-3 text-right">Temp.</th>
                  <th className="py-3 px-3 text-right">Chuva agora</th>
                  <th className="py-3 px-3 text-right">Chuva 48h</th>
                  <th className="py-3 px-3 text-right">Rajada</th>
                  <th className="py-3 px-3">Solo estimado</th>
                  <th className="py-3 px-3">Trilha</th>
                  <th className="py-3 px-5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF1F0]">
                {neighbors.map((nb) => (
                  <tr key={nb.city.id} className="hover:bg-[#F7F9F8] transition-colors">
                    <td className="py-3.5 px-5">
                      <div className="font-semibold text-[#0E1D1B]">{nb.city.name}</div>
                      <div className="text-xs text-[#5B706C] font-mono tabular-nums">
                        {nb.city.bearing ? `${nb.city.bearing} · ` : ''}
                        {nb.city.distanceKm != null ? `${nb.city.distanceKm} km` : 'Região'}
                        {nb.city.elevation ? ` · ${nb.city.elevation} m` : ''}
                      </div>
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums text-[#0E1D1B] font-medium">
                      {nb.current.temperature}°C
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums text-[#0E1D1B]">
                      {nb.current.precipitation} mm
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums text-[#4C615D]">
                      {nb.soil.rainPast48hMm} mm
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums text-[#0E1D1B]">
                      {nb.current.windGusts} km/h
                    </td>
                    <td className="py-3.5 px-3 text-xs text-[#0E1D1B]">
                      {nb.soil.label}
                    </td>
                    <td className="py-3.5 px-3 text-xs">
                      <RiskText level={nb.trailStatus.level} label={nb.trailStatus.label} />
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      <div className="inline-flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => onSelectCity(nb.city)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#4C615D] hover:text-[#0E1D1B] whitespace-nowrap"
                        >
                          <MapPin size={13} />
                          Definir base
                        </button>
                        <button
                          type="button"
                          onClick={() => onPlanRouteTo(nb.city)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] hover:text-[#115E59] whitespace-nowrap"
                        >
                          Traçar rota
                          <ArrowUpRight size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Regional Reading Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-[#D1DCD8] bg-white p-5">
          <p className="text-xs font-medium text-[#5B706C]">Mais seca nas últimas 48h</p>
          {(() => {
            const driest = [...neighbors].sort((a, b) => a.soil.rainPast48hMm - b.soil.rainPast48hMm)[0];
            if (!driest) return <p className="mt-2 text-sm text-[#4C615D]">Sem dados</p>;
            return (
              <>
                <p className="mt-1 font-display text-lg font-semibold text-[#0E1D1B]">{driest.city.name}</p>
                <p className="mt-1 text-xs text-[#4C615D] font-mono tabular-nums">
                  {driest.soil.rainPast48hMm} mm acumulados · {driest.soil.label}
                </p>
              </>
            );
          })()}
        </div>

        <div className="rounded-xl border border-[#D1DCD8] bg-white p-5">
          <p className="text-xs font-medium text-[#5B706C]">Maior rajada na região</p>
          {(() => {
            const windiest = [...neighbors].sort((a, b) => b.current.windGusts - a.current.windGusts)[0];
            if (!windiest) return <p className="mt-2 text-sm text-[#4C615D]">Sem dados</p>;
            return (
              <>
                <p className="mt-1 font-display text-lg font-semibold text-[#0E1D1B]">{windiest.city.name}</p>
                <p className="mt-1 text-xs text-[#4C615D] font-mono tabular-nums">
                  {windiest.current.windGusts} km/h · direção {windiest.current.windCardinal}
                </p>
              </>
            );
          })()}
        </div>

        <div className="rounded-xl border border-[#D1DCD8] bg-white p-5">
          <p className="text-xs font-medium text-[#5B706C]">Maior acumulado recente</p>
          {(() => {
            const wettest = [...neighbors].sort((a, b) => b.soil.rainPast48hMm - a.soil.rainPast48hMm)[0];
            if (!wettest) return <p className="mt-2 text-sm text-[#4C615D]">Sem dados</p>;
            return (
              <>
                <p className="mt-1 font-display text-lg font-semibold text-[#0E1D1B]">{wettest.city.name}</p>
                <p className="mt-1 text-xs text-[#4C615D] font-mono tabular-nums">
                  {wettest.soil.rainPast48hMm} mm em 48h · {wettest.soil.label}
                </p>
              </>
            );
          })()}
        </div>
      </div>
    </div>
  );
}
