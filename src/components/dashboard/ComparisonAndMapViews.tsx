import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertCircle, CloudRain, Compass, Layers, RefreshCw, Sparkles, Thermometer } from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { REGIONAL_PRODUCTS, TOURISM_DESTINATIONS, UTTARAKHAND_DISTRICTS } from '../../data/uttarakhandData';
import {
  formatCurrency,
  formatNumber,
  getCategoryDisplayName,
  getDistrictDisplayName,
  getProductDisplayName,
  LanguageCode,
} from '../../lib/i18n';

function sanitizeComparisonError(status: number, rawMessage: string | undefined, language: LanguageCode): string {
  const msg = (rawMessage || '').trim();
  const looksLikeJson = msg.startsWith('{') || msg.includes('"error"') || msg.includes('"status":');
  if (status === 503 || msg.toLowerCase().includes('503') || msg.toLowerCase().includes('unavailable')) {
    return language === 'hi'
      ? 'लाइव Gemini एआई तुलना सेवा अस्थायी रूप से व्यस्त या अनुपलब्ध है (503)। कृपया पुनः प्रयास करें।'
      : 'Live Gemini AI comparison service is temporarily busy or unavailable (503). Please click Retry.';
  }
  if (status === 429 || msg.toLowerCase().includes('429') || msg.toLowerCase().includes('rate limit')) {
    return language === 'hi'
      ? 'Gemini एआई दर सीमा (429) पूरी हो गई है। कृपया कुछ क्षण प्रतीक्षा करें और पुनः प्रयास करें।'
      : 'Gemini AI rate limit reached (429). Please wait briefly and click Retry.';
  }
  if (!looksLikeJson && msg.length > 0 && msg.length < 240) {
    return msg;
  }
  return language === 'hi'
    ? 'अभी Gemini तुलना सारांश तैयार नहीं किया जा सका। कृपया पुनः प्रयास करें।'
    : 'Could not generate Gemini comparison summary right now. Please click Retry.';
}

