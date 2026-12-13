import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  BookmarkPlus,
  CheckCircle2,
  Info,
  Pencil,
  PlusCircle,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { REGIONAL_PRODUCTS, UTTARAKHAND_DISTRICTS } from '../../data/uttarakhandData';
import {
  createMarketObservation,
  createNotification,
  deleteMarketObservation,
  DuplicateObservationError,
  listMarketObservations,
  logPredictionRun,
  MarketObservationRecord,
  todayIsoDate,
  updateMarketObservation,
} from '../../lib/firestoreService';
import {
  formatCurrency,
  formatNumber,
  getDistrictDisplayName,
  getProductDisplayName,
} from '../../lib/i18n';

function localizeProductionRisk(risk: string | undefined | null, language: 'en' | 'hi'): string {
  if (language !== 'hi') return risk || '';
  const r = String(risk || '').trim().toLowerCase();
  if (r === 'high') return 'उच्च';
  if (r === 'moderate' || r === 'medium') return 'मध्यम';
  if (r === 'low') return 'कम';
  return risk || '';
}

function localizeMovementDirection(dir: string | undefined | null, language: 'en' | 'hi'): string {
  if (language !== 'hi') return dir || '';
  const d = String(dir || '').trim().toLowerCase();
  if (d.includes('up') || d.includes('bull')) return 'बढ़त संभावित';
  if (d.includes('down') || d.includes('bear')) return 'गिरावट संभावित';
  if (d.includes('stable') || d.includes('flat')) return 'स्थिर रुझान';
  return dir || '';
}

