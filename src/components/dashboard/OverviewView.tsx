import React, { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowUpRight, CloudRain, Compass, Thermometer, Wind } from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { REGIONAL_PRODUCTS, TOURISM_DESTINATIONS, UTTARAKHAND_DISTRICTS } from '../../data/uttarakhandData';
import {
  listMarketObservations,
  listNotifications,
  MarketObservationRecord,
  NotificationRecord,
} from '../../lib/firestoreService';
import {
  formatCurrency,
  formatNumber,
  getDistrictDisplayName,
  getProductDisplayName,
} from '../../lib/i18n';

interface WeatherData {
  district: string;
  temperatureC: number;
  windSpeedKmh: number;
  precipitationMm: number;
  humidityPct: number;
  condition: string;
  source: string;
  dailyForecast: { date: string; tempMaxC: number; tempMinC: number; precipMm: number }[];
}

interface RecommendationItem {
  id: string;
  title: string;
  explanation: string;
  supportingData: string;
  priority: string;
  engineMode: string;
}

export const OverviewView: React.FC = () => {
  const {
    user,
    profile,
    language,
    t,
    selectedDistrict,
    setActiveProduct,
    setActiveHorizonDays,
    setActiveFiltersSummary,
    setAssistantOpen,
    setAssistantMinimized,
    marketDataVersion,
    navigate,
  } = useApp();
  const [horizonDays, setHorizonDays] = useState<number>(30);
  const [customRange, setCustomRange] = useState({ start: '', end: '' });
  const [selectedProduct, setSelectedProduct] = useState('Himalayan Apple');
  const [loading, setLoading] = useState(true);
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [demandSeries, setDemandSeries] = useState<{ date: string; ensemble_demand: number; xgboost_demand: number }[]>([]);
  const [priceSeries, setPriceSeries] = useState<{ date: string; predicted_price: number; historical_avg: number }[]>([]);
  const [recommendations, setRecommendations] = useState<RecommendationItem[]>([]);
  const [engineMode, setEngineMode] = useState('SAMPLE_STATISTICAL_BASELINE');
  const [recentNotifs, setRecentNotifs] = useState<NotificationRecord[]>([]);
  const [userObservations, setUserObservations] = useState<MarketObservationRecord[]>([]);

  useEffect(() => {
    setActiveProduct(selectedProduct);
    setActiveHorizonDays(horizonDays);
    setActiveFiltersSummary(
      `Page=Overview, District=${selectedDistrict}, Product=${selectedProduct}, Horizon=${horizonDays}d`
    );
  }, [selectedDistrict, selectedProduct, horizonDays, setActiveProduct, setActiveHorizonDays, setActiveFiltersSummary]);

  useEffect(() => {
    if (!user?.uid) return;
    let cancelled = false;
    listMarketObservations(user.uid)
      .then((rows) => {
        if (!cancelled) setUserObservations(rows);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user?.uid, marketDataVersion]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    Promise.all([
      fetch(`/api/weather?district=${encodeURIComponent(selectedDistrict)}`).then((r) => r.json()),
      fetch('/api/ml/demand', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ product: selectedProduct, district: selectedDistrict, horizonDays }),
      }).then((r) => r.json()),
      fetch('/api/ml/price', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ product: selectedProduct, district: selectedDistrict, horizonDays }),
      }).then((r) => r.json()),
      fetch('/api/ml/recommendations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          district: selectedDistrict,
          language,
          preferredProducts: profile?.preferredProducts || [
            'Himalayan Apple',
            'Raw Forest Honey',
            'Mandua (Finger Millet)',
          ],
        }),
      }).then((r) => r.json()),
    ])
      .then(([wData, dData, pData, rData]) => {
        if (cancelled) return;
        setWeather(wData);
        setDemandSeries(dData.forecast || []);
        setPriceSeries(pData.forecast || []);
        setEngineMode(dData.mode || 'SAMPLE_STATISTICAL_BASELINE');
        setRecommendations(rData.recommendations || []);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    if (user?.uid) {
      listNotifications(user.uid)
        .then((n) => {
          if (!cancelled) setRecentNotifs(n.slice(0, 4));
        })
        .catch(() => {});
    }

    return () => {
      cancelled = true;
    };
  }, [selectedDistrict, selectedProduct, horizonDays, language, profile?.preferredProducts, user?.uid]);

  const districtMeta = UTTARAKHAND_DISTRICTS.find((d) => d.name === selectedDistrict) || UTTARAKHAND_DISTRICTS[1];
  const latestDemand = demandSeries[demandSeries.length - 1]?.ensemble_demand ?? 74;
  const latestPrice = priceSeries[priceSeries.length - 1]?.predicted_price ?? 118;
  const districtTourism = TOURISM_DESTINATIONS.filter((td) => td.district === selectedDistrict);
  const tourismScore = districtTourism[0]?.ecoOpportunityScore ?? districtMeta.baseTourismIndex;
  const matchingDistrictObs = userObservations.filter(
    (obs) => obs.district === selectedDistrict || obs.product === selectedProduct
  );
  const latestMatchingObs = matchingDistrictObs[0] || userObservations[0] || null;

  const districtComparisonBars = UTTARAKHAND_DISTRICTS.slice(0, 6).map((d) => ({
    district: getDistrictDisplayName(d.name, language).replace(' Garhwal', '').replace(' गढ़वाल', ''),
    tourism: d.baseTourismIndex,
    elevationScore: Math.round(d.elevationM / 25),
  }));

  const districtDisplay = getDistrictDisplayName(selectedDistrict, language);
  const productDisplay = getProductDisplayName(selectedProduct, language);
  const regionDisplay =
    language === 'hi' ? (districtMeta.region === 'Kumaon' ? 'कुमाऊं' : 'गढ़वाल') : districtMeta.region;

  return (
    <div className="space-y-6">
      {/* Transparent Data Provenance & Filter Strip */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-4 rounded-2xl bg-[#EFEEE4] dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10">
        <div className="space-y-0.5">
          <p className="text-xs font-semibold text-[#173F35] dark:text-[#C5A66A]">
            {engineMode === 'FASTAPI_ML_SERVICE' ? t.common.fastApiActive : t.common.sampleBaselineActive}
          </p>
          <p className="text-xs text-[#252C29]/70 dark:text-[#F2EFE5]/70">
            {t.overview.monitoringPrefix} {districtDisplay} ({regionDisplay}) · {t.overview.primaryMandis}:{' '}
            {districtMeta.primaryMandis.join(', ')}
            {userObservations.length > 0 &&
              ` · ${formatNumber(userObservations.length, language, 0)} ${
                userObservations.length === 1 ? t.overview.fieldObsSingular : t.overview.fieldObsPlural
              }`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label={t.markets.product}
            value={selectedProduct}
            onChange={(e) => setSelectedProduct(e.target.value)}
            className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#101714] border border-[#252C29]/15 dark:border-white/15 text-xs font-medium cursor-pointer"
          >
            {REGIONAL_PRODUCTS.map((p) => (
              <option key={p.id} value={p.name}>
                {getProductDisplayName(p.name, language)}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-white dark:bg-[#101714] border border-[#252C29]/10 dark:border-white/10">
            {[7, 15, 30, 90].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setHorizonDays(d)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  horizonDays === d
                    ? 'bg-[#173F35] text-[#F7F5ED]'
                    : 'text-[#252C29]/70 dark:text-[#F2EFE5]/70 hover:text-[#173F35]'
                }`}
              >
                {d}
                {t.common.daysShort}
              </button>
            ))}
          </div>

          <input
            type="date"
            aria-label={t.markets.obsDate}
            value={customRange.start}
            onChange={(e) => {
              setCustomRange((r) => ({ ...r, start: e.target.value }));
              if (e.target.value && customRange.end) {
                const diff = Math.max(
                  7,
                  Math.min(
                    90,
                    Math.round((new Date(customRange.end).getTime() - new Date(e.target.value).getTime()) / 86400000)
                  )
                );
                if (!Number.isNaN(diff)) setHorizonDays(diff);
              }
            }}
            className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#101714] border border-[#252C29]/15 dark:border-white/15 text-xs"
          />
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10">
          <p className="text-xs text-[#252C29]/65 dark:text-[#F2EFE5]/65">{t.overview.monitoredProducts}</p>
          <p className="text-2xl font-bold tabular-nums text-[#173F35] dark:text-[#F7F5ED] mt-1">
            {REGIONAL_PRODUCTS.length} {t.overview.commoditiesCount}
          </p>
          <p className="text-xs text-[#285B48] dark:text-[#A8B99A] mt-2">
            {latestMatchingObs
              ? `${t.overview.latestLog}: ${getProductDisplayName(latestMatchingObs.product, language)} ${formatCurrency(
                  latestMatchingObs.pricePerKg,
                  language,
                  0
                )}/${t.common.kgUnit}`
              : `${t.overview.topIn} ${districtDisplay}: ${getProductDisplayName(districtMeta.topProducts[0], language)}`}
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10">
          <p className="text-xs text-[#252C29]/65 dark:text-[#F2EFE5]/65">
            {t.overview.projectedDemand} ({horizonDays}
            {t.common.daysShort})
          </p>
          <p className="text-2xl font-bold tabular-nums text-[#173F35] dark:text-[#F7F5ED] mt-1">
            {loading ? '—' : `${formatNumber(latestDemand, language, 1)} pts`}
          </p>
          <p className="text-xs text-[#252C29]/65 dark:text-[#F2EFE5]/65 mt-2">
            {productDisplay} ·{' '}
            {engineMode === 'FASTAPI_ML_SERVICE' ? t.common.fastApiModeShort : t.common.sampleModeShort}
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10">
          <p className="text-xs text-[#252C29]/65 dark:text-[#F2EFE5]/65">
            {t.overview.projectedPrice} ({horizonDays}
            {t.common.daysShort})
          </p>
          <p className="text-2xl font-bold tabular-nums text-[#173F35] dark:text-[#F7F5ED] mt-1">
            {loading ? '—' : `${formatCurrency(latestPrice, language, 2)} / ${t.common.kgUnit}`}
          </p>
          <p className="text-xs text-[#252C29]/65 dark:text-[#F2EFE5]/65 mt-2">
            {districtDisplay} {t.overview.mandiEstimate} ({formatNumber(userObservations.length, language, 0)}{' '}
            {t.overview.userRecords})
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10">
          <p className="text-xs text-[#252C29]/65 dark:text-[#F2EFE5]/65">{t.overview.ecoTourismIndex}</p>
          <p className="text-2xl font-bold tabular-nums text-[#173F35] dark:text-[#F7F5ED] mt-1">
            {tourismScore} / 100
          </p>
          <p className="text-xs text-[#285B48] dark:text-[#A8B99A] mt-2">{districtMeta.tourismFocus.split('&')[0]}</p>
        </div>
      </div>

      {/* Main Charts Row */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 p-6 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-[#173F35] dark:text-[#F7F5ED]">
                {t.overview.demandTrajectory} — {productDisplay}
              </h2>
              <p className="text-xs text-[#252C29]/65 dark:text-[#F2EFE5]/65">
                {districtDisplay} · {t.overview.nextDays} {horizonDays} {t.common.daysUnit} (
                {engineMode === 'FASTAPI_ML_SERVICE' ? t.common.fastApiModeShort : t.common.sampleModeShort})
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('demand')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#285B48] dark:text-[#C5A66A] hover:underline cursor-pointer"
            >
              {t.overview.fullModelView} <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="h-64">
            {loading ? (
              <div className="w-full h-full rounded-xl bg-[#EFEEE4] dark:bg-white/5 animate-pulse" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={demandSeries}>
                  <defs>
                    <linearGradient id="demandGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#285B48" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#285B48" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(128,128,128,0.15)" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} tickFormatter={(v) => String(v).slice(5)} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="ensemble_demand"
                    name={t.overview.ensembleDemandName}
                    stroke="#173F35"
                    fill="url(#demandGrad)"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Live Open-Meteo Weather Card */}
        <div className="lg:col-span-5 p-6 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#173F35] dark:text-[#F7F5ED]">
                {t.overview.weatherOverview} — {districtDisplay}
              </h2>
              <p className="text-xs text-[#252C29]/65 dark:text-[#F2EFE5]/65">
                {weather?.source === 'open-meteo' ? t.overview.liveTelemetry : t.overview.weatherEstimate}
              </p>
            </div>
            <span className="text-xs font-medium text-[#285B48] dark:text-[#A8B99A]">{districtMeta.elevationM}m ASL</span>
          </div>

          {weather ? (
            <>
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3 rounded-xl bg-[#F7F5ED] dark:bg-[#101714]">
                  <div className="flex items-center gap-1.5 text-xs text-[#252C29]/65 dark:text-[#F2EFE5]/65">
                    <Thermometer className="w-3.5 h-3.5 text-[#C5A66A]" />
                    {t.overview.temp}
                  </div>
                  <p className="text-lg font-bold tabular-nums mt-1">{weather.temperatureC}°C</p>
                </div>
                <div className="p-3 rounded-xl bg-[#F7F5ED] dark:bg-[#101714]">
                  <div className="flex items-center gap-1.5 text-xs text-[#252C29]/65 dark:text-[#F2EFE5]/65">
                    <CloudRain className="w-3.5 h-3.5 text-[#285B48]" />
                    {t.overview.rain}
                  </div>
                  <p className="text-lg font-bold tabular-nums mt-1">{weather.precipitationMm} mm</p>
                </div>
                <div className="p-3 rounded-xl bg-[#F7F5ED] dark:bg-[#101714]">
                  <div className="flex items-center gap-1.5 text-xs text-[#252C29]/65 dark:text-[#F2EFE5]/65">
                    <Wind className="w-3.5 h-3.5 text-[#A8B99A]" />
                    {t.overview.wind}
                  </div>
                  <p className="text-lg font-bold tabular-nums mt-1">{weather.windSpeedKmh} km/h</p>
                </div>
              </div>

              <p className="text-xs text-[#252C29]/75 dark:text-[#F2EFE5]/75">
                {t.overview.condition}: <strong>{weather.condition}</strong> · {t.overview.humidity}:{' '}
                <span className="tabular-nums">{weather.humidityPct}%</span>
              </p>

              <div className="space-y-1.5">
                {weather.dailyForecast.slice(0, 4).map((day) => (
                  <div
                    key={day.date}
                    className="flex items-center justify-between text-xs py-1.5 border-b border-[#252C29]/8 dark:border-white/8 last:border-0 tabular-nums"
                  >
                    <span>{day.date}</span>
                    <span>
                      {day.tempMinC}° – {day.tempMaxC}°C
                    </span>
                    <span>{day.precipMm} mm</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="h-48 rounded-xl bg-[#EFEEE4] dark:bg-white/5 animate-pulse" />
          )}
        </div>
      </div>

      {/* Price Comparison + District Overview */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 p-6 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#173F35] dark:text-[#F7F5ED]">
              {t.overview.predictedVsHistorical} (₹/{t.common.kgUnit})
            </h2>
            <button
              type="button"
              onClick={() => navigate('price')}
              className="text-xs font-semibold text-[#285B48] dark:text-[#C5A66A] hover:underline cursor-pointer"
            >
              {t.overview.inspectWindows}
            </button>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={priceSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(128,128,128,0.15)" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} tickFormatter={(v) => String(v).slice(5)} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="predicted_price"
                  name={t.overview.predictedName}
                  stroke="#C5A66A"
                  fill="#C5A66A"
                  fillOpacity={0.2}
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="historical_avg"
                  name={t.overview.historicalAvgName}
                  stroke="#285B48"
                  fill="none"
                  strokeDasharray="4 4"
                  strokeWidth={1.5}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 p-6 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#173F35] dark:text-[#F7F5ED]">
              {t.overview.districtTourismOverview}
            </h2>
            <button
              type="button"
              onClick={() => navigate('heatmap')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#285B48] dark:text-[#C5A66A] hover:underline cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5" /> {t.overview.openMap}
            </button>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={districtComparisonBars}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(128,128,128,0.15)" />
                <XAxis dataKey="district" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="tourism" name={t.overview.tourismIndexBar} fill="#285B48" radius={[6, 6, 0, 0]} />
                <Bar
                  dataKey="elevationScore"
                  name={t.overview.altitudeFactorBar}
                  fill="#C5A66A"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Smart Recommendations & Recent Alerts */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 p-6 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#173F35] dark:text-[#F7F5ED]">
                {t.overview.smartRecommendations}
              </h2>
              <p className="text-xs text-[#252C29]/65 dark:text-[#F2EFE5]/65">{t.overview.recsSubtitle}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setAssistantOpen(true);
                setAssistantMinimized(false);
              }}
              className="text-xs font-semibold text-[#285B48] dark:text-[#C5A66A] hover:underline cursor-pointer shrink-0"
            >
              {t.overview.askAiAssistant}
            </button>
          </div>

          <div className="divide-y divide-[#252C29]/10 dark:divide-white/10">
            {recommendations.map((rec) => (
              <div key={rec.id} className="py-3.5 first:pt-0 last:pb-0 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-[#173F35] dark:text-[#F7F5ED]">{rec.title}</p>
                  <span className="text-xs font-medium text-[#285B48] dark:text-[#C5A66A] shrink-0">
                    {rec.priority} {t.overview.priorityLabel}
                  </span>
                </div>
                <p className="text-xs text-[#252C29]/80 dark:text-[#F2EFE5]/80">{rec.explanation}</p>
                <p className="text-xs text-[#252C29]/55 dark:text-[#F2EFE5]/55 tabular-nums">{rec.supportingData}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-4 p-6 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#173F35] dark:text-[#F7F5ED]">{t.overview.recentAlerts}</h2>
            <button
              type="button"
              onClick={() => navigate('alerts')}
              className="text-xs font-semibold text-[#285B48] dark:text-[#C5A66A] hover:underline cursor-pointer"
            >
              {t.overview.manageAll}
            </button>
          </div>

          {recentNotifs.length === 0 ? (
            <div className="py-8 text-center space-y-2">
              <p className="text-sm text-[#252C29]/70 dark:text-[#F2EFE5]/70">{t.overview.noAlertsYet}</p>
              <button
                type="button"
                onClick={() => navigate('alerts')}
                className="px-3 py-1.5 rounded-lg bg-[#EFEEE4] dark:bg-white/10 text-xs font-medium cursor-pointer"
              >
                {t.overview.createAlertRule}
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {recentNotifs.map((n) => (
                <div key={n.id} className="p-3 rounded-xl bg-[#F7F5ED] dark:bg-[#101714] space-y-1">
                  <p className="text-xs font-semibold text-[#173F35] dark:text-[#F7F5ED]">{n.title}</p>
                  <p className="text-xs text-[#252C29]/70 dark:text-[#F2EFE5]/70">{n.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