export const MarketComparisonView: React.FC = () => {
  const { language, t, setActiveProduct, setActiveFiltersSummary } = useApp();
  const [product, setProduct] = useState('Himalayan Apple');
  const [selectedDistricts, setSelectedDistricts] = useState<string[]>(['Nainital', 'Uttarkashi', 'Almora']);
  const [comparisonData, setComparisonData] = useState<
    {
      district: string;
      displayDistrict: string;
      predictedPrice: number;
      movementPct: number;
      demandEnd: number;
      tourismIndex: number;
    }[]
  >([]);
  const [trendSeries, setTrendSeries] = useState<Record<string, string | number>[]>([]);
  const [aiSummary, setAiSummary] = useState<string>('');
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(false);

  useEffect(() => {
    setActiveProduct(product);
    setActiveFiltersSummary(
      `Page=Market Comparison, Product=${product}, Districts=${selectedDistricts.join(' vs ')}`
    );
  }, [product, selectedDistricts, setActiveProduct, setActiveFiltersSummary]);

  const toggleDistrict = (name: string) => {
    setSelectedDistricts((prev) => {
      if (prev.includes(name)) {
        return prev.length > 2 ? prev.filter((d) => d !== name) : prev;
      }
      return prev.length >= 4 ? [...prev.slice(1), name] : [...prev, name];
    });
  };

  useEffect(() => {
    Promise.all(
      selectedDistricts.map(async (dist) => {
        const [pRes, dRes] = await Promise.all([
          fetch('/api/ml/price', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ product, district: dist, horizonDays: 30 }),
          }).then((r) => r.json()),
          fetch('/api/ml/demand', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ product, district: dist, horizonDays: 30 }),
          }).then((r) => r.json()),
        ]);

        const meta = UTTARAKHAND_DISTRICTS.find((u) => u.name === dist);
        const lastDemand = dRes.forecast?.[dRes.forecast.length - 1]?.ensemble_demand ?? 70;
        return {
          district: dist,
          displayDistrict: getDistrictDisplayName(dist, language),
          predictedPrice: pRes.current_reference_price ?? 115,
          movementPct: pRes.expected_movement_pct ?? 0,
          demandEnd: lastDemand,
          tourismIndex: meta?.baseTourismIndex ?? 70,
          priceForecast: pRes.forecast || [],
        };
      })
    )
      .then((rows) => {
        setComparisonData(
          rows.map(({ district, displayDistrict, predictedPrice, movementPct, demandEnd, tourismIndex }) => ({
            district,
            displayDistrict,
            predictedPrice,
            movementPct,
            demandEnd,
            tourismIndex,
          }))
        );

        const len = rows[0]?.priceForecast.length || 0;
        const merged: Record<string, string | number>[] = [];
        for (let i = 0; i < len; i++) {
          const entry: Record<string, string | number> = {
            date: String(rows[0].priceForecast[i]?.date || '').slice(5),
          };
          rows.forEach((r) => {
            entry[r.district] = r.priceForecast[i]?.predicted_price ?? 0;
          });
          merged.push(entry);
        }
        setTrendSeries(merged);
      })
      .catch(() => {});
  }, [product, selectedDistricts, language]);

  const handleAiSummary = async () => {
    setLoadingSummary(true);
    setAiSummary('');
    setSummaryError(null);
    try {
      const res = await fetch('/api/ai/compare-summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ product, districts: selectedDistricts, language }),
      });
      const json = await res.json();
      if (!res.ok) {
        setSummaryError(sanitizeComparisonError(res.status, json?.error, language));
        return;
      }
      setAiSummary(json.summary || (language === 'hi' ? 'सारांश उपलब्ध नहीं है।' : 'Summary unavailable.'));
    } catch {
      setSummaryError(
        language === 'hi'
          ? 'Gemini तुलना सेवा से जुड़ने में नेटवर्क त्रुटि हुई। कृपया पुनः प्रयास करें।'
          : 'Network error reaching Gemini comparison service. Please click Retry.'
      );
    } finally {
      setLoadingSummary(false);
    }
  };

  const lineColors = ['#173F35', '#C5A66A', '#285B48', '#7C5E3C'];

  return (
    <div className="space-y-6">
      <div className="p-4 rounded-2xl bg-[#EFEEE4] dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-[#173F35] dark:text-[#F7F5ED]">{t.comparison.title}</h2>
            <p className="text-xs text-[#252C29]/70 dark:text-[#F2EFE5]/70">{t.comparison.subtitle}</p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={product}
              onChange={(e) => setProduct(e.target.value)}
              className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#101714] border border-[#252C29]/15 text-xs font-medium cursor-pointer"
            >
              {REGIONAL_PRODUCTS.map((p) => (
                <option key={p.id} value={p.name}>
                  {getProductDisplayName(p.name, language)}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleAiSummary}
              disabled={loadingSummary}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#173F35] text-[#F7F5ED] text-xs font-semibold hover:bg-[#285B48] cursor-pointer disabled:opacity-60"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#C5A66A]" />
              {loadingSummary ? t.comparison.summarizing : t.comparison.aiBriefBtn}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {UTTARAKHAND_DISTRICTS.map((d) => {
            const active = selectedDistricts.includes(d.name);
            return (
              <button
                key={d.name}
                type="button"
                onClick={() => toggleDistrict(d.name)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#285B48] text-white'
                    : 'bg-white dark:bg-[#101714] border border-[#252C29]/15 text-[#252C29]/75 dark:text-[#F2EFE5]/75'
                }`}
              >
                {getDistrictDisplayName(d.name, language)}
              </button>
            );
          })}
        </div>
      </div>

      {summaryError && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300/70 dark:border-amber-700/60 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
                {t.comparison.serviceUnavailableTitle}
              </p>
              <p className="text-xs text-amber-800 dark:text-amber-200/85">{summaryError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleAiSummary}
            disabled={loadingSummary}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#173F35] text-[#F7F5ED] text-xs font-semibold hover:bg-[#285B48] cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingSummary ? 'animate-spin' : ''}`} />
            {t.common.retry}
          </button>
        </div>
      )}

      {aiSummary && (
        <div className="p-5 rounded-2xl bg-white dark:bg-[#17211D] border border-[#C5A66A]/45 space-y-2">
          <p className="text-xs font-bold text-[#173F35] dark:text-[#C5A66A]">
            {t.comparison.summaryHeader} ({getProductDisplayName(product, language)})
          </p>
          <p className="text-sm whitespace-pre-line text-[#252C29]/85 dark:text-[#F2EFE5]/85 leading-relaxed">
            {aiSummary}
          </p>
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="p-6 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 space-y-4">
          <h3 className="text-sm font-bold text-[#173F35] dark:text-[#F7F5ED]">{t.comparison.barChartTitle}</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={comparisonData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(128,128,128,0.15)" />
                <XAxis dataKey="displayDistrict" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="predictedPrice" name={t.comparison.colRefPrice} fill="#173F35" radius={[4, 4, 0, 0]} />
                <Bar dataKey="demandEnd" name={t.comparison.colDemand} fill="#C5A66A" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="p-6 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 space-y-4">
          <h3 className="text-sm font-bold text-[#173F35] dark:text-[#F7F5ED]">{t.comparison.lineChartTitle}</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(128,128,128,0.15)" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                {selectedDistricts.map((dist, idx) => (
                  <Line
                    key={dist}
                    type="monotone"
                    dataKey={dist}
                    name={getDistrictDisplayName(dist, language)}
                    stroke={lineColors[idx % lineColors.length]}
                    strokeWidth={2}
                    dot={false}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="p-6 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-[#252C29]/10 dark:border-white/10 text-left text-[#252C29]/65 dark:text-[#F2EFE5]/65">
              <th className="py-2 pr-4">{t.comparison.colDistrict}</th>
              <th className="py-2 pr-4 text-right">{t.comparison.colRefPrice}</th>
              <th className="py-2 pr-4 text-right">{t.comparison.colMovement}</th>
              <th className="py-2 pr-4 text-right">{t.comparison.colDemand}</th>
              <th className="py-2 text-right">{t.comparison.colTourism}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#252C29]/8 dark:divide-white/8 tabular-nums">
            {comparisonData.map((row) => (
              <tr key={row.district} className="h-10">
                <td className="pr-4 font-semibold text-[#173F35] dark:text-[#F7F5ED]">{row.displayDistrict}</td>
                <td className="pr-4 text-right">{formatCurrency(row.predictedPrice, language, 0)}</td>
                <td className="pr-4 text-right">
                  {row.movementPct >= 0 ? '+' : ''}
                  {formatNumber(row.movementPct, language, 1)}%
                </td>
                <td className="pr-4 text-right">{formatNumber(row.demandEnd, language, 1)}</td>
                <td className="text-right">{row.tourismIndex} / 100</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const GeographicHeatmapView: React.FC = () => {
  const { language, t, selectedDistrict, setSelectedDistrict, setActiveFiltersSummary } = useApp();
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  const [layerMode, setLayerMode] = useState<'tourism' | 'demand' | 'elevation'>('tourism');
  const [activeWeather, setActiveWeather] = useState<{
    temperatureC: number;
    precipitationMm: number;
    condition: string;
  } | null>(null);

  const activeDist = UTTARAKHAND_DISTRICTS.find((d) => d.name === selectedDistrict) || UTTARAKHAND_DISTRICTS[1];
  const nearbySpots = TOURISM_DESTINATIONS.filter((td) => td.district === activeDist.name);

  useEffect(() => {
    setActiveFiltersSummary(`Page=Geographic Heatmap, District=${selectedDistrict}, Layer=${layerMode}`);
  }, [selectedDistrict, layerMode, setActiveFiltersSummary]);

  useEffect(() => {
    fetch(`/api/weather?district=${encodeURIComponent(selectedDistrict)}`)
      .then((r) => r.json())
      .then(setActiveWeather)
      .catch(() => {});
  }, [selectedDistrict]);

  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [30.0668, 79.0193],
      zoom: 8,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 16,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    const layerLabel =
      layerMode === 'tourism'
        ? t.heatmap.layerTourism
        : layerMode === 'demand'
        ? t.heatmap.layerDemand
        : t.heatmap.layerElevation;

    UTTARAKHAND_DISTRICTS.forEach((d) => {
      const value =
        layerMode === 'tourism'
          ? d.baseTourismIndex
          : layerMode === 'elevation'
          ? Math.min(98, Math.round(d.elevationM / 22))
          : 60 + ((d.baseTourismIndex + (d.elevationM % 30)) % 35);

      const isSelected = d.name === selectedDistrict;
      const color = isSelected ? '#C5A66A' : value > 80 ? '#173F35' : value > 65 ? '#285B48' : '#738C78';

      const marker = L.circleMarker([d.lat, d.lng], {
        radius: Math.max(10, value / 4.2),
        color: isSelected ? '#101714' : '#ffffff',
        weight: isSelected ? 2.5 : 1.5,
        fillColor: color,
        fillOpacity: 0.78,
      });

      const regionLabel = language === 'hi' ? (d.region === 'Kumaon' ? 'कुमाऊं' : 'गढ़वाल') : d.region;
      marker.bindTooltip(`${getDistrictDisplayName(d.name, language)} (${regionLabel}) — ${layerLabel}: ${value}`, {
        direction: 'top',
      });
      marker.on('click', () => {
        setSelectedDistrict(d.name);
      });
      marker.addTo(group);
    });

    if (layerMode === 'tourism') {
      TOURISM_DESTINATIONS.forEach((spot) => {
        const pin = L.circleMarker([spot.lat, spot.lng], {
          radius: 5,
          color: '#173F35',
          weight: 1.5,
          fillColor: '#F7F5ED',
          fillOpacity: 0.95,
        });
        pin.bindTooltip(`${spot.name} (${getCategoryDisplayName(spot.category, language)}) · ${spot.ecoOpportunityScore}/100`);
        pin.on('click', () => setSelectedDistrict(spot.district));
        pin.addTo(group);
      });
    }
  }, [layerMode, selectedDistrict, setSelectedDistrict, language, t]);

  const activeRegionLabel =
    language === 'hi' ? (activeDist.region === 'Kumaon' ? 'कुमाऊं' : 'गढ़वाल') : activeDist.region;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-2xl bg-[#EFEEE4] dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10">
        <div>
          <h2 className="text-base font-bold text-[#173F35] dark:text-[#F7F5ED]">{t.heatmap.title}</h2>
          <p className="text-xs text-[#252C29]/70 dark:text-[#F2EFE5]/70">{t.heatmap.subtitle}</p>
        </div>

        <div className="flex items-center gap-1.5 bg-white dark:bg-[#101714] p-1 rounded-xl border border-[#252C29]/10">
          <Layers className="w-3.5 h-3.5 ml-2 text-[#285B48]" />
          {(
            [
              { id: 'tourism', label: t.heatmap.layerTourism },
              { id: 'demand', label: t.heatmap.layerDemand },
              { id: 'elevation', label: t.heatmap.layerElevation },
            ] as const
          ).map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => setLayerMode(l.id)}
              className={`px-3 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                layerMode === l.id ? 'bg-[#173F35] text-white' : 'text-[#252C29]/75 dark:text-[#F2EFE5]/75'
              }`}
            >
              {l.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 rounded-2xl overflow-hidden border border-[#252C29]/10 dark:border-white/10 bg-white dark:bg-[#17211D]">
          <div ref={mapContainerRef} className="w-full h-[460px]" />
        </div>

        <div className="lg:col-span-4 p-6 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 space-y-5">
          <div>
            <p className="text-xs text-[#285B48] dark:text-[#C5A66A] font-medium">
              {activeRegionLabel} {t.heatmap.divisionSuffix} ·{' '}
              {language === 'hi' ? activeDist.name : activeDist.hindiName}
            </p>
            <h3 className="text-xl font-bold text-[#173F35] dark:text-[#F7F5ED] mt-1">
              {getDistrictDisplayName(activeDist.name, language)}
            </h3>
            <p className="text-xs text-[#252C29]/70 dark:text-[#F2EFE5]/70 mt-1">{activeDist.tourismFocus}</p>
          </div>

          {activeWeather && (
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[#F7F5ED] dark:bg-[#101714]">
                <div className="flex items-center gap-1.5 text-[#252C29]/65 dark:text-[#F2EFE5]/65">
                  <Thermometer className="w-3.5 h-3.5 text-[#C5A66A]" /> {t.heatmap.liveTemp}
                </div>
                <p className="font-bold tabular-nums text-base mt-1">{activeWeather.temperatureC}°C</p>
              </div>
              <div className="p-3 rounded-xl bg-[#F7F5ED] dark:bg-[#101714]">
                <div className="flex items-center gap-1.5 text-[#252C29]/65 dark:text-[#F2EFE5]/65">
                  <CloudRain className="w-3.5 h-3.5 text-[#285B48]" /> {t.heatmap.rain}
                </div>
                <p className="font-bold tabular-nums text-base mt-1">{activeWeather.precipitationMm} mm</p>
              </div>
            </div>
          )}

          <div className="space-y-2 text-xs">
            <p className="font-semibold text-[#173F35] dark:text-[#F7F5ED]">{t.heatmap.primaryMandis}</p>
            <p className="text-[#252C29]/80 dark:text-[#F2EFE5]/80">{activeDist.primaryMandis.join(' · ')}</p>
          </div>

          <div className="space-y-2 text-xs">
            <p className="font-semibold text-[#173F35] dark:text-[#F7F5ED]">{t.heatmap.signatureProducts}</p>
            <p className="text-[#252C29]/80 dark:text-[#F2EFE5]/80">
              {activeDist.topProducts.map((p) => getProductDisplayName(p, language)).join(' · ')}
            </p>
          </div>

          <div className="space-y-2 text-xs">
            <p className="font-semibold text-[#173F35] dark:text-[#F7F5ED]">{t.heatmap.ecoHotspots}</p>
            {nearbySpots.length === 0 ? (
              <p className="text-[#252C29]/65 dark:text-[#F2EFE5]/65">{t.heatmap.ruralFallback}</p>
            ) : (
              nearbySpots.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between py-1 border-b border-[#252C29]/8 dark:border-white/8"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Compass className="w-3.5 h-3.5 text-[#285B48]" /> {s.name}
                  </span>
                  <span className="tabular-nums font-semibold">{s.ecoOpportunityScore}/100</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