export const MarketIntelligenceView: React.FC = () => {
  const {
    user,
    language,
    t,
    selectedDistrict,
    setActiveProduct,
    setActiveFiltersSummary,
    marketDataVersion,
    notifyMarketDataChanged,
    showToast,
  } = useApp();

  const [product, setProduct] = useState('Himalayan Apple');
  const [district, setDistrict] = useState(selectedDistrict);
  const [mandi, setMandi] = useState('Haldwani Mandi');
  const [observationDate, setObservationDate] = useState(todayIsoDate());
  const [obsPrice, setObsPrice] = useState('122');

  const [observations, setObservations] = useState<MarketObservationRecord[]>([]);
  const [loadingObs, setLoadingObs] = useState(false);
  const [anomalies, setAnomalies] = useState<
    { date: string; price_per_kg: number; demand_index: number; is_anomaly: boolean; anomaly_score: number; reason?: string }[]
  >([]);
  const [seasonal, setSeasonal] = useState<
    { month: string; seasonalDemand: number; seasonalPrice: number; tourismIndex: number }[]
  >([]);
  const [engineMode, setEngineMode] = useState('SAMPLE_STATISTICAL_BASELINE');

  const [submitting, setSubmitting] = useState(false);
  const [duplicateConflict, setDuplicateConflict] = useState<MarketObservationRecord | null>(null);
  const [editingObservation, setEditingObservation] = useState<MarketObservationRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MarketObservationRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setDistrict(selectedDistrict);
    const meta = UTTARAKHAND_DISTRICTS.find((d) => d.name === selectedDistrict);
    if (meta?.primaryMandis[0] && !editingObservation) {
      setMandi(meta.primaryMandis[0]);
    }
  }, [selectedDistrict, editingObservation]);

  useEffect(() => {
    setActiveProduct(product);
    setActiveFiltersSummary(`Page=Market Intelligence, District=${district}, Commodity=${product}, Mandi=${mandi}`);
  }, [product, district, mandi, setActiveProduct, setActiveFiltersSummary]);

  const refreshObservations = useCallback(async () => {
    if (!user?.uid) {
      setObservations([]);
      return;
    }
    setLoadingObs(true);
    try {
      const list = await listMarketObservations(user.uid);
      setObservations(list);
    } catch {
      // ignore initial read issues
    } finally {
      setLoadingObs(false);
    }
  }, [user?.uid]);

  useEffect(() => {
    Promise.all([
      fetch('/api/ml/anomalies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ product, district }),
      }).then((r) => r.json()),
      fetch('/api/ml/seasonal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ product, district }),
      }).then((r) => r.json()),
    ])
      .then(([anom, seas]) => {
        setAnomalies(anom.results || []);
        setSeasonal(seas.series || []);
        setEngineMode(anom.mode || 'SAMPLE_STATISTICAL_BASELINE');
      })
      .catch(() => {});
  }, [product, district]);

  useEffect(() => {
    refreshObservations();
  }, [refreshObservations, marketDataVersion]);

  const startEditObservation = (obs: MarketObservationRecord) => {
    setDuplicateConflict(null);
    setEditingObservation(obs);
    setProduct(obs.product);
    setDistrict(obs.district);
    setMandi(obs.mandi);
    setObservationDate(obs.observationDate || todayIsoDate());
    setObsPrice(String(obs.pricePerKg));
  };

  const cancelEditObservation = () => {
    setEditingObservation(null);
    setDuplicateConflict(null);
    setObservationDate(todayIsoDate());
    setObsPrice('122');
  };

  const handleLogOrUpdateObservation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!user?.emailVerified) {
      showToast(
        language === 'hi'
          ? 'Firestore में मंडी अवलोकन दर्ज करने के लिए कृपया अपना ईमेल सत्यापित करें।'
          : 'Please verify your email to submit or modify market observations in Firestore.',
        'error'
      );
      return;
    }
    const cleanMandi = mandi.trim();
    if (!cleanMandi) {
      showToast(
        language === 'hi' ? 'कृपया एक मान्य मंडी या बाज़ार का नाम दर्ज करें।' : 'Please enter a valid mandi or market name.',
        'error'
      );
      return;
    }
    const priceNum = Number(obsPrice);
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      showToast(
        language === 'hi' ? 'कृपया प्रति इकाई सकारात्मक मूल्य दर्ज करें।' : 'Enter a valid positive price per unit.',
        'error'
      );
      return;
    }
    if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(observationDate)) {
      showToast(
        language === 'hi' ? 'कृपया मान्य अवलोकन तिथि चुनें (YYYY-MM-DD)।' : 'Select a valid observation date (YYYY-MM-DD).',
        'error'
      );
      return;
    }

    setSubmitting(true);
    setDuplicateConflict(null);

    try {
      if (editingObservation) {
        await updateMarketObservation(user.uid, editingObservation, {
          product,
          district,
          mandi: cleanMandi,
          observationDate,
          pricePerKg: priceNum,
        });
        await refreshObservations();
        notifyMarketDataChanged();
        setEditingObservation(null);
        showToast(
          language === 'hi' ? 'मंडी अवलोकन Firestore में अपडेट किया गया।' : 'Mandi observation updated in Firestore.',
          'success'
        );
      } else {
        await createMarketObservation(user.uid, {
          product,
          district,
          mandi: cleanMandi,
          observationDate,
          pricePerKg: priceNum,
        });
        await refreshObservations();
        notifyMarketDataChanged();
        showToast(
          language === 'hi' ? 'बाज़ार मूल्य अवलोकन Firestore में सहेजा गया।' : 'Market price observation saved to Firestore.',
          'success'
        );
      }
    } catch (err) {
      if (err instanceof DuplicateObservationError) {
        setDuplicateConflict(err.existing);
        showToast(
          language === 'hi'
            ? 'यह अवलोकन पहले से मौजूद है। कृपया मौजूदा रिकॉर्ड संपादित करें।'
            : 'Duplicate observation detected. Edit the existing record instead.',
          'error'
        );
      } else {
        showToast(
          err instanceof Error
            ? err.message
            : language === 'hi'
            ? 'अवलोकन सहेजा नहीं जा सका।'
            : 'Failed to save observation.',
          'error'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    if (!user?.emailVerified) {
      showToast(
        language === 'hi'
          ? 'Firestore अवलोकन हटाने के लिए कृपया अपना ईमेल सत्यापित करें।'
          : 'Please verify your email to delete Firestore observations.',
        'error'
      );
      return;
    }
    setDeleting(true);
    try {
      await deleteMarketObservation(deleteTarget.id);
      if (editingObservation?.id === deleteTarget.id) {
        cancelEditObservation();
      }
      setDeleteTarget(null);
      await refreshObservations();
      notifyMarketDataChanged();
      showToast(
        language === 'hi' ? 'अवलोकन Firestore से हटा दिया गया।' : 'Observation deleted from Firestore.',
        'success'
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : language === 'hi'
          ? 'अवलोकन हटाया नहीं जा सका।'
          : 'Failed to delete observation.',
        'error'
      );
    } finally {
      setDeleting(false);
    }
  };

  const ledgerMetrics = useMemo(() => {
    const count = observations.length;
    const avg = count > 0 ? observations.reduce((sum, o) => sum + o.pricePerKg, 0) / count : 0;
    const latestDate = count > 0 ? observations[0].observationDate : '—';
    return { count, avg, latestDate };
  }, [observations]);

  const productLabel = getProductDisplayName(product, language);
  const districtLabel = getDistrictDisplayName(district, language);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-2xl bg-[#EFEEE4] dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10">
        <div>
          <h2 className="text-base font-bold text-[#173F35] dark:text-[#F7F5ED]">{t.markets.title}</h2>
          <p className="text-xs text-[#252C29]/70 dark:text-[#F2EFE5]/70">
            {t.markets.engineLabel}:{' '}
            {engineMode === 'FASTAPI_ML_SERVICE' ? t.markets.engineFastApi : t.markets.engineSample}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            value={product}
            onChange={(e) => setProduct(e.target.value)}
            className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#101714] border border-[#252C29]/15 dark:border-white/15 text-xs font-medium cursor-pointer"
          >
            {REGIONAL_PRODUCTS.map((p) => (
              <option key={p.id} value={p.name}>
                {getProductDisplayName(p.name, language)}
              </option>
            ))}
          </select>
          <select
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
            className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#101714] border border-[#252C29]/15 dark:border-white/15 text-xs font-medium cursor-pointer"
          >
            {UTTARAKHAND_DISTRICTS.map((d) => (
              <option key={d.name} value={d.name}>
                {getDistrictDisplayName(d.name, language)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Seasonal Trend & Anomaly Charts */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 p-6 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-[#173F35] dark:text-[#F7F5ED]">{t.markets.seasonalTitle}</h3>
            <p className="text-xs text-[#252C29]/65 dark:text-[#F2EFE5]/65">
              {t.markets.seasonalSub} {productLabel}
            </p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={seasonal}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(128,128,128,0.15)" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar
                  dataKey="seasonalDemand"
                  name={language === 'hi' ? 'मौसमी मांग' : 'Seasonal Demand'}
                  fill="#285B48"
                  radius={[4, 4, 0, 0]}
                />
                <Line
                  type="monotone"
                  dataKey="tourismIndex"
                  name={t.overview.tourismIndexBar}
                  stroke="#C5A66A"
                  strokeWidth={2}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 p-6 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-[#173F35] dark:text-[#F7F5ED]">
              {t.markets.anomalyTitle} — {productLabel} ({districtLabel})
            </h3>
            <p className="text-xs text-[#252C29]/65 dark:text-[#F2EFE5]/65">{t.markets.anomalySub}</p>
          </div>
          <div className="max-h-64 overflow-y-auto divide-y divide-[#252C29]/10 dark:divide-white/10">
            {anomalies.map((row) => (
              <div key={row.date} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-medium tabular-nums">{row.date}</p>
                  <p className="text-[#252C29]/65 dark:text-[#F2EFE5]/65">{row.reason || t.markets.normalVariance}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-bold tabular-nums">
                    {formatCurrency(row.price_per_kg, language, 0)}/{t.common.kgUnit}
                  </p>
                  {row.is_anomaly ? (
                    <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300 font-semibold">
                      <AlertTriangle className="w-3 h-3" /> {t.markets.anomalyTag}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[#285B48] dark:text-[#A8B99A]">
                      <CheckCircle2 className="w-3 h-3" /> {t.markets.nominalTag}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Log / Edit Real Mandi Observation in Firestore */}
      <div className="grid lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleLogOrUpdateObservation}
          className="lg:col-span-5 p-6 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 space-y-4 h-fit"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#173F35] dark:text-[#F7F5ED]">
                {editingObservation ? t.markets.editObsTitle : t.markets.submitObsTitle}
              </h3>
              <p className="text-xs text-[#252C29]/65 dark:text-[#F2EFE5]/65 mt-0.5">
                {editingObservation ? t.markets.editObsSub : t.markets.submitObsSub}
              </p>
            </div>
            {editingObservation && (
              <button
                type="button"
                onClick={cancelEditObservation}
                className="text-xs font-medium text-[#252C29]/70 dark:text-[#F2EFE5]/70 hover:underline shrink-0 cursor-pointer"
              >
                {t.common.cancel}
              </button>
            )}
          </div>

          {duplicateConflict && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300/70 dark:border-amber-700/60 space-y-2 text-xs"
            >
              <div className="flex items-start gap-2 text-amber-900 dark:text-amber-200">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">{t.markets.dupTitle}</p>
                  <p className="mt-0.5 leading-relaxed">
                    {getProductDisplayName(duplicateConflict.product, language)} · {duplicateConflict.mandi} (
                    {getDistrictDisplayName(duplicateConflict.district, language)}) ·{' '}
                    <span className="tabular-nums">{duplicateConflict.observationDate}</span>:{' '}
                    <strong className="tabular-nums">{formatCurrency(duplicateConflict.pricePerKg, language, 1)}</strong>
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => startEditObservation(duplicateConflict)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#173F35] text-white font-semibold hover:bg-[#285B48] cursor-pointer"
                >
                  <Pencil className="w-3 h-3" /> {t.markets.dupEditBtn}
                </button>
                <button
                  type="button"
                  onClick={() => setDuplicateConflict(null)}
                  className="px-2.5 py-1.5 rounded-lg border border-amber-800/25 text-amber-900 dark:text-amber-200 cursor-pointer"
                >
                  {t.common.dismiss}
                </button>
              </div>
            </div>
          )}

          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">{t.markets.product}</label>
                <select
                  value={product}
                  onChange={(e) => {
                    setProduct(e.target.value);
                    setDuplicateConflict(null);
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/15 dark:border-white/15 text-xs"
                >
                  {REGIONAL_PRODUCTS.map((p) => (
                    <option key={p.id} value={p.name}>
                      {getProductDisplayName(p.name, language)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">{t.markets.district}</label>
                <select
                  value={district}
                  onChange={(e) => {
                    setDistrict(e.target.value);
                    setDuplicateConflict(null);
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/15 dark:border-white/15 text-xs"
                >
                  {UTTARAKHAND_DISTRICTS.map((d) => (
                    <option key={d.name} value={d.name}>
                      {getDistrictDisplayName(d.name, language)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">{t.markets.mandiLabel}</label>
              <input
                type="text"
                required
                maxLength={120}
                value={mandi}
                onChange={(e) => {
                  setMandi(e.target.value);
                  setDuplicateConflict(null);
                }}
                className="w-full px-3 py-2 rounded-xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/15 dark:border-white/15 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">{t.markets.obsDate}</label>
                <input
                  type="date"
                  required
                  value={observationDate}
                  onChange={(e) => {
                    setObservationDate(e.target.value);
                    setDuplicateConflict(null);
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/15 dark:border-white/15 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">{t.markets.obsPrice}</label>
                <input
                  type="number"
                  step="0.5"
                  min="1"
                  required
                  value={obsPrice}
                  onChange={(e) => setObsPrice(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/15 dark:border-white/15 text-sm tabular-nums"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#173F35] text-[#F7F5ED] text-xs font-semibold hover:bg-[#285B48] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {editingObservation ? <Pencil className="w-3.5 h-3.5" /> : <PlusCircle className="w-4 h-4" />}
                {submitting
                  ? editingObservation
                    ? t.markets.updatingObsBtn
                    : t.markets.savingObsBtn
                  : editingObservation
                  ? t.markets.updateObsBtn
                  : t.markets.saveObsBtn}
              </button>
              {editingObservation && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={cancelEditObservation}
                  className="px-3 py-2 rounded-xl border border-[#252C29]/15 dark:border-white/15 text-xs font-medium hover:bg-[#F7F5ED] dark:hover:bg-white/5 cursor-pointer"
                >
                  {t.markets.cancelEditBtn}
                </button>
              )}
            </div>
          </div>
        </form>

        <div className="lg:col-span-7 p-6 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-[#173F35] dark:text-[#F7F5ED]">{t.markets.yourLedgerTitle}</h3>
            <div className="flex items-center gap-4 text-xs text-[#252C29]/70 dark:text-[#F2EFE5]/70 tabular-nums">
              <span>
                {t.markets.recordsCount}: <strong>{formatNumber(ledgerMetrics.count, language, 0)}</strong>
              </span>
              <span>
                {t.markets.avgRate}:{' '}
                <strong>{ledgerMetrics.count > 0 ? formatCurrency(ledgerMetrics.avg, language, 1) : '—'}</strong>
              </span>
              <span>
                {t.markets.latestLabel}: <strong>{ledgerMetrics.latestDate}</strong>
              </span>
            </div>
          </div>

          {loadingObs && observations.length === 0 ? (
            <div className="h-32 rounded-xl bg-[#EFEEE4] dark:bg-white/5 animate-pulse" />
          ) : observations.length === 0 ? (
            <p className="text-sm text-[#252C29]/65 dark:text-[#F2EFE5]/65 py-6">{t.markets.emptyLedger}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[#252C29]/10 dark:border-white/10 text-left text-[#252C29]/65 dark:text-[#F2EFE5]/65">
                    <th className="py-2 pr-3">{t.markets.product}</th>
                    <th className="py-2 pr-3">{t.markets.district}</th>
                    <th className="py-2 pr-3">{language === 'hi' ? 'मंडी' : 'Mandi'}</th>
                    <th className="py-2 pr-3">{t.markets.colDate}</th>
                    <th className="py-2 pr-3 text-right">{t.markets.colPrice}</th>
                    <th className="py-2 text-right">{t.markets.colActions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#252C29]/8 dark:divide-white/8">
                  {observations.map((o) => {
                    const isEditing = editingObservation?.id === o.id;
                    return (
                      <tr
                        key={o.id}
                        className={`h-11 ${isEditing ? 'bg-[#EFEEE4]/60 dark:bg-[#285B48]/20' : ''}`}
                      >
                        <td className="pr-3 font-medium">{getProductDisplayName(o.product, language)}</td>
                        <td className="pr-3">{getDistrictDisplayName(o.district, language)}</td>
                        <td className="pr-3">{o.mandi}</td>
                        <td className="pr-3 tabular-nums text-[#252C29]/75 dark:text-[#F2EFE5]/75">
                          {o.observationDate}
                        </td>
                        <td className="pr-3 text-right font-bold tabular-nums">
                          {formatCurrency(o.pricePerKg, language, 0)}
                        </td>
                        <td className="text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => startEditObservation(o)}
                              aria-label={`${t.common.edit} ${o.product} ${o.mandi}`}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F7F5ED] dark:bg-[#101714] hover:bg-[#EFEEE4] dark:hover:bg-white/10 text-[#173F35] dark:text-[#C5A66A] font-medium cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" /> {t.common.edit}
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(o)}
                              aria-label={`${t.common.delete} ${o.product} ${o.mandi}`}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-red-50 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-900/40 text-red-700 dark:text-red-300 font-medium cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" /> {t.common.delete}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-obs-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/15 dark:border-white/15 p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 text-red-700 dark:text-red-300">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <h3 id="delete-obs-title" className="text-base font-bold">
                  {t.markets.deleteModalTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => !deleting && setDeleteTarget(null)}
                aria-label={t.common.close}
                className="p-1 rounded-lg hover:bg-[#F7F5ED] dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#252C29]/75 dark:text-[#F2EFE5]/75 leading-relaxed">
              {t.markets.deleteModalBody}
            </p>

            <div className="p-4 rounded-xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/10 dark:border-white/10 text-xs space-y-1.5">
              <div className="flex justify-between gap-3">
                <span className="text-[#252C29]/65 dark:text-[#F2EFE5]/65">{t.markets.product}</span>
                <span className="font-semibold">{getProductDisplayName(deleteTarget.product, language)}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#252C29]/65 dark:text-[#F2EFE5]/65">{t.markets.district}</span>
                <span className="font-semibold">{getDistrictDisplayName(deleteTarget.district, language)}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#252C29]/65 dark:text-[#F2EFE5]/65">{language === 'hi' ? 'मंडी' : 'Mandi'}</span>
                <span className="font-semibold">{deleteTarget.mandi}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#252C29]/65 dark:text-[#F2EFE5]/65">{t.markets.colDate}</span>
                <span className="font-semibold tabular-nums">{deleteTarget.observationDate}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#252C29]/65 dark:text-[#F2EFE5]/65">{t.markets.obsPrice}</span>
                <span className="font-bold tabular-nums">{formatCurrency(deleteTarget.pricePerKg, language, 0)}</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-[#252C29]/15 dark:border-white/15 text-xs font-semibold hover:bg-[#F7F5ED] dark:hover:bg-white/5 cursor-pointer disabled:opacity-50"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 cursor-pointer disabled:opacity-60"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {deleting ? t.markets.deleting : t.markets.confirmDelete}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const DemandForecastingView: React.FC = () => {
  const { user, language, t, selectedDistrict, setActiveProduct, setActiveHorizonDays, setActiveFiltersSummary, showToast } =
    useApp();
  const [product, setProduct] = useState('Himalayan Apple');
  const [district, setDistrict] = useState(selectedDistrict);
  const [horizonDays, setHorizonDays] = useState(30);
  const [loading, setLoading] = useState(true);
  const [forecast, setForecast] = useState<
    { date: string; xgboost_demand: number; rf_demand: number; ensemble_demand: number; lower_bound: number; upper_bound: number }[]
  >([]);
  const [importance, setImportance] = useState<{ feature: string; importance: number }[]>([]);
  const [metrics, setMetrics] = useState<{ mae: number; rmse: number; r2: number } | null>(null);
  const [metricsInfo, setMetricsInfo] = useState<{
    metricsAvailable: boolean;
    validationStatus: string;
    datasetSource: string;
    lastUpdated: string | null;
  }>({
    metricsAvailable: false,
    validationStatus: '',
    datasetSource: '',
    lastUpdated: null,
  });
  const [engineMode, setEngineMode] = useState('SAMPLE_STATISTICAL_BASELINE');

  useEffect(() => {
    setDistrict(selectedDistrict);
  }, [selectedDistrict]);

  useEffect(() => {
    setActiveProduct(product);
    setActiveHorizonDays(horizonDays);
    setActiveFiltersSummary(`Page=Demand Forecasting, District=${district}, Commodity=${product}, Horizon=${horizonDays}d`);
  }, [product, district, horizonDays, setActiveProduct, setActiveHorizonDays, setActiveFiltersSummary]);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      fetch('/api/ml/demand', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ product, district, horizonDays }),
      }).then((r) => r.json()),
      fetch('/api/ml/metrics').then((r) => r.json()),
    ])
      .then(([dRes, mRes]) => {
        setForecast(dRes.forecast || []);
        setImportance(dRes.feature_importance || []);
        setEngineMode(dRes.mode || 'SAMPLE_STATISTICAL_BASELINE');

        const demandModel = mRes.models?.find((m: { id: string }) => m.id === 'demand_forecasting');
        const hasVerifiedMetrics = Boolean(mRes.metricsAvailable && demandModel?.metricsAvailable && demandModel?.metrics);
        setMetrics(hasVerifiedMetrics ? demandModel.metrics : null);
        setMetricsInfo({
          metricsAvailable: hasVerifiedMetrics,
          validationStatus:
            mRes.validationStatus ||
            (language === 'hi'
              ? 'असत्यापित — केवल नमूना सांख्यिकीय आधार रेखा'
              : 'Not Validated — Sample Baseline'),
          datasetSource:
            mRes.datasetSource ||
            (language === 'hi' ? 'स्थिर उत्तराखंड संदर्भ डेटासेट' : 'Static Uttarakhand Reference Dataset'),
          lastUpdated: mRes.lastUpdated || null,
        });
      })
      .finally(() => setLoading(false));
  }, [product, district, horizonDays, language]);

  const handleSaveLog = async () => {
    if (!user?.emailVerified) {
      showToast(
        language === 'hi'
          ? 'पूर्वानुमान लॉग सहेजने के लिए कृपया ईमेल सत्यापित करें।'
          : 'Verify your email to save forecast logs.',
        'error'
      );
      return;
    }
    const last = forecast[forecast.length - 1];
    try {
      await logPredictionRun(user.uid, {
        modelType: 'demand',
        product,
        district,
        engineMode,
        summary: `${horizonDays}-day demand projection ending at ${last?.ensemble_demand ?? 'N/A'} pts`,
      });
      showToast(
        language === 'hi' ? 'मांग पूर्वानुमान Firestore में दर्ज किया गया।' : 'Demand forecast logged to Firestore.',
        'success'
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : language === 'hi'
          ? 'पूर्वानुमान दर्ज नहीं किया जा सका।'
          : 'Unable to log prediction.',
        'error'
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-2xl bg-[#EFEEE4] dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10">
        <div>
          <h2 className="text-base font-bold text-[#173F35] dark:text-[#F7F5ED]">{t.demand.title}</h2>
          <p className="text-xs text-[#252C29]/70 dark:text-[#F2EFE5]/70">
            {t.demand.activeMode}:{' '}
            {engineMode === 'FASTAPI_ML_SERVICE' ? t.common.fastApiModeShort : t.common.sampleModeShort}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={product}
            onChange={(e) => setProduct(e.target.value)}
            className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#101714] border border-[#252C29]/15 dark:border-white/15 text-xs font-medium cursor-pointer"
          >
            {REGIONAL_PRODUCTS.map((p) => (
              <option key={p.id} value={p.name}>
                {getProductDisplayName(p.name, language)}
              </option>
            ))}
          </select>
          <select
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
            className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#101714] border border-[#252C29]/15 dark:border-white/15 text-xs font-medium cursor-pointer"
          >
            {UTTARAKHAND_DISTRICTS.map((d) => (
              <option key={d.name} value={d.name}>
                {getDistrictDisplayName(d.name, language)}
              </option>
            ))}
          </select>
          {[7, 15, 30].map((h) => (
            <button
              key={h}
              type="button"
              onClick={() => setHorizonDays(h)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                horizonDays === h ? 'bg-[#173F35] text-white' : 'bg-white dark:bg-[#101714] border border-[#252C29]/15'
              }`}
            >
              {h} {t.common.daysUnit}
            </button>
          ))}
          <button
            type="button"
            onClick={handleSaveLog}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#C5A66A] text-[#101714] text-xs font-bold cursor-pointer"
          >
            <BookmarkPlus className="w-3.5 h-3.5" /> {t.demand.logForecast}
          </button>
        </div>
      </div>

      {metricsInfo.metricsAvailable && metrics ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10">
            <p className="text-xs text-[#252C29]/65 dark:text-[#F2EFE5]/65">{t.demand.mae}</p>
            <p className="text-xl font-bold tabular-nums mt-1">{metrics.mae}</p>
          </div>
          <div className="p-4 rounded-xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10">
            <p className="text-xs text-[#252C29]/65 dark:text-[#F2EFE5]/65">{t.demand.rmse}</p>
            <p className="text-xl font-bold tabular-nums mt-1">{metrics.rmse}</p>
          </div>
          <div className="p-4 rounded-xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10">
            <p className="text-xs text-[#252C29]/65 dark:text-[#F2EFE5]/65">{t.demand.r2}</p>
            <p className="text-xl font-bold tabular-nums mt-1">{metrics.r2}</p>
          </div>
        </div>
      ) : (
        <div className="p-4 rounded-xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 flex items-start gap-3 text-xs text-[#252C29]/75 dark:text-[#F2EFE5]/75">
          <Info className="w-4 h-4 text-[#285B48] dark:text-[#C5A66A] shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-[#173F35] dark:text-[#F7F5ED]">
              {language === 'hi'
                ? 'अप्रशिक्षित / असत्यापित — केवल नमूना सांख्यिकीय आधार रेखा'
                : metricsInfo.validationStatus}
            </p>
            <p className="mt-0.5">
              {t.demand.datasetPrefix}: {metricsInfo.datasetSource}. {t.demand.metricsPendingDesc}
            </p>
          </div>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 p-6 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 space-y-4">
          <h3 className="text-sm font-bold text-[#173F35] dark:text-[#F7F5ED]">
            {engineMode === 'FASTAPI_ML_SERVICE' ? t.demand.chartTitleFastApi : t.demand.chartTitleSample}
          </h3>
          <div className="h-72">
            {loading ? (
              <div className="w-full h-full rounded-xl bg-[#EFEEE4] dark:bg-white/5 animate-pulse" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={forecast}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(128,128,128,0.15)" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} tickFormatter={(v) => String(v).slice(5)} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="upper_bound"
                    name={language === 'hi' ? 'ऊपरी सीमा' : 'Upper Spread'}
                    stroke="none"
                    fill="#A8B99A"
                    fillOpacity={0.22}
                  />
                  <Line
                    type="monotone"
                    dataKey="xgboost_demand"
                    name={language === 'hi' ? 'मॉडल A अनुमान' : 'Model A Est.'}
                    stroke="#173F35"
                    strokeWidth={2}
                  />
                  <Line
                    type="monotone"
                    dataKey="rf_demand"
                    name={language === 'hi' ? 'मॉडल B अनुमान' : 'Model B Est.'}
                    stroke="#C5A66A"
                    strokeWidth={2}
                    strokeDasharray="4 4"
                  />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="lg:col-span-4 p-6 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 space-y-4">
          <h3 className="text-sm font-bold text-[#173F35] dark:text-[#F7F5ED]">
            {engineMode === 'FASTAPI_ML_SERVICE' ? t.demand.attributionFastApi : t.demand.attributionSample}
          </h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={importance} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(128,128,128,0.15)" />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="feature" width={120} tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar
                  dataKey="importance"
                  name={language === 'hi' ? 'सापेक्ष भार' : 'Relative Weight'}
                  fill="#285B48"
                  radius={[0, 6, 6, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};

export const PricePredictionView: React.FC = () => {
  const {
    user,
    language,
    t,
    selectedDistrict,
    activeProduct,
    activeHorizonDays,
    setActiveProduct,
    setActiveHorizonDays,
    setActiveFiltersSummary,
    showToast,
  } = useApp();

  const [product, setProduct] = useState(activeProduct || 'Raw Forest Honey');
  const [district, setDistrict] = useState(selectedDistrict);
  const [horizonDays, setHorizonDays] = useState(
    [7, 15, 30, 60].includes(activeHorizonDays) ? activeHorizonDays : 30
  );
  const [data, setData] = useState<{
    mode: string;
    current_reference_price: number;
    expected_movement_pct: number;
    movement_direction: string;
    best_selling_window?: { date: string; predicted_price: number };
    forecast: { date: string; predicted_price: number; historical_avg: number; xgb_price: number; rf_price: number }[];
  } | null>(null);

  useEffect(() => {
    setDistrict(selectedDistrict);
  }, [selectedDistrict]);

  useEffect(() => {
    if (activeProduct) {
      setProduct(activeProduct);
    }
  }, [activeProduct]);

  useEffect(() => {
    if ([7, 15, 30, 60].includes(activeHorizonDays)) {
      setHorizonDays(activeHorizonDays);
    }
  }, [activeHorizonDays]);

  useEffect(() => {
    setActiveProduct(product);
    setActiveHorizonDays(horizonDays);
    setActiveFiltersSummary(`Page=Price Prediction, District=${district}, Commodity=${product}, Horizon=${horizonDays}d`);
  }, [product, district, horizonDays, setActiveProduct, setActiveHorizonDays, setActiveFiltersSummary]);

  useEffect(() => {
    fetch('/api/ml/price', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ product, district, horizonDays }),
    })
      .then((r) => r.json())
      .then(setData)
      .catch(() => {});
  }, [product, district, horizonDays]);

  const handleSaveAlert = async () => {
    if (!user?.emailVerified || !data?.best_selling_window) {
      showToast(
        language === 'hi'
          ? 'मूल्य विंडो अलर्ट सहेजने के लिए कृपया अपना ईमेल सत्यापित करें।'
          : 'Verify your email to save price window alerts.',
        'error'
      );
      return;
    }
    const pName = getProductDisplayName(product, language);
    const dName = getDistrictDisplayName(district, language);
    try {
      await createNotification(user.uid, {
        title:
          language === 'hi'
            ? `बिक्री समय अलर्ट: ${pName} (${dName})`
            : `Selling Window: ${product} in ${district}`,
        message:
          language === 'hi'
            ? `अनुमानित शीर्ष मूल्य ${data.best_selling_window.date} के आसपास (~₹${data.best_selling_window.predicted_price}/इकाई, ${localizeMovementDirection(data.movement_direction, 'hi')}).`
            : `Projected peak around ${data.best_selling_window.date} (~₹${data.best_selling_window.predicted_price}/unit, ${data.movement_direction}). Mode: ${data.mode}.`,
        category: 'price',
        severity: 'info',
        read: false,
      });
      showToast(
        language === 'hi' ? 'बिक्री समय अलर्ट स्मार्ट अलर्ट में सहेजा गया।' : 'Selling window alert saved to Smart Alerts.',
        'success'
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : language === 'hi'
          ? 'अलर्ट सहेजा नहीं जा सका।'
          : 'Unable to save alert.',
        'error'
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-2xl bg-[#EFEEE4] dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10">
        <div>
          <h2 className="text-base font-bold text-[#173F35] dark:text-[#F7F5ED]">{t.price.title}</h2>
          <p className="text-xs text-[#252C29]/70 dark:text-[#F2EFE5]/70">
            {data?.mode === 'FASTAPI_ML_SERVICE' ? t.common.fastApiModeShort : t.common.sampleModeShort}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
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
          <select
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
            className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#101714] border border-[#252C29]/15 text-xs font-medium cursor-pointer"
          >
            {UTTARAKHAND_DISTRICTS.map((d) => (
              <option key={d.name} value={d.name}>
                {getDistrictDisplayName(d.name, language)}
              </option>
            ))}
          </select>
          {[7, 15, 30, 60].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setHorizonDays(d)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                horizonDays === d ? 'bg-[#173F35] text-white' : 'bg-white dark:bg-[#101714] border border-[#252C29]/15'
              }`}
            >
              {d}
              {t.common.daysShort}
            </button>
          ))}
        </div>
      </div>

      {data && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-5 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10">
              <p className="text-xs text-[#252C29]/65 dark:text-[#F2EFE5]/65">{t.price.currentRefPrice}</p>
              <p className="text-2xl font-bold tabular-nums mt-1">
                {formatCurrency(data.current_reference_price, language, 0)}
              </p>
            </div>
            <div className="p-5 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10">
              <p className="text-xs text-[#252C29]/65 dark:text-[#F2EFE5]/65">{t.price.projectedMovement}</p>
              <p className="text-2xl font-bold tabular-nums mt-1">
                {localizeMovementDirection(data.movement_direction, language)} (
                {data.expected_movement_pct >= 0 ? '+' : ''}
                {formatNumber(data.expected_movement_pct, language, 1)}%)
              </p>
            </div>
            <div className="p-5 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs text-[#252C29]/65 dark:text-[#F2EFE5]/65">{t.price.potentialWindow}</p>
                <p className="text-lg font-bold tabular-nums mt-1">
                  {data.best_selling_window?.date} ·{' '}
                  {data.best_selling_window?.predicted_price != null
                    ? formatCurrency(data.best_selling_window.predicted_price, language, 0)
                    : '—'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleSaveAlert}
                className="px-3 py-1.5 rounded-lg bg-[#173F35] text-[#F7F5ED] text-xs font-semibold hover:bg-[#285B48] cursor-pointer shrink-0"
              >
                {t.price.setAlert}
              </button>
            </div>
          </div>

          <div className="p-6 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 space-y-4">
            <h3 className="text-sm font-bold text-[#173F35] dark:text-[#F7F5ED]">{t.price.chartTitle}</h3>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.forecast}>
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
                    fillOpacity={0.22}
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
        </>
      )}
    </div>
  );
};

export const CropYieldView: React.FC = () => {
  const { language, t, selectedDistrict, setActiveProduct, setActiveFiltersSummary } = useApp();
  const [crop, setCrop] = useState('Himalayan Apple');
  const [district, setDistrict] = useState(selectedDistrict);
  const [rainfallMm, setRainfallMm] = useState(135);
  const [tempC, setTempC] = useState(18);
  const [soilPh, setSoilPh] = useState(6.4);
  const [result, setResult] = useState<{
    mode: string;
    estimated_yield_qtl_ha: number;
    rf_yield: number;
    xgb_yield: number;
    production_risk: string;
    contributing_factors: { factor: string; impact: string; weightPct: number }[];
  } | null>(null);

  useEffect(() => {
    setDistrict(selectedDistrict);
  }, [selectedDistrict]);

  useEffect(() => {
    setActiveProduct(crop);
    setActiveFiltersSummary(`Page=Crop Yield, District=${district}, Crop=${crop}, Rain=${rainfallMm}mm, Temp=${tempC}C, pH=${soilPh}`);
  }, [crop, district, rainfallMm, tempC, soilPh, setActiveProduct, setActiveFiltersSummary]);

  useEffect(() => {
    fetch('/api/ml/yield', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ crop, district, rainfallMm, tempC, soilPh }),
    })
      .then((r) => r.json())
      .then(setResult)
      .catch(() => {});
  }, [crop, district, rainfallMm, tempC, soilPh]);

  return (
    <div className="space-y-6">
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 p-6 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 space-y-5">
          <div>
            <h2 className="text-base font-bold text-[#173F35] dark:text-[#F7F5ED]">{t.yield.title}</h2>
            <p className="text-xs text-[#252C29]/65 dark:text-[#F2EFE5]/65">{t.yield.subtitle}</p>
          </div>

          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">{t.yield.crop}</label>
                <select
                  value={crop}
                  onChange={(e) => setCrop(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/15 text-xs"
                >
                  {REGIONAL_PRODUCTS.map((p) => (
                    <option key={p.id} value={p.name}>
                      {getProductDisplayName(p.name, language)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">{t.yield.district}</label>
                <select
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/15 text-xs"
                >
                  {UTTARAKHAND_DISTRICTS.map((d) => (
                    <option key={d.name} value={d.name}>
                      {getDistrictDisplayName(d.name, language)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span>{t.yield.rainfall}</span>
                <span className="font-bold tabular-nums">{rainfallMm} mm</span>
              </div>
              <input
                type="range"
                min={10}
                max={450}
                value={rainfallMm}
                onChange={(e) => setRainfallMm(Number(e.target.value))}
                className="w-full accent-[#285B48]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span>{t.yield.temp}</span>
                <span className="font-bold tabular-nums">{tempC}°C</span>
              </div>
              <input
                type="range"
                min={2}
                max={36}
                value={tempC}
                onChange={(e) => setTempC(Number(e.target.value))}
                className="w-full accent-[#285B48]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span>{t.yield.soilPh}</span>
                <span className="font-bold tabular-nums">{soilPh.toFixed(1)}</span>
              </div>
              <input
                type="range"
                min={4.5}
                max={8.5}
                step={0.1}
                value={soilPh}
                onChange={(e) => setSoilPh(Number(e.target.value))}
                className="w-full accent-[#285B48]"
              />
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 space-y-6">
          {result && (
            <>
              <div className="grid sm:grid-cols-3 gap-4">
                <div className="p-5 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10">
                  <p className="text-xs text-[#252C29]/65 dark:text-[#F2EFE5]/65">{t.yield.estimatedYield}</p>
                  <p className="text-2xl font-bold tabular-nums mt-1">
                    {formatNumber(result.estimated_yield_qtl_ha, language, 1)}{' '}
                    {language === 'hi' ? 'क्विंटल/हे.' : 'qtl/ha'}
                  </p>
                </div>
                <div className="p-5 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10">
                  <p className="text-xs text-[#252C29]/65 dark:text-[#F2EFE5]/65">{t.yield.splitLabel}</p>
                  <p className="text-lg font-bold tabular-nums mt-1">
                    {result.rf_yield} / {result.xgb_yield}
                  </p>
                </div>
                <div className="p-5 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10">
                  <p className="text-xs text-[#252C29]/65 dark:text-[#F2EFE5]/65">{t.yield.productionRisk}</p>
                  <p
                    className={`text-xl font-bold mt-1 ${
                      result.production_risk === 'High'
                        ? 'text-red-600 dark:text-red-400'
                        : result.production_risk === 'Moderate'
                        ? 'text-amber-700 dark:text-amber-300'
                        : 'text-[#285B48] dark:text-[#A8B99A]'
                    }`}
                  >
                    {localizeProductionRisk(result.production_risk, language)} {t.yield.riskSuffix}
                  </p>
                </div>
              </div>

              <div className="p-6 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 space-y-4">
                <h3 className="text-sm font-bold text-[#173F35] dark:text-[#F7F5ED]">
                  {t.yield.contributingFactors} (
                  {result.mode === 'FASTAPI_ML_SERVICE' ? t.common.fastApiModeShort : t.common.sampleModeShort})
                </h3>
                <div className="space-y-3">
                  {result.contributing_factors.map((f) => (
                    <div key={f.factor} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium">
                          {f.factor} — <span className="text-[#285B48] dark:text-[#C5A66A]">{f.impact}</span>
                        </span>
                        <span className="tabular-nums font-semibold">{f.weightPct}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-[#EFEEE4] dark:bg-white/10 overflow-hidden">
                        <div className="h-full bg-[#285B48] rounded-full" style={{ width: `${f.weightPct}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
