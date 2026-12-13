import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  buildIntelligenceBriefPdf,
  PdfMetricsResponse,
} from '../../lib/intelligenceBriefPdf';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  Check,
  Download,
  FileText,
  Info,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { REGIONAL_PRODUCTS, UTTARAKHAND_DISTRICTS } from '../../data/uttarakhandData';
import {
  createNotification,
  createUserProduct,
  deleteNotification,
  deleteProfitCalculation,
  deleteSavedReport,
  deleteUserProduct,
  listMarketObservations,
  listMarketObservationsForPair,
  listNotifications,
  listProfitCalculations,
  listSavedReports,
  listUserProducts,
  markNotificationRead,
  NotificationRecord,
  ProfitCalculationRecord,
  SavedReportRecord,
  saveProfitCalculation,
  saveReportMetadata,
  updateProfitCalculation,
  updateUserProfile,
  UserProductRecord,
} from '../../lib/firestoreService';
import {
  formatCurrency,
  formatNumber,
  formatTimestampDisplay,
  getCategoryDisplayName,
  getDistrictDisplayName,
  getProductDisplayName,
} from '../../lib/i18n';
import { calculateProfitMetrics } from '../../lib/profitMath';

export const SmartAlertsView: React.FC = () => {
  const { user, profile, isAdmin, language, t, showToast, refreshProfile } = useApp();
  const [alerts, setAlerts] = useState<NotificationRecord[]>([]);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [category, setCategory] = useState<NotificationRecord['category']>('price');
  const [severity, setSeverity] = useState<NotificationRecord['severity']>('info');

  useEffect(() => {
    if (!user?.uid) return;
    listNotifications(user.uid).then(setAlerts).catch(() => {});
  }, [user?.uid]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.emailVerified) {
      showToast(t.common.verifiedRequired, 'error');
      return;
    }
    if (!title.trim() || !message.trim()) return;
    try {
      const created = await createNotification(user.uid, {
        title: title.trim(),
        message: message.trim(),
        category,
        severity,
        read: false,
      });
      setAlerts((prev) => [created, ...prev]);
      setTitle('');
      setMessage('');
      showToast(language === 'hi' ? 'अलर्ट Firestore में सहेजा गया।' : 'Alert saved to Firestore.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : language === 'hi' ? 'अलर्ट सहेजा नहीं जा सका।' : 'Unable to create alert.', 'error');
    }
  };

  const handleMarkRead = async (id: string) => {
    try {
      await markNotificationRead(id);
      setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, read: true } : a)));
    } catch (err) {
      showToast(err instanceof Error ? err.message : language === 'hi' ? 'अपडेट विफल रहा।' : 'Update failed.', 'error');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteNotification(id);
      setAlerts((prev) => prev.filter((a) => a.id !== id));
      showToast(language === 'hi' ? 'अलर्ट हटाया गया।' : 'Alert deleted.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : language === 'hi' ? 'हटाने में विफल।' : 'Delete failed.', 'error');
    }
  };

  const toggleAlertsPref = async () => {
    if (!user?.emailVerified || !profile) return;
    try {
      await updateUserProfile(user.uid, { alertsEnabled: !profile.alertsEnabled }, isAdmin);
      await refreshProfile();
      showToast(
        language === 'hi'
          ? !profile.alertsEnabled
            ? 'स्मार्ट अलर्ट सक्रिय किए गए।'
            : 'स्मार्ट अलर्ट रोके गए।'
          : `Smart alerts ${!profile.alertsEnabled ? 'enabled' : 'paused'}.`,
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : language === 'hi' ? 'प्राथमिकता अपडेट नहीं हो सकी।' : 'Could not update preference.', 'error');
    }
  };

  const visible = filter === 'unread' ? alerts.filter((a) => !a.read) : alerts;

  const categoryLabel = (cat: NotificationRecord['category']) => {
    if (language !== 'hi') return cat;
    const map: Record<NotificationRecord['category'], string> = {
      price: 'मूल्य',
      demand: 'मांग',
      anomaly: 'विसंगति',
      weather: 'मौसम',
      tourism: 'पर्यटन',
      system: 'सिस्टम',
    };
    return map[cat] || cat;
  };

  const severityLabel = (sev: NotificationRecord['severity']) => {
    if (language !== 'hi') return sev;
    const map: Record<NotificationRecord['severity'], string> = {
      info: 'सूचना',
      warning: 'चेतावनी',
      high: 'उच्च प्राथमिकता',
    };
    return map[sev] || sev;
  };

  return (
    <div className="grid lg:grid-cols-12 gap-6">
      <div className="lg:col-span-4 p-6 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 space-y-5 h-fit">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#173F35] dark:text-[#F7F5ED]">{t.alerts.title}</h2>
          <button
            type="button"
            onClick={toggleAlertsPref}
            className="text-xs font-semibold text-[#285B48] dark:text-[#C5A66A] hover:underline cursor-pointer shrink-0"
          >
            {profile?.alertsEnabled ? t.alerts.alertsActive : t.alerts.alertsPaused}
          </button>
        </div>

        <form onSubmit={handleCreate} className="space-y-3">
          <div>
            <label className="block text-xs font-medium mb-1">{t.alerts.alertTitleLabel}</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t.alerts.alertTitlePlaceholder}
              className="w-full px-3 py-2 rounded-xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/15 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as NotificationRecord['category'])}
              className="px-2.5 py-2 rounded-xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/15 text-xs"
            >
              <option value="price">{categoryLabel('price')}</option>
              <option value="demand">{categoryLabel('demand')}</option>
              <option value="anomaly">{categoryLabel('anomaly')}</option>
              <option value="weather">{categoryLabel('weather')}</option>
              <option value="tourism">{categoryLabel('tourism')}</option>
            </select>
            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value as NotificationRecord['severity'])}
              className="px-2.5 py-2 rounded-xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/15 text-xs"
            >
              <option value="info">{severityLabel('info')}</option>
              <option value="warning">{severityLabel('warning')}</option>
              <option value="high">{severityLabel('high')}</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">{t.alerts.detailsLabel}</label>
            <textarea
              rows={3}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={t.alerts.detailsPlaceholder}
              className="w-full px-3 py-2 rounded-xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/15 text-sm"
            />
          </div>
          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#173F35] text-[#F7F5ED] text-xs font-semibold hover:bg-[#285B48] cursor-pointer"
          >
            <Plus className="w-4 h-4" /> {t.alerts.createAlertBtn}
          </button>
        </form>
      </div>

      <div className="lg:col-span-8 p-6 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-[#173F35] dark:text-[#F7F5ED]">
            {t.alerts.inAppNotifs} ({formatNumber(visible.length, language, 0)})
          </h3>
          <div className="flex gap-1 bg-[#F7F5ED] dark:bg-[#101714] p-1 rounded-lg">
            {(['all', 'unread'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`px-3 py-1 rounded-md text-xs font-medium cursor-pointer ${
                  filter === f ? 'bg-[#173F35] text-white' : ''
                }`}
              >
                {f === 'all' ? t.alerts.filterAll : t.alerts.filterUnread}
              </button>
            ))}
          </div>
        </div>

        {visible.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <Bell className="w-8 h-8 text-[#A8B99A] mx-auto" />
            <p className="text-sm text-[#252C29]/70 dark:text-[#F2EFE5]/70">{t.alerts.noAlertsMatch}</p>
          </div>
        ) : (
          <div className="divide-y divide-[#252C29]/10 dark:divide-white/10">
            {visible.map((a) => (
              <div key={a.id} className="py-4 flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs text-[#252C29]/60 dark:text-[#F2EFE5]/60">
                    <span className="capitalize font-semibold text-[#285B48] dark:text-[#C5A66A]">{categoryLabel(a.category)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{severityLabel(a.severity)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{a.read ? t.alerts.read : t.alerts.unread}</span>
                  </div>
                  <p className="text-sm font-bold text-[#173F35] dark:text-[#F7F5ED]">{a.title}</p>
                  <p className="text-xs text-[#252C29]/75 dark:text-[#F2EFE5]/75">{a.message}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {!a.read && (
                    <button
                      type="button"
                      onClick={() => handleMarkRead(a.id)}
                      title={t.alerts.read}
                      className="p-2 rounded-lg bg-[#F7F5ED] dark:bg-[#101714] hover:bg-[#EFEEE4] cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5 text-[#285B48]" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDelete(a.id)}
                    title={t.common.delete}
                    className="p-2 rounded-lg bg-[#F7F5ED] dark:bg-[#101714] hover:bg-red-50 text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

interface CurrentMarketState {
  price: number | null;
  mandi: string | null;
  date: string | null;
  source: string | null;
  loading: boolean;
}

interface ForecastState {
  price: number | null;
  available: boolean;
  trained: boolean;
  mlServiceConnected: boolean;
  artifactAvailable: boolean;
  rawRegistryStatus: string | null;
  source: string;
  modelStatus: string;
  predictionTimestamp: string | null;
  loading: boolean;
  error: string | null;
}

export const ProfitCalculatorView: React.FC = () => {
  const {
    user,
    selectedDistrict,
    activeProduct,
    setActiveProduct,
    setActiveHorizonDays,
    setActiveFiltersSummary,
    marketDataVersion,
    navigateToPricePrediction,
    language,
    t,
    showToast,
  } = useApp();

  const [product, setProduct] = useState(activeProduct || 'Himalayan Apple');
  const [district, setDistrict] = useState(selectedDistrict);
  const [horizonDays, setHorizonDays] = useState<7 | 15 | 30>(30);
  const [quantityInput, setQuantityInput] = useState<string>('500');
  const [productionInput, setProductionInput] = useState<string>('24000');
  const [transportInput, setTransportInput] = useState<string>('5500');
  const [packagingInput, setPackagingInput] = useState<string>('3200');

  const [currentMarket, setCurrentMarket] = useState<CurrentMarketState>({
    price: null,
    mandi: null,
    date: null,
    source: null,
    loading: true,
  });

  const [forecastState, setForecastState] = useState<ForecastState>({
    price: null,
    available: false,
    trained: false,
    mlServiceConnected: false,
    artifactAvailable: false,
    rawRegistryStatus: null,
    source: 'Price Prediction Service',
    modelStatus: 'Checking...',
    predictionTimestamp: null,
    loading: true,
    error: null,
  });

  const [history, setHistory] = useState<ProfitCalculationRecord[]>([]);
  const [saving, setSaving] = useState(false);
  const [editingRecord, setEditingRecord] = useState<ProfitCalculationRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProfitCalculationRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!editingRecord) {
      setDistrict(selectedDistrict);
    }
  }, [selectedDistrict, editingRecord]);

  useEffect(() => {
    setActiveProduct(product);
    setActiveHorizonDays(horizonDays);
    setActiveFiltersSummary(
      `Page=Profit Calculator, Product=${product}, District=${district}, Horizon=${horizonDays}d`
    );
  }, [product, district, horizonDays, setActiveProduct, setActiveHorizonDays, setActiveFiltersSummary]);

  const refreshSavedHistory = useCallback(async () => {
    if (!user?.uid) return;
    try {
      const list = await listProfitCalculations(user.uid);
      setHistory(list);
    } catch {
      // ignore initial read issues
    }
  }, [user?.uid]);

  useEffect(() => {
    refreshSavedHistory();
  }, [refreshSavedHistory]);

  const loadMarketAndForecast = useCallback(async () => {
    setCurrentMarket((prev) => ({ ...prev, loading: true }));
    setForecastState((prev) => ({ ...prev, loading: true, error: null }));

    const obsPromise = user?.uid
      ? listMarketObservationsForPair(user.uid, product, district).catch(() => [])
      : Promise.resolve([]);

    const mlPromise = Promise.all([
      fetch('/api/ml/metrics').then(async (r) => ({ ok: r.ok, data: r.ok ? await r.json() : null })),
      fetch('/api/ml/price', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ product, district, horizonDays }),
      }).then(async (r) => ({ ok: r.ok, data: r.ok ? await r.json() : null })),
    ]).catch(() => null);

    const [obsList, mlPair] = await Promise.all([obsPromise, mlPromise]);

    if (obsList.length > 0) {
      const latest = obsList[0];
      setCurrentMarket({
        price: latest.pricePerKg,
        mandi: latest.mandi,
        date: latest.observationDate,
        source: latest.source || 'Firestore Mandi Observation',
        loading: false,
      });
    } else {
      setCurrentMarket({
        price: null,
        mandi: null,
        date: null,
        source: null,
        loading: false,
      });
    }

    if (!mlPair || !mlPair[0].ok || !mlPair[0].data) {
      setForecastState({
        price: null,
        available: false,
        trained: false,
        mlServiceConnected: false,
        artifactAvailable: false,
        rawRegistryStatus: null,
        source: 'FastAPI Price Prediction Service',
        modelStatus: 'ML Service Unavailable',
        predictionTimestamp: null,
        loading: false,
        error: 'ML metrics endpoint unreachable.',
      });
      return;
    }

    const metricsData = mlPair[0].data as {
      mlServiceConnected?: boolean;
      lastUpdated?: string | null;
      models?: {
        id: string;
        trained?: boolean;
        status?: string;
        artifactExists?: boolean;
        forecastAvailable?: boolean;
      }[];
    };
    const priceData = (mlPair[1].ok && mlPair[1].data
      ? mlPair[1].data
      : null) as {
      mode?: string;
      forecast?: { date: string; predicted_price: number }[];
    } | null;

    const mlServiceConnected = metricsData.mlServiceConnected === true;
    const priceModel = metricsData.models?.find((m) => m.id === 'price_prediction');
    const artifactAvailable = Boolean(priceModel?.artifactExists);
    const trained = Boolean(
      mlServiceConnected &&
        priceModel?.trained === true &&
        priceModel?.artifactExists !== false &&
        priceData?.mode === 'FASTAPI_ML_SERVICE'
    );
    const horizonPoint =
      priceData && Array.isArray(priceData.forecast) && priceData.forecast.length > 0
        ? priceData.forecast[priceData.forecast.length - 1]
        : null;
    const predictedValue =
      trained && horizonPoint && Number.isFinite(Number(horizonPoint.predicted_price))
        ? Number(horizonPoint.predicted_price)
        : null;
    const rawRegistryStatus = priceModel?.status || null;
    const modelStatus = !mlServiceConnected
      ? 'Not Trained / Not Validated'
      : trained
      ? 'Trained & Validated'
      : 'Not Trained / Not Validated';

    setForecastState({
      price: predictedValue,
      available: trained && predictedValue !== null && predictedValue > 0,
      trained,
      mlServiceConnected,
      artifactAvailable,
      rawRegistryStatus,
      source: trained
        ? 'FastAPI ML Price Prediction'
        : mlServiceConnected
        ? 'FastAPI Connected (Baseline Reference Only)'
        : 'Sample Statistical Baseline',
      modelStatus,
      predictionTimestamp: metricsData.lastUpdated || null,
      loading: false,
      error: null,
    });
  }, [user?.uid, product, district, horizonDays]);

  useEffect(() => {
    loadMarketAndForecast();
  }, [loadMarketAndForecast, marketDataVersion]);

  const parsedQuantity = Number(quantityInput);
  const parsedProduction = Number(productionInput);
  const parsedTransport = Number(transportInput);
  const parsedPackaging = Number(packagingInput);

  const metrics = useMemo(
    () =>
      calculateProfitMetrics({
        quantityKg: parsedQuantity,
        productionCost: parsedProduction,
        transportCost: parsedTransport,
        packagingCost: parsedPackaging,
        forecastPrice: forecastState.available ? forecastState.price : null,
        currentPrice: currentMarket.price,
      }),
    [
      parsedQuantity,
      parsedProduction,
      parsedTransport,
      parsedPackaging,
      forecastState.available,
      forecastState.price,
      currentMarket.price,
    ]
  );

  const breakdownChart = useMemo(() => {
    const rows: { name: string; amount: number }[] = [
      { name: t.calculator.chartInvestment, amount: metrics.totalInvestment },
    ];
    if (metrics.currentMarketValue !== null) {
      rows.push({ name: t.calculator.chartCurrentVal, amount: metrics.currentMarketValue });
    }
    if (metrics.expectedRevenue !== null) {
      rows.push({ name: t.calculator.chartForecastRev, amount: metrics.expectedRevenue });
    }
    if (metrics.estimatedProfit !== null) {
      rows.push({ name: t.calculator.chartProfit, amount: Math.max(0, metrics.estimatedProfit) });
    }
    return rows;
  }, [metrics, t]);

  const startEditCalculation = (record: ProfitCalculationRecord) => {
    setEditingRecord(record);
    setProduct(record.product);
    setDistrict(record.district);
    const h = record.forecastHorizonDays;
    setHorizonDays(h === 7 || h === 15 || h === 30 ? h : 30);
    setQuantityInput(String(record.quantityKg));
    setProductionInput(String(record.productionCost ?? 0));
    setTransportInput(String(record.transportCost ?? 0));
    setPackagingInput(String(record.packagingCost ?? 0));
  };

  const cancelEditCalculation = () => {
    setEditingRecord(null);
  };

  const handleSaveOrUpdate = async () => {
    if (saving || forecastState.loading || currentMarket.loading) return;
    if (!user?.emailVerified) {
      showToast(t.common.verifiedRequired, 'error');
      return;
    }
    if (!metrics.validQuantity || metrics.breakEvenPrice === null) {
      showToast(t.calculator.invalidQuantityWarning, 'error');
      return;
    }

    setSaving(true);
    const payload = {
      product,
      district,
      quantityKg: metrics.safeQuantity,
      productionCost: Number.isFinite(parsedProduction) && parsedProduction > 0 ? parsedProduction : 0,
      transportCost: Number.isFinite(parsedTransport) && parsedTransport > 0 ? parsedTransport : 0,
      packagingCost: Number.isFinite(parsedPackaging) && parsedPackaging > 0 ? parsedPackaging : 0,
      totalInvestment: metrics.totalInvestment,
      currentPrice: currentMarket.price,
      currentPriceSource: currentMarket.mandi
        ? `${currentMarket.mandi} (${currentMarket.source || 'Firestore'})`
        : null,
      currentPriceDate: currentMarket.date,
      forecastPrice: forecastState.available ? forecastState.price : null,
      forecastHorizonDays: horizonDays,
      predictionTimestamp: forecastState.predictionTimestamp,
      modelStatus: forecastState.modelStatus,
      expectedRevenue: metrics.expectedRevenue,
      estimatedProfit: metrics.estimatedProfit,
      profitMarginPct: metrics.profitMarginPct,
      breakEvenPrice: metrics.breakEvenPrice,
    };

    try {
      if (editingRecord) {
        await updateProfitCalculation(editingRecord.id, payload);
        setEditingRecord(null);
        await refreshSavedHistory();
        showToast(
          language === 'hi' ? 'लाभ गणना अपडेट की गई।' : 'Saved profit calculation updated in Firestore.',
          'success'
        );
      } else {
        await saveProfitCalculation(user.uid, payload);
        await refreshSavedHistory();
        showToast(
          language === 'hi' ? 'लाभ गणना Firestore में सहेजी गई।' : 'Profit calculation saved to Firestore.',
          'success'
        );
      }
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : language === 'hi'
          ? 'सहेजने में त्रुटि हुई।'
          : 'Save failed.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await deleteProfitCalculation(deleteTarget.id);
      if (editingRecord?.id === deleteTarget.id) {
        setEditingRecord(null);
      }
      setHistory((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      setDeleteTarget(null);
      showToast(
        language === 'hi' ? 'गणना हटाई गई।' : 'Saved calculation deleted.',
        'info'
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : language === 'hi' ? 'हटाने में विफल।' : 'Delete failed.',
        'error'
      );
    } finally {
      setDeleting(false);
    }
  };

  const displayModelStatus = (status: string | undefined | null) => {
    const s = String(status || '').trim().toLowerCase();
    if (language !== 'hi') return status || '';
    if (s.includes('not trained')) return t.calculator.modelUntrainedBadge;
    if (s.includes('unavailable')) return t.calculator.modelUnavailableBadge;
    if (s.includes('trained') || s.includes('fastapi')) {
      return t.calculator.modelTrainedBadge;
    }
    return status || '';
  };

  return (
    <div className="space-y-6">
      <div className="grid lg:grid-cols-12 gap-6">
        {/* Left Inputs Card */}
        <div className="lg:col-span-5 p-6 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#173F35] dark:text-[#F7F5ED]">
                {t.calculator.title}
              </h2>
              <p className="text-xs text-[#252C29]/70 dark:text-[#F2EFE5]/70 mt-1 leading-relaxed">
                {t.calculator.subtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={loadMarketAndForecast}
              disabled={currentMarket.loading || forecastState.loading}
              aria-label={t.common.refresh}
              className="p-2 rounded-lg bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/10 hover:bg-[#EFEEE4] cursor-pointer disabled:opacity-50 shrink-0"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-[#173F35] dark:text-[#C5A66A] ${
                  currentMarket.loading || forecastState.loading ? 'animate-spin' : ''
                }`}
              />
            </button>
          </div>

          {editingRecord && (
            <div className="p-3 rounded-xl bg-[#EFEEE4] dark:bg-[#101714] border border-[#285B48]/30 flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#173F35] dark:text-[#C5A66A]">
                {t.calculator.editingBanner}: {getProductDisplayName(editingRecord.product, language)}
              </span>
              <button
                type="button"
                onClick={cancelEditCalculation}
                className="text-xs underline cursor-pointer"
              >
                {t.calculator.cancelEditBtn}
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">{t.calculator.product}</label>
              <select
                value={product}
                onChange={(e) => setProduct(e.target.value)}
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
              <label className="block text-xs font-medium mb-1">{t.calculator.district}</label>
              <select
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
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
            <label className="block text-xs font-medium mb-1.5">{t.calculator.horizonLabel}</label>
            <div className="grid grid-cols-3 gap-2">
              {([7, 15, 30] as const).map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setHorizonDays(days)}
                  className={`py-2 px-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    horizonDays === days
                      ? 'bg-[#173F35] text-[#F7F5ED]'
                      : 'bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/15 dark:border-white/15 text-[#252C29]/80 dark:text-[#F2EFE5]/80'
                  }`}
                >
                  {formatNumber(days, language, 0)} {t.common.daysUnit}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">{t.calculator.quantityLabel}</label>
              <input
                type="number"
                min={0}
                step="any"
                value={quantityInput}
                onChange={(e) => setQuantityInput(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/15 dark:border-white/15 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">{t.calculator.productionCostLabel}</label>
              <input
                type="number"
                min={0}
                value={productionInput}
                onChange={(e) => setProductionInput(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/15 dark:border-white/15 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">{t.calculator.transportCostLabel}</label>
              <input
                type="number"
                min={0}
                value={transportInput}
                onChange={(e) => setTransportInput(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/15 dark:border-white/15 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">{t.calculator.packagingCostLabel}</label>
              <input
                type="number"
                min={0}
                value={packagingInput}
                onChange={(e) => setPackagingInput(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/15 dark:border-white/15 text-sm tabular-nums"
              />
            </div>
          </div>

          {!metrics.validQuantity && (
            <p role="alert" className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/30 p-3 rounded-xl">
              {t.calculator.invalidQuantityWarning}
            </p>
          )}

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              disabled={saving || !metrics.validQuantity || currentMarket.loading || forecastState.loading}
              onClick={handleSaveOrUpdate}
              className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#173F35] text-[#F7F5ED] text-xs font-semibold hover:bg-[#285B48] cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed"
            >
              <Save className="w-4 h-4" />
              {saving ? t.calculator.saving : editingRecord ? t.calculator.updateBtn : t.calculator.saveBtn}
            </button>
            {editingRecord && (
              <button
                type="button"
                onClick={cancelEditCalculation}
                className="py-2.5 px-4 rounded-xl border border-[#252C29]/15 dark:border-white/15 text-xs font-semibold cursor-pointer"
              >
                {t.calculator.cancelEditBtn}
              </button>
            )}
          </div>
        </div>

        {/* Right Read-Only Live Market + AI Forecast Cards & Calculation Metrics */}
        <div className="lg:col-span-7 space-y-6">
          {/* Two Distinct Read-Only Price Cards */}
          <div className="grid sm:grid-cols-2 gap-4">
            {/* CURRENT MARKET PRICE */}
            <div className="p-5 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold tracking-wide uppercase text-[#285B48] dark:text-[#A8B99A]">
                  {t.calculator.currentMarketCardTitle}
                </p>
                <span className="text-[11px] text-[#252C29]/60 dark:text-[#F2EFE5]/60">
                  {t.calculator.currentMarketSubtitle}
                </span>
              </div>

              {currentMarket.loading ? (
                <div className="h-8 w-32 rounded-lg bg-[#EFEEE4] dark:bg-white/10 animate-pulse" />
              ) : currentMarket.price !== null ? (
                <>
                  <p className="text-2xl font-bold tabular-nums text-[#173F35] dark:text-[#F7F5ED]">
                    {formatCurrency(currentMarket.price, language, 2)} / {t.common.kgUnit}
                  </p>
                  <div className="space-y-0.5 text-[11px] text-[#252C29]/70 dark:text-[#F2EFE5]/70">
                    <p>
                      {t.calculator.sourceLabel}: <strong>{currentMarket.mandi}</strong> ({currentMarket.source})
                    </p>
                    <p>
                      {t.calculator.lastUpdatedLabel}: <span className="tabular-nums">{currentMarket.date || '—'}</span>
                    </p>
                  </div>
                </>
              ) : (
                <div className="space-y-1">
                  <p className="text-sm font-bold text-[#252C29] dark:text-[#F7F5ED]">
                    {t.calculator.noObservedPrice}
                  </p>
                  <p className="text-[11px] text-[#252C29]/65 dark:text-[#F2EFE5]/65 leading-relaxed">
                    {t.calculator.noObservedHint}
                  </p>
                </div>
              )}
            </div>

            {/* AI FORECAST SELLING PRICE */}
            <div className="p-5 rounded-2xl bg-[#EFEEE4] dark:bg-[#17211D] border border-[#C5A66A]/45 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold tracking-wide uppercase text-[#173F35] dark:text-[#C5A66A]">
                  {t.calculator.forecastCardTitle}
                </p>
                <button
                  type="button"
                  onClick={() => navigateToPricePrediction(product, district, horizonDays)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#173F35] dark:text-[#C5A66A] hover:underline cursor-pointer shrink-0"
                >
                  {t.calculator.viewPricePrediction}
                  <ArrowUpRight className="w-3 h-3" />
                </button>
              </div>

              {forecastState.loading ? (
                <div className="h-8 w-36 rounded-lg bg-white/60 dark:bg-white/10 animate-pulse" />
              ) : forecastState.available && forecastState.price !== null ? (
                <>
                  <p className="text-2xl font-bold tabular-nums text-[#173F35] dark:text-[#F7F5ED]">
                    {formatCurrency(forecastState.price, language, 2)} / {t.common.kgUnit}
                  </p>
                  <div className="space-y-0.5 text-[11px] text-[#252C29]/75 dark:text-[#F2EFE5]/75">
                    <p>
                      ML Service: <strong className="text-[#285B48] dark:text-[#A8B99A]">Connected</strong> ·{' '}
                      {t.calculator.horizonMetaLabel}: {formatNumber(horizonDays, language, 0)} {t.common.daysUnit}
                    </p>
                    <p>
                      Price Model: <strong>{displayModelStatus(forecastState.modelStatus)}</strong> · Forecast:{' '}
                      <strong>Available</strong>
                    </p>
                    <p>
                      {t.calculator.lastUpdatedLabel}:{' '}
                      <span className="tabular-nums">{formatTimestampDisplay(forecastState.predictionTimestamp, language)}</span>
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-sm font-bold text-amber-900 dark:text-amber-200">
                    Forecast: {t.calculator.unavailableValue}
                  </p>
                  <div className="space-y-0.5 text-[11px] text-[#252C29]/75 dark:text-[#F2EFE5]/75">
                    <p>
                      ML Service:{' '}
                      <strong className={forecastState.mlServiceConnected ? 'text-[#285B48] dark:text-[#A8B99A]' : 'text-red-700 dark:text-red-300'}>
                        {forecastState.mlServiceConnected ? 'Connected' : 'Disconnected'}
                      </strong>{' '}
                      · {t.calculator.horizonMetaLabel}: {formatNumber(horizonDays, language, 0)} {t.common.daysUnit}
                    </p>
                    <p>
                      Price Model:{' '}
                      <strong>
                        {displayModelStatus(forecastState.modelStatus)}
                        {forecastState.rawRegistryStatus && forecastState.rawRegistryStatus !== forecastState.modelStatus
                          ? ` (${forecastState.rawRegistryStatus})`
                          : ''}
                      </strong>
                    </p>
                    <p>
                      {t.calculator.lastUpdatedLabel}:{' '}
                      <span className="tabular-nums">{formatTimestampDisplay(forecastState.predictionTimestamp, language)}</span>
                    </p>
                  </div>
                </>
              )}
            </div>
          </div>

          {!forecastState.loading && !forecastState.available && (
            <div
              role="status"
              className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300/70 dark:border-amber-700/60 flex items-start gap-3 text-xs"
            >
              <Info className="w-4 h-4 text-amber-800 dark:text-amber-300 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-bold text-amber-950 dark:text-amber-200">
                  {t.calculator.forecastUnavailableTitle}
                </p>
                <p className="text-amber-900/90 dark:text-amber-200/85 leading-relaxed">
                  {t.calculator.forecastUnavailableBody}
                </p>
              </div>
            </div>
          )}

          {/* Computed Metric Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10">
              <p className="text-xs text-[#252C29]/65 dark:text-[#F2EFE5]/65">{t.calculator.totalInvestment}</p>
              <p className="text-xl font-bold tabular-nums mt-1">
                {formatCurrency(metrics.totalInvestment, language, 0)}
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10">
              <p className="text-xs text-[#252C29]/65 dark:text-[#F2EFE5]/65">{t.calculator.expectedRevenue}</p>
              <p className="text-xl font-bold tabular-nums mt-1">
                {metrics.expectedRevenue !== null ? formatCurrency(metrics.expectedRevenue, language, 0) : '—'}
              </p>
              {metrics.expectedRevenue === null && (
                <p className="text-[11px] text-[#252C29]/55 dark:text-[#F2EFE5]/55 mt-1">{t.calculator.awaitingTrainedModel}</p>
              )}
            </div>
            <div className="p-4 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10">
              <p className="text-xs text-[#252C29]/65 dark:text-[#F2EFE5]/65">{t.calculator.estimatedProfit}</p>
              <p
                className={`text-xl font-bold tabular-nums mt-1 ${
                  metrics.estimatedProfit === null
                    ? 'text-[#252C29]/70 dark:text-[#F2EFE5]/70'
                    : metrics.estimatedProfit >= 0
                    ? 'text-[#285B48] dark:text-[#A8B99A]'
                    : 'text-red-600'
                }`}
              >
                {metrics.estimatedProfit !== null ? formatCurrency(metrics.estimatedProfit, language, 0) : '—'}
              </p>
              {metrics.estimatedProfit === null && (
                <p className="text-[11px] text-[#252C29]/55 dark:text-[#F2EFE5]/55 mt-1">{t.calculator.awaitingTrainedModel}</p>
              )}
            </div>
            <div className="p-4 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10">
              <p className="text-xs text-[#252C29]/65 dark:text-[#F2EFE5]/65">{t.calculator.profitMargin}</p>
              <p className="text-xl font-bold tabular-nums mt-1">
                {metrics.profitMarginPct !== null ? `${formatNumber(metrics.profitMarginPct, language, 1)}%` : '—'}
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 sm:col-span-2">
              <p className="text-xs text-[#252C29]/65 dark:text-[#F2EFE5]/65">{t.calculator.breakEvenPrice}</p>
              <p className="text-xl font-bold tabular-nums mt-1">
                {metrics.breakEvenPrice !== null
                  ? `${formatCurrency(metrics.breakEvenPrice, language, 2)} / ${t.common.kgUnit}`
                  : '—'}
              </p>
            </div>
          </div>

          <div className="p-6 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10">
            <h3 className="text-sm font-bold text-[#173F35] dark:text-[#F7F5ED] mb-4">{t.calculator.chartTitle}</h3>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={breakdownChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(128,128,128,0.15)" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="amount" name="INR (₹)" fill="#285B48" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>

      {/* Saved Calculations with Edit & Delete Confirmation */}
      <div className="p-6 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 space-y-4">
        <h3 className="text-sm font-bold text-[#173F35] dark:text-[#F7F5ED]">{t.calculator.savedTitle}</h3>
        {history.length === 0 ? (
          <p className="text-xs text-[#252C29]/65 dark:text-[#F2EFE5]/65">{t.calculator.noSavedYet}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#252C29]/10 dark:border-white/10 text-left text-[#252C29]/65 dark:text-[#F2EFE5]/65">
                  <th className="py-2 pr-3">{t.calculator.colProduct}</th>
                  <th className="py-2 pr-3">{t.calculator.colDistrict}</th>
                  <th className="py-2 pr-3 text-right">{t.calculator.colQty}</th>
                  <th className="py-2 pr-3 text-right">{t.calculator.colHorizon}</th>
                  <th className="py-2 pr-3 text-right">{t.calculator.colInvestment}</th>
                  <th className="py-2 pr-3 text-right">{t.calculator.colCurrentObs}</th>
                  <th className="py-2 pr-3 text-right">{t.calculator.colForecast}</th>
                  <th className="py-2 pr-3 text-right">{t.calculator.colBreakEven}</th>
                  <th className="py-2 pr-3 text-right">{t.calculator.colProfit}</th>
                  <th className="py-2 pr-3">{t.calculator.colStatus}</th>
                  <th className="py-2 text-right">{t.calculator.colAction}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#252C29]/8 dark:divide-white/8 tabular-nums">
                {history.map((h) => {
                  const isEditing = editingRecord?.id === h.id;
                  const inv =
                    typeof h.totalInvestment === 'number'
                      ? h.totalInvestment
                      : (h.productionCost ?? 0) + (h.transportCost ?? 0) + (h.packagingCost ?? 0);
                  return (
                    <tr key={h.id} className={`h-11 ${isEditing ? 'bg-[#EFEEE4]/60 dark:bg-[#285B48]/20' : ''}`}>
                      <td className="pr-3 font-medium">{getProductDisplayName(h.product, language)}</td>
                      <td className="pr-3">{getDistrictDisplayName(h.district, language)}</td>
                      <td className="pr-3 text-right">{formatNumber(h.quantityKg, language, 0)}</td>
                      <td className="pr-3 text-right">{formatNumber(h.forecastHorizonDays ?? 30, language, 0)}{t.common.daysShort}</td>
                      <td className="pr-3 text-right">{formatCurrency(inv, language, 0)}</td>
                      <td className="pr-3 text-right">
                        {h.currentPrice !== null && h.currentPrice !== undefined ? formatCurrency(h.currentPrice, language, 2) : '—'}
                      </td>
                      <td className="pr-3 text-right">
                        {h.forecastPrice !== null && h.forecastPrice !== undefined ? formatCurrency(h.forecastPrice, language, 2) : '—'}
                      </td>
                      <td className="pr-3 text-right">{formatCurrency(h.breakEvenPrice, language, 2)}</td>
                      <td className="pr-3 text-right font-bold">
                        {h.estimatedProfit !== null && h.profitMarginPct !== null
                          ? `${formatCurrency(h.estimatedProfit, language, 0)} (${formatNumber(h.profitMarginPct, language, 1)}%)`
                          : t.calculator.unavailableValue}
                      </td>
                      <td className="pr-3 text-[11px] text-[#252C29]/70 dark:text-[#F2EFE5]/70 max-w-[160px] truncate">
                        {displayModelStatus(h.modelStatus || 'Legacy Saved Record')}
                      </td>
                      <td className="text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => startEditCalculation(h)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F7F5ED] dark:bg-[#101714] hover:bg-[#EFEEE4] text-[#173F35] dark:text-[#C5A66A] font-medium cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" /> {t.common.edit}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(h)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-red-50 dark:bg-red-950/30 hover:bg-red-100 text-red-700 dark:text-red-300 font-medium cursor-pointer"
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

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-calc-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/15 dark:border-white/15 p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 text-red-700 dark:text-red-300">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <h3 id="delete-calc-title" className="text-base font-bold">
                  {t.calculator.deleteModalTitle}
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
              {t.calculator.deleteModalBody}
            </p>
            <div className="p-4 rounded-xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/10 dark:border-white/10 text-xs space-y-1.5">
              <div className="flex justify-between gap-3">
                <span className="text-[#252C29]/65 dark:text-[#F2EFE5]/65">{t.calculator.product}</span>
                <span className="font-semibold">{getProductDisplayName(deleteTarget.product, language)}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#252C29]/65 dark:text-[#F2EFE5]/65">{t.calculator.district}</span>
                <span className="font-semibold">{getDistrictDisplayName(deleteTarget.district, language)}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#252C29]/65 dark:text-[#F2EFE5]/65">{t.calculator.colQty}</span>
                <span className="font-semibold tabular-nums">{formatNumber(deleteTarget.quantityKg, language, 0)} {t.common.kgUnit}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#252C29]/65 dark:text-[#F2EFE5]/65">{t.calculator.breakEvenPrice}</span>
                <span className="font-bold tabular-nums">{formatCurrency(deleteTarget.breakEvenPrice, language, 2)}</span>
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
                {deleting ? t.markets.deleting : t.calculator.confirmDelete}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

type ReportMetricsResponse = PdfMetricsResponse;

export const ReportsAnalyticsView: React.FC = () => {
  const { user, selectedDistrict, language, t, setActiveFiltersSummary, showToast } = useApp();
  const [reportType, setReportType] = useState<SavedReportRecord['reportType']>('market');
  const [district, setDistrict] = useState(selectedDistrict);
  const [reports, setReports] = useState<SavedReportRecord[]>([]);
  const [generating, setGenerating] = useState(false);
  const [metricsSnapshot, setMetricsSnapshot] = useState<ReportMetricsResponse | null>(null);

  useEffect(() => {
    setDistrict(selectedDistrict);
  }, [selectedDistrict]);

  useEffect(() => {
    setActiveFiltersSummary(`Page=Reports & Analytics, ReportType=${reportType}, District=${district}`);
  }, [reportType, district, setActiveFiltersSummary]);

  useEffect(() => {
    fetch('/api/ml/metrics')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setMetricsSnapshot(data);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!user?.uid) return;
    listSavedReports(user.uid).then(setReports).catch(() => {});
  }, [user?.uid]);

  const buildAndDownloadPdf = async () => {
    setGenerating(true);
    try {
      const focusProduct = 'Himalayan Apple';
      const [
        metricsRes,
        demandRes,
        priceRes,
        yieldRes,
        anomalyRes,
        seasonalRes,
        recRes,
        weatherRes,
        obsList,
      ] = await Promise.all([
        fetch('/api/ml/metrics'),
        fetch('/api/ml/demand', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ product: focusProduct, district, horizonDays: 30 }),
        }),
        fetch('/api/ml/price', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ product: focusProduct, district, horizonDays: 30 }),
        }),
        fetch('/api/ml/yield', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ crop: focusProduct, district, rainfallMm: 140, tempC: 18, soilPh: 6.4 }),
        }),
        fetch('/api/ml/anomalies', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ product: focusProduct, district }),
        }),
        fetch('/api/ml/seasonal', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ product: focusProduct, district }),
        }),
        fetch('/api/ml/recommendations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ district, language, preferredProducts: [focusProduct, 'Raw Forest Honey', 'Mandua (Finger Millet)'] }),
        }),
        fetch(`/api/weather?district=${encodeURIComponent(district)}`),
        user?.uid ? listMarketObservations(user.uid).catch(() => []) : Promise.resolve([]),
      ]);

      if (
        [metricsRes, demandRes, priceRes, yieldRes, anomalyRes, seasonalRes, weatherRes].some((r) => !r.ok)
      ) {
        throw new Error(
          language === 'hi'
            ? 'एक या अधिक बैकएंड सेवाएं त्रुटि दे रही हैं। कृपया पुनः प्रयास करें।'
            : 'One or more backend intelligence endpoints returned an error. Please retry.'
        );
      }

      const [metrics, demand, price, cropYield, anomalies, seasonal, weather, recData] = await Promise.all([
        metricsRes.json(),
        demandRes.json(),
        priceRes.json(),
        yieldRes.json(),
        anomalyRes.json(),
        seasonalRes.json(),
        weatherRes.json(),
        recRes.ok ? recRes.json() : Promise.resolve({ recommendations: [] }),
      ]);

      setMetricsSnapshot(metrics as ReportMetricsResponse);

      const generatedAt = new Date().toISOString();
      const safeDistrict = String(district || '').trim().toLowerCase();
      const safeFocusProduct = String(focusProduct || '').trim().toLowerCase();
      const districtObs = (obsList || []).filter(
        (o) => String(o.district || '').trim().toLowerCase() === safeDistrict
      );

      const metricsTyped = metrics as ReportMetricsResponse;
      const priceModel = (metricsTyped.models || []).find((m) => m.id === 'price_prediction');
      const priceTrained = Boolean(
        metricsTyped.mlServiceConnected === true &&
          priceModel?.trained === true &&
          priceModel?.artifactExists !== false &&
          price?.mode === 'FASTAPI_ML_SERVICE'
      );
      const matchingObs = districtObs.find(
        (o) => String(o.product || '').trim().toLowerCase() === safeFocusProduct
      ) || districtObs[0] || null;

      const { doc: docPdf } = buildIntelligenceBriefPdf({
        reportType,
        district,
        product: focusProduct,
        generatedAt,
        metrics: metricsTyped,
        weather,
        demand,
        price,
        cropYield,
        anomalies,
        seasonal,
        recommendations: Array.isArray(recData?.recommendations) ? recData.recommendations : [],
        observedMandiRecords: districtObs,
        profitPlanner: {
          horizonDays: 30,
          mlServiceConnected: metricsTyped.mlServiceConnected === true,
          currentObservationAvailable: Boolean(matchingObs),
          currentObservationSummary: matchingObs
            ? `Available (${matchingObs.product} at ${matchingObs.mandi}, ${matchingObs.observationDate || 'N/A'}, INR ${matchingObs.pricePerKg}/kg)`
            : `Unavailable (0 recorded Firestore observations for ${focusProduct} in ${district})`,
          forecastAvailable: priceTrained,
          priceModelStatus: priceTrained
            ? 'Trained & Validated'
            : `Not Trained / Not Validated (${priceModel?.status || 'BLOCKED_INSUFFICIENT_DATA'})`,
          projectionsAvailable: priceTrained,
        },
      });

      const trainedCount = (metricsTyped.models || []).filter(
        (m) => m.trained && m.artifactExists !== false
      ).length;

      const title =
        language === 'hi'
          ? `पहाड़पल्स ${reportType.toUpperCase()} रिपोर्ट — ${getDistrictDisplayName(district, language)}`
          : `PahadPulse ${reportType.toUpperCase()} Report — ${district}`;

      const localizedSummary =
        language === 'hi'
          ? `जिला: ${getDistrictDisplayName(district, 'hi')} | इंजन: ${metrics.engineMode} | प्रशिक्षित मॉडल: ${trainedCount}/5 | तापमान: ${weather.temperatureC ?? '—'}°C | संदर्भ मूल्य (आधार रेखा): ₹${price.current_reference_price ?? '—'}`
          : `District: ${district} | Engine: ${metrics.engineMode} | Trained ML: ${trainedCount}/5 | Dataset: ${metrics.datasetSource} | Weather: ${weather.temperatureC ?? 'N/A'}C`;

      docPdf.save(`pahadpulse_${reportType}_${safeDistrict.replace(/\s+/g, '_') || 'uttarakhand'}.pdf`);

      if (user?.emailVerified) {
        const saved = await saveReportMetadata(user.uid, {
          title,
          reportType,
          district,
          summary: localizedSummary,
          modelSource: `${metrics.engineMode} (${trainedCount}/5 Trained)`,
        });
        setReports((prev) => [saved, ...prev]);
      }
      showToast(language === 'hi' ? 'पीडीएफ रिपोर्ट डाउनलोड और सहेजी गई।' : 'PDF report downloaded and archived.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : language === 'hi' ? 'रिपोर्ट निर्माण विफल रहा।' : 'Report generation failed.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="p-6 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-base font-bold text-[#173F35] dark:text-[#F7F5ED]">{t.reports.title}</h2>
          <p className="text-xs text-[#252C29]/70 dark:text-[#F2EFE5]/70">{t.reports.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={reportType}
            onChange={(e) => setReportType(e.target.value as SavedReportRecord['reportType'])}
            className="px-3 py-2 rounded-xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/15 text-xs font-medium"
          >
            <option value="market">{t.reports.typeMarket}</option>
            <option value="demand">{t.reports.typeDemand}</option>
            <option value="price">{t.reports.typePrice}</option>
            <option value="tourism">{t.reports.typeTourism}</option>
            <option value="comparison">{t.reports.typeComparison}</option>
          </select>

          <select
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/15 text-xs font-medium"
          >
            {UTTARAKHAND_DISTRICTS.map((d) => (
              <option key={d.name} value={d.name}>{getDistrictDisplayName(d.name, language)}</option>
            ))}
          </select>

          <button
            type="button"
            onClick={buildAndDownloadPdf}
            disabled={generating}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#173F35] text-[#F7F5ED] text-xs font-semibold hover:bg-[#285B48] cursor-pointer disabled:opacity-60"
          >
            <Download className="w-4 h-4" />
            {generating ? t.reports.buildingPdf : t.reports.generateBtn}
          </button>
        </div>
      </div>

      {metricsSnapshot && (
        <div className="p-5 rounded-2xl bg-[#EFEEE4] dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-[#173F35] dark:text-[#C5A66A]">{t.reports.provenanceTitle}</p>
              <p className="text-xs text-[#252C29]/75 dark:text-[#F2EFE5]/75">
                FastAPI: <strong>{metricsSnapshot.mlServiceConnected ? 'Connected' : 'Disconnected'}</strong> ·{' '}
                {metricsSnapshot.validationStatus} · {t.demand.datasetPrefix}: {metricsSnapshot.datasetSource}
              </p>
            </div>
            <span className="text-[11px] font-medium text-[#252C29]/70 dark:text-[#F2EFE5]/70">
              {t.reports.lastUpdated}: {metricsSnapshot.lastUpdated || t.reports.notAvailableUntrained}
            </span>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
            {metricsSnapshot.models.map((m) => (
              <div key={m.id} className="p-3 rounded-xl bg-white dark:bg-[#101714] border border-[#252C29]/8 space-y-1">
                <p className="font-semibold text-[#173F35] dark:text-[#F7F5ED]">{m.name}</p>
                <p className="text-[10px] text-[#252C29]/60 dark:text-[#F2EFE5]/60">{m.algorithms.join(' · ')}</p>
                <p className="text-[11px] text-[#285B48] dark:text-[#C5A66A] font-medium">{m.status}</p>
                <p className="text-[11px] text-[#252C29]/65 dark:text-[#F2EFE5]/65 tabular-nums">
                  {m.trained && m.metricsAvailable && m.metrics
                    ? 'mae' in m.metrics
                      ? `MAE ${m.metrics.mae} · RMSE ${m.metrics.rmse} · R² ${m.metrics.r2}`
                      : `Flagged ${m.metrics.flaggedRatePct}% · Contamination ${m.metrics.contamination}`
                    : m.status === 'BLOCKED_INSUFFICIENT_DATA'
                    ? `${m.usableGenuineRecords ?? 0} genuine · ${m.syntheticRecordsExcluded ?? metricsSnapshot.datasetAudit?.synthetic_records_excluded ?? 0} syn excluded · 0 artifacts`
                    : t.reports.metricsUnavailableSample}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="p-6 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 space-y-4">
        <h3 className="text-sm font-bold text-[#173F35] dark:text-[#F7F5ED]">{t.reports.archivedReports}</h3>
        {reports.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <FileText className="w-8 h-8 text-[#A8B99A] mx-auto" />
            <p className="text-sm text-[#252C29]/70 dark:text-[#F2EFE5]/70">{t.reports.emptyReports}</p>
          </div>
        ) : (
          <div className="divide-y divide-[#252C29]/10 dark:divide-white/10">
            {reports.map((r) => (
              <div key={r.id} className="py-4 flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-sm font-bold text-[#173F35] dark:text-[#F7F5ED]">{r.title}</p>
                  <p className="text-xs text-[#252C29]/75 dark:text-[#F2EFE5]/75">{r.summary}</p>
                  <p className="text-[11px] text-[#285B48] dark:text-[#C5A66A]">
                    {t.reports.sourcePrefix}: {r.modelSource}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    deleteSavedReport(r.id)
                      .then(() => {
                        setReports((p) => p.filter((x) => x.id !== r.id));
                        showToast(language === 'hi' ? 'सहेजी गई रिपोर्ट हटाई गई।' : 'Archived report deleted.', 'info');
                      })
                      .catch((err) => showToast(err instanceof Error ? err.message : language === 'hi' ? 'हटाने में विफल।' : 'Delete failed.', 'error'))
                  }
                  className="p-2 text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const MyProductsView: React.FC = () => {
  const { user, selectedDistrict, language, t, showToast } = useApp();
  const [items, setItems] = useState<UserProductRecord[]>([]);
  const [name, setName] = useState('Himalayan Apple');
  const [category, setCategory] = useState('Fruits');
  const [district, setDistrict] = useState(selectedDistrict);
  const [unit, setUnit] = useState('kg');
  const [currentPrice, setCurrentPrice] = useState('115');
  const [targetPrice, setTargetPrice] = useState('135');
  const [quantityKg, setQuantityKg] = useState('250');

  useEffect(() => {
    setDistrict(selectedDistrict);
  }, [selectedDistrict]);

  useEffect(() => {
    if (!user?.uid) return;
    listUserProducts(user.uid).then(setItems).catch(() => {});
  }, [user?.uid]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.emailVerified) {
      showToast(t.common.verifiedRequired, 'error');
      return;
    }
    try {
      const created = await createUserProduct(user.uid, {
        name,
        category,
        district,
        unit,
        currentPrice: Number(currentPrice),
        targetPrice: Number(targetPrice),
        quantityKg: Number(quantityKg),
      });
      setItems((prev) => [created, ...prev]);
      showToast(
        language === 'hi'
          ? `${getProductDisplayName(name, language)} मेरे उत्पाद में जोड़ा गया।`
          : `${name} added to My Products.`,
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : language === 'hi' ? 'उत्पाद जोड़ा नहीं जा सका।' : 'Unable to add product.', 'error');
    }
  };

  return (
    <div className="grid lg:grid-cols-12 gap-6">
      <form
        onSubmit={handleAdd}
        className="lg:col-span-4 p-6 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 space-y-4 h-fit"
      >
        <h2 className="text-base font-bold text-[#173F35] dark:text-[#F7F5ED]">{t.products.title}</h2>
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium mb-1">{t.products.productName}</label>
            <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/15 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-medium mb-1">{t.products.category}</label>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-2.5 py-2 rounded-xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/15 text-xs">
                <option value="Fruits">{getCategoryDisplayName('Fruits', language)}</option>
                <option value="Spices & Honey">{getCategoryDisplayName('Spices & Honey', language)}</option>
                <option value="Grains & Pulses">{getCategoryDisplayName('Grains & Pulses', language)}</option>
                <option value="Botanicals">{getCategoryDisplayName('Botanicals', language)}</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">{t.products.district}</label>
              <select value={district} onChange={(e) => setDistrict(e.target.value)} className="w-full px-2.5 py-2 rounded-xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/15 text-xs">
                {UTTARAKHAND_DISTRICTS.map((d) => (
                  <option key={d.name} value={d.name}>{getDistrictDisplayName(d.name, language)}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-medium mb-1">{t.products.currentInr}</label>
              <input type="number" min={1} value={currentPrice} onChange={(e) => setCurrentPrice(e.target.value)} className="w-full px-2.5 py-2 rounded-xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/15 text-xs tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">{t.products.targetInr}</label>
              <input type="number" min={1} value={targetPrice} onChange={(e) => setTargetPrice(e.target.value)} className="w-full px-2.5 py-2 rounded-xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/15 text-xs tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">{t.products.stock} ({unit})</label>
              <input type="number" min={0} value={quantityKg} onChange={(e) => setQuantityKg(e.target.value)} className="w-full px-2.5 py-2 rounded-xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/15 text-xs tabular-nums" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">{t.products.unit}</label>
            <input type="text" value={unit} onChange={(e) => setUnit(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/15 text-xs" />
          </div>
        </div>
        <button type="submit" className="w-full py-2.5 px-4 rounded-xl bg-[#173F35] text-[#F7F5ED] text-xs font-semibold hover:bg-[#285B48] cursor-pointer">
          {t.products.saveProduct}
        </button>
      </form>

      <div className="lg:col-span-8 p-6 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 space-y-4">
        <h3 className="text-base font-bold text-[#173F35] dark:text-[#F7F5ED]">{t.products.inventoryTitle}</h3>
        {items.length === 0 ? (
          <p className="text-sm text-[#252C29]/65 dark:text-[#F2EFE5]/65 py-8">{t.products.emptyInventory}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#252C29]/10 text-left text-[#252C29]/65 dark:text-[#F2EFE5]/65">
                  <th className="py-2 pr-3">{t.calculator.colProduct}</th>
                  <th className="py-2 pr-3">{t.calculator.colDistrict}</th>
                  <th className="py-2 pr-3 text-right">{t.products.stock}</th>
                  <th className="py-2 pr-3 text-right">{t.products.currentInr}</th>
                  <th className="py-2 pr-3 text-right">{t.products.targetInr}</th>
                  <th className="py-2 text-right">{t.calculator.colAction}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#252C29]/8 tabular-nums">
                {items.map((item) => (
                  <tr key={item.id} className="h-10">
                    <td className="pr-3 font-semibold">{getProductDisplayName(item.name, language)}</td>
                    <td className="pr-3">{getDistrictDisplayName(item.district, language)}</td>
                    <td className="pr-3 text-right">{formatNumber(item.quantityKg ?? 0, language, 0)} {item.unit}</td>
                    <td className="pr-3 text-right">{formatCurrency(item.currentPrice, language, 0)}</td>
                    <td className="pr-3 text-right text-[#285B48] dark:text-[#C5A66A] font-semibold">
                      {formatCurrency(item.targetPrice ?? 0, language, 0)}
                    </td>
                    <td className="text-right">
                      <button
                        type="button"
                        onClick={() =>
                          deleteUserProduct(item.id)
                            .then(() => {
                              setItems((p) => p.filter((x) => x.id !== item.id));
                              showToast(language === 'hi' ? 'उत्पाद हटाया गया।' : 'Product removed.', 'info');
                            })
                            .catch((err) => showToast(err instanceof Error ? err.message : language === 'hi' ? 'हटाने में विफल।' : 'Remove failed.', 'error'))
                        }
                        className="text-red-600 hover:underline cursor-pointer"
                      >
                        {t.common.remove}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
