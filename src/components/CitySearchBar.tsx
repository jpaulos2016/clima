import { useEffect, useRef, useState } from 'react';
import { Crosshair, Loader2, Search, X } from 'lucide-react';
import type { CityLocation } from '../types';

interface CitySearchBarProps {
  currentCity: CityLocation;
  onSelectCity: (city: CityLocation) => void;
}

export function CitySearchBar({ currentCity, onSelectCity }: CitySearchBarProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<CityLocation[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/weather/search?q=${encodeURIComponent(trimmed)}`);
        if (res.ok) {
          const data = (await res.json()) as { results?: CityLocation[] };
          setResults(data.results ?? []);
          setOpen(true);
        }
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  const handleUseLocation = () => {
    setGeoError(null);
    if (!navigator.geolocation) {
      setGeoError('Geolocalização não suportada neste navegador.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        onSelectCity({
          id: `gps-${pos.coords.latitude.toFixed(3)}-${pos.coords.longitude.toFixed(3)}`,
          name: 'Minha localização',
          admin1: `${pos.coords.latitude.toFixed(3)}, ${pos.coords.longitude.toFixed(3)}`,
          country: 'GPS',
          latitude: Number(pos.coords.latitude.toFixed(4)),
          longitude: Number(pos.coords.longitude.toFixed(4)),
        });
        setQuery('');
        setOpen(false);
      },
      () => {
        setLocating(false);
        setGeoError('Não foi possível obter sua localização. Busque sua cidade pelo nome.');
      },
      { enableHighAccuracy: false, timeout: 8000 },
    );
  };

  return (
    <div ref={containerRef} className="relative w-full max-w-xl">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search
            size={16}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5B706C]"
          />
          <input
            type="text"
            value={query}
            onFocus={() => results.length > 0 && setOpen(true)}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Buscar cidade (atual: ${currentCity.name})`}
            aria-label="Buscar cidade"
            className="w-full rounded-lg border border-[#D1DCD8] bg-white py-2.5 pl-10 pr-9 text-sm text-[#0E1D1B] placeholder:text-[#6D827E] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/15 transition-colors"
          />
          {loading ? (
            <Loader2
              size={15}
              className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-[#5B706C]"
            />
          ) : query.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setResults([]);
                setOpen(false);
              }}
              aria-label="Limpar busca"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[#5B706C] hover:text-[#0E1D1B]"
            >
              <X size={14} />
            </button>
          ) : null}
        </div>
        <button
          type="button"
          onClick={handleUseLocation}
          disabled={locating}
          className="flex shrink-0 items-center gap-2 rounded-lg border border-[#D1DCD8] bg-white px-3.5 py-2.5 text-sm font-medium text-[#0E1D1B] hover:border-[#0F766E]/50 hover:bg-[#F8FAF9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] transition-colors whitespace-nowrap disabled:opacity-60"
        >
          {locating ? <Loader2 size={15} className="animate-spin" /> : <Crosshair size={15} />}
          <span className="hidden sm:inline">Usar GPS</span>
        </button>
      </div>

      {geoError && (
        <p className="mt-1.5 text-xs text-[#B45309]">{geoError}</p>
      )}

      {open && results.length > 0 && (
        <div className="absolute left-0 right-0 z-40 mt-1.5 max-h-72 overflow-y-auto rounded-lg border border-[#D1DCD8] bg-white shadow-lg">
          {results.map((city) => (
            <button
              key={city.id}
              type="button"
              onClick={() => {
                onSelectCity(city);
                setQuery('');
                setOpen(false);
              }}
              className="flex w-full items-baseline justify-between gap-4 border-b border-[#EDF1F0] px-4 py-2.5 text-left text-sm last:border-b-0 hover:bg-[#F4F6F5] transition-colors"
            >
              <span className="font-medium text-[#0E1D1B] truncate">{city.name}</span>
              <span className="shrink-0 text-xs text-[#5B706C] tabular-nums">
                {[city.admin1, city.country].filter(Boolean).join(' · ')}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
