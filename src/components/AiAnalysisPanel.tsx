import { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import { parseRouteFile } from '../utils/fit';
import type { ChatTurn, RouteAiVerdict, RouteWaypoint, RouteWeatherAnalysisPayload } from '../types';

interface AiAnalysisPanelProps {
  routeName: string;
  routeWeather: RouteWeatherAnalysisPayload | null;
  verdict: RouteAiVerdict | null;
  analyzing: boolean;
  aiError: string | null;
  aiConfigured: boolean | null;
  onRunAnalysis: () => void;
  onGoToRoute: () => void;
  onUploadAndAnalyze: (name: string, pts: RouteWaypoint[], format: 'FIT' | 'GPX') => void;
  chatHistory: ChatTurn[];
  chatLoading: boolean;
  onSendChat: (question: string) => void;
}

const SUGGESTIONS = [
  'Se eu sair 2 horas mais cedo melhora a janela?',
  'Qual calibragem e pneu recomendam para esse solo?',
  'A chuva das últimas 48h compromete singletrack?',
];

export function AiAnalysisPanel({
  routeName,
  routeWeather,
  verdict,
  analyzing,
  aiError,
  aiConfigured,
  onRunAnalysis,
  onGoToRoute,
  onUploadAndAnalyze,
  chatHistory,
  chatLoading,
  onSendChat,
}: AiAnalysisPanelProps) {
  const [question, setQuestion] = useState('');
  const [fileError, setFileError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File) => {
    setFileError(null);
    try {
      const parsed = await parseRouteFile(file);
      onUploadAndAnalyze(parsed.name, parsed.waypoints, parsed.format);
    } catch (err) {
      setFileError(err instanceof Error ? err.message : 'Erro ao ler arquivo .FIT ou .GPX.');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = question.trim();
    if (!q || chatLoading) return;
    onSendChat(q);
    setQuestion('');
  };

  return (
    <div className="space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        accept=".fit,.gpx,.xml,application/gpx+xml,application/octet-stream"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) await handleFile(f);
          if (fileInputRef.current) fileInputRef.current.value = '';
        }}
        className="hidden"
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#0E1D1B]">
            Análise meteorológica com IA
          </h2>
          <p className="text-sm text-[#4C615D] mt-1 max-w-2xl">
            Envie seu arquivo <span className="font-mono font-medium text-[#0E1D1B]">.FIT</span> ou <span className="font-mono font-medium text-[#0E1D1B]">.GPX</span> para cruzar ECMWF, GFS e ICON, chuva acumulada das últimas 48h, altitude e clima em Sumaré, Campinas, Americana e Piracicaba.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={analyzing}
            className="inline-flex w-fit items-center gap-2 rounded-lg border border-[#D1DCD8] bg-white px-4 py-2.5 text-sm font-medium text-[#0E1D1B] hover:bg-[#F7F9F8] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <Upload size={15} />
            Enviar .FIT / .GPX
          </button>
          <button
            type="button"
            onClick={onRunAnalysis}
            disabled={analyzing}
            className="inline-flex w-fit items-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#115E59] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {analyzing ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
            {verdict ? 'Atualizar análise da rota' : 'Gerar parecer da IA'}
          </button>
        </div>
      </div>

      {fileError && (
        <div className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] p-4 text-sm text-[#991B1B]">
          {fileError}
        </div>
      )}

      {aiConfigured === false && (
        <div className="rounded-xl border border-[#F59E0B]/40 bg-[#FFFBEB] p-4 text-sm text-[#92400E]">
          A chave <code className="font-mono font-semibold">GEMINI_API_KEY</code> ainda não está definida no servidor. No servidor Debian, adicione-a no arquivo <code className="font-mono">.env</code> para habilitar o parecer de IA.
        </div>
      )}

      {aiError && (
        <div className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] p-4 text-sm text-[#991B1B]">
          {aiError}
        </div>
      )}

      {analyzing && (
        <div className="rounded-xl border border-[#D1DCD8] bg-white p-10 text-center space-y-3">
          <Loader2 size={26} className="mx-auto animate-spin text-[#0F766E]" />
          <p className="font-display text-lg font-semibold text-[#0E1D1B]">
            Analisando {routeName} ponto a ponto...
          </p>
          <p className="text-xs text-[#5B706C]">
            Comparando ECMWF, GFS e ICON com chuva recente, vento em altitude e cidades vizinhas.
          </p>
        </div>
      )}

      {!analyzing && !verdict && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={async (e) => {
            e.preventDefault();
            setDragging(false);
            const f = e.dataTransfer.files?.[0];
            if (f) await handleFile(f);
          }}
          className={`rounded-xl border border-dashed p-10 text-center space-y-4 transition-colors ${
            dragging ? 'border-[#0F766E] bg-[#EFF7F5]' : 'border-[#B8CAC4] bg-white'
          }`}
        >
          <Upload size={28} className="mx-auto text-[#0F766E]" />
          <div className="max-w-md mx-auto space-y-1.5">
            <p className="font-display text-lg font-semibold text-[#0E1D1B]">
              {routeWeather
                ? 'Clima da rota pronto para avaliação'
                : 'Arraste seu arquivo .FIT ou .GPX aqui'}
            </p>
            <p className="text-sm text-[#4C615D]">
              {routeWeather
                ? `A rota "${routeName}" (${routeWeather.totalDistanceKm} km) já tem dados climáticos carregados. Clique em "Gerar parecer da IA" ou envie outro arquivo.`
                : 'Compatível com arquivos .FIT (Garmin, Wahoo, IGPSport) e .GPX (Strava, Wikiloc). O clima do trajeto e a análise da IA rodam automaticamente.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#115E59]"
            >
              Selecionar .FIT ou .GPX
            </button>
            <button
              type="button"
              onClick={onGoToRoute}
              className="rounded-lg border border-[#D1DCD8] bg-white px-4 py-2 text-sm font-medium text-[#0E1D1B] hover:bg-[#F7F9F8]"
            >
              Desenhar rota no mapa
            </button>
            {routeWeather && (
              <button
                type="button"
                onClick={onRunAnalysis}
                className="rounded-lg bg-[#0E1D1B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1B3330]"
              >
                Analisar agora
              </button>
            )}
          </div>
        </div>
      )}

      {!analyzing && verdict && (
        <div className="space-y-6">
          {/* Verdict Banner */}
          <section
            className={`rounded-xl border p-6 ${
              verdict.verdict === 'liberada'
                ? 'border-[#86EFAC] bg-[#F0FDF4]'
                : verdict.verdict === 'atencao'
                  ? 'border-[#FCD34D] bg-[#FFFBEB]'
                  : 'border-[#FCA5A5] bg-[#FEF2F2]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
              <div className="inline-flex items-center gap-2 font-semibold text-sm">
                {verdict.verdict === 'liberada' ? (
                  <>
                    <ShieldCheck size={18} className="text-[#15803D]" />
                    <span className="text-[#15803D]">{verdict.verdictLabel}</span>
                  </>
                ) : verdict.verdict === 'atencao' ? (
                  <>
                    <AlertTriangle size={18} className="text-[#B45309]" />
                    <span className="text-[#B45309]">{verdict.verdictLabel}</span>
                  </>
                ) : (
                  <>
                    <ShieldAlert size={18} className="text-[#B91C1C]" />
                    <span className="text-[#B91C1C]">{verdict.verdictLabel}</span>
                  </>
                )}
              </div>
              <span className="text-xs font-mono text-[#4C615D]">
                Confiança dos modelos: {verdict.modelConfidence} · {new Date(verdict.generatedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>

            <h3 className="font-display text-2xl font-bold text-[#0E1D1B]">
              {verdict.headline}
            </h3>
            <p className="mt-2 text-sm text-[#1F3532] leading-relaxed max-w-3xl">
              {verdict.summary}
            </p>
          </section>

          {/* Details Grid */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-[#D1DCD8] bg-white p-6 space-y-4">
              <div>
                <h4 className="font-display text-lg font-semibold text-[#0E1D1B]">
                  Condição estimada da trilha
                </h4>
                <p className="mt-1.5 text-sm text-[#354C48] leading-relaxed">
                  {verdict.trailConditions}
                </p>
              </div>
              <div className="border-t border-[#E4EBE8] pt-4">
                <h4 className="font-display text-base font-semibold text-[#0E1D1B]">
                  Melhor janela nas próximas 48h
                </h4>
                <p className="mt-1 text-sm text-[#0F766E] font-medium">
                  {verdict.bestWindow}
                </p>
              </div>
              <div className="border-t border-[#E4EBE8] pt-4">
                <h4 className="font-display text-base font-semibold text-[#0E1D1B]">
                  Concordância entre operadoras
                </h4>
                <p className="mt-1 text-sm text-[#354C48]">
                  {verdict.modelComparisonNote}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-[#D1DCD8] bg-white p-6 space-y-4">
              <div>
                <h4 className="font-display text-lg font-semibold text-[#0E1D1B]">
                  Checklist prático para o pedal
                </h4>
                <ul className="mt-3 space-y-2.5">
                  {verdict.gearChecklist.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2.5 text-sm text-[#1F3532]">
                      <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-[#0F766E]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="border-t border-[#E4EBE8] pt-4">
                <h4 className="font-display text-base font-semibold text-[#0E1D1B]">
                  Rota de fuga e cidades vizinhas
                </h4>
                <p className="mt-1 text-sm text-[#354C48] leading-relaxed">
                  {verdict.escapeTip}
                </p>
              </div>
            </div>
          </div>

          {/* Risks Table */}
          {verdict.risks.length > 0 && (
            <section className="rounded-xl border border-[#D1DCD8] bg-white overflow-hidden">
              <div className="border-b border-[#E4EBE8] px-6 py-4">
                <h4 className="font-display text-lg font-semibold text-[#0E1D1B]">
                  Pontos de atenção ao longo do percurso
                </h4>
              </div>
              <div className="divide-y divide-[#EDF1F0]">
                {verdict.risks.map((risk, idx) => (
                  <div key={idx} className="grid grid-cols-1 gap-2 px-6 py-4 sm:grid-cols-12 sm:items-baseline">
                    <div className="sm:col-span-2 font-mono text-xs text-[#5B706C] tabular-nums">
                      {risk.kmRange}
                    </div>
                    <div className="sm:col-span-2 text-xs font-semibold">
                      <span
                        className={
                          risk.severity === 'alto'
                            ? 'text-[#B91C1C]'
                            : risk.severity === 'moderado'
                              ? 'text-[#B45309]'
                              : 'text-[#15803D]'
                        }
                      >
                        {risk.severity === 'alto'
                          ? 'Risco alto'
                          : risk.severity === 'moderado'
                            ? 'Moderado'
                            : 'Baixo'}
                      </span>
                    </div>
                    <div className="sm:col-span-8 space-y-0.5">
                      <p className="text-sm font-semibold text-[#0E1D1B]">{risk.title}</p>
                      <p className="text-sm text-[#4C615D]">{risk.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Contextual Follow-up Assistant */}
      <section className="rounded-xl border border-[#D1DCD8] bg-white p-6 space-y-4">
        <div>
          <h3 className="font-display text-lg font-semibold text-[#0E1D1B]">
            Tirar dúvida sobre o clima ou a rota
          </h3>
          <p className="text-xs text-[#5B706C] mt-0.5">
            Pergunte sobre horários alternativos, tipo de pneu, vestuário ou condição das cidades próximas.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onSendChat(s)}
              disabled={chatLoading}
              className="rounded-lg border border-[#D1DCD8] bg-[#F8FAF9] px-3 py-1.5 text-xs text-[#0E1D1B] hover:border-[#0F766E]/60 hover:bg-[#F0F7F5] transition-colors disabled:opacity-50"
            >
              {s}
            </button>
          ))}
        </div>

        {chatHistory.length > 0 && (
          <div className="space-y-3 border-t border-[#EDF1F0] pt-4">
            {chatHistory.map((turn, idx) => (
              <div
                key={idx}
                className={`rounded-lg p-3.5 text-sm leading-relaxed ${
                  turn.role === 'user'
                    ? 'bg-[#F0F7F5] text-[#0E1D1B] ml-8'
                    : 'bg-[#F8FAF9] border border-[#E4EBE8] text-[#1F3532] mr-8'
                }`}
              >
                <p className="text-[11px] font-medium text-[#5B706C] mb-1">
                  {turn.role === 'user' ? 'Você' : 'Analista MTB'}
                </p>
                <p className="whitespace-pre-line">{turn.text}</p>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex gap-2">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ex: Vale a pena sair amanhã às 6h?"
            className="flex-1 rounded-lg border border-[#D1DCD8] bg-white px-3.5 py-2.5 text-sm text-[#0E1D1B] placeholder:text-[#6D827E] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/15"
          />
          <button
            type="submit"
            disabled={!question.trim() || chatLoading}
            className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-[#0E1D1B] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#1A312E] transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            {chatLoading ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
            Enviar
          </button>
        </form>
      </section>
    </div>
  );
}
