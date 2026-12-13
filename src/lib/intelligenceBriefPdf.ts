import { jsPDF } from 'jspdf';

export interface PdfModelMetricsRegression {
  mae: number;
  rmse: number;
  r2: number;
}

export interface PdfModelMetricsAnomaly {
  flaggedRatePct: number;
  contamination: number;
}

export interface PdfRegistryModel {
  id: string;
  name: string;
  algorithms: string[];
  status: string;
  trained: boolean;
  metricsAvailable: boolean;
  datasetSource: string;
  lastUpdated: string | null;
  metrics: PdfModelMetricsRegression | PdfModelMetricsAnomaly | null;
  usableGenuineRecords?: number;
  syntheticRecordsExcluded?: number;
  artifactExists?: boolean;
  artifactFiles?: string[];
  forecastAvailable?: boolean;
  predictionSource?: 'TRAINED_ML_MODEL' | 'STATISTICAL_BASELINE_ONLY';
  blockedReason?: string | null;
  missingRequirements?: string[];
}

export interface PdfDatasetAudit {
  dataset_file?: string;
  total_records?: number;
  genuine_records?: number;
  synthetic_records_excluded?: number;
  unique_dates_genuine?: number;
  date_range_genuine?: string[];
  districts_genuine?: string[];
  markets_genuine?: string[];
  commodities_genuine_count?: number;
}

export interface PdfMetricsResponse {
  mlServiceConfigured?: boolean;
  mlServiceConnected: boolean;
  mlServiceUrl?: string | null;
  engineMode: string;
  isDemoData: boolean;
  metricsAvailable: boolean;
  validationStatus: string;
  datasetSource: string;
  lastUpdated: string | null;
  notice: string;
  datasetAudit?: PdfDatasetAudit | null;
  models: PdfRegistryModel[];
}

export interface PdfIntelligenceInputs {
  reportType: string;
  district: string;
  product?: string;
  generatedAt?: string;
  metrics: PdfMetricsResponse;
  weather?: {
    temperatureC?: number;
    condition?: string;
    precipitationMm?: number;
    humidityPct?: number;
  };
  demand?: {
    mode?: string;
    ml_status?: string;
    forecast?: { date?: string; ensemble_demand?: number; xgboost_demand?: number; rf_demand?: number }[];
  };
  price?: {
    mode?: string;
    ml_status?: string;
    current_reference_price?: number;
    movement_direction?: string;
    expected_movement_pct?: number;
    best_selling_window?: { date?: string; predicted_price?: number };
    forecast?: { date?: string; predicted_price?: number }[];
  };
  cropYield?: {
    mode?: string;
    ml_status?: string;
    crop?: string;
    estimated_yield_qtl_ha?: number;
    rf_yield?: number;
    xgb_yield?: number;
    production_risk?: string;
  };
  anomalies?: {
    mode?: string;
    ml_status?: string;
    anomaly_count?: number;
    results?: { date?: string; price_per_kg?: number; is_anomaly?: boolean }[];
  };
  seasonal?: {
    mode?: string;
    ml_status?: string;
    series?: { month?: string; seasonalDemand?: number; seasonalPrice?: number; festivalWindow?: boolean; harvestWindow?: boolean }[];
  };
  recommendations?: {
    title?: string;
    explanation?: string;
    supportingData?: string;
    engineMode?: string;
  }[];
  observedMandiRecords?: {
    product: string;
    district: string;
    mandi: string;
    observationDate?: string;
    pricePerKg: number;
    source?: string;
  }[];
  profitPlanner?: {
    horizonDays: number;
    mlServiceConnected: boolean;
    currentObservationAvailable: boolean;
    currentObservationSummary: string;
    forecastAvailable: boolean;
    priceModelStatus: string;
    projectionsAvailable: boolean;
  };
}

/**
 * jsPDF Helvetica natively encodes ASCII cleanly; normalize punctuation & units
 * so exported PDFs render cleanly without glyph artifacts.
 */
export function toPdfAscii(input: unknown): string {
  const raw = String(input ?? '');
  return raw
    .replace(/₹/g, 'INR ')
    .replace(/²/g, '2')
    .replace(/°C/g, 'C')
    .replace(/°/g, ' deg')
    .replace(/[—–]/g, '-')
    .replace(/·/g, '|')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/≥/g, '>=')
    .replace(/≤/g, '<=')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatMetricsCell(m: PdfRegistryModel): string {
  if (m.trained && m.metricsAvailable && m.metrics) {
    if ('mae' in m.metrics) {
      return `MAE: ${m.metrics.mae} | RMSE: ${m.metrics.rmse} | R2: ${m.metrics.r2}`;
    }
    return `Flagged: ${m.metrics.flaggedRatePct}% | Contam: ${m.metrics.contamination}`;
  }
  return 'N/A (Not Trained)';
}

function formatTrainingStatusLabel(m: PdfRegistryModel, mlConnected: boolean): string {
  if (m.trained && m.artifactExists !== false) {
    return 'TRAINED';
  }
  if (m.status === 'BLOCKED_INSUFFICIENT_DATA') {
    return 'BLOCKED_INSUFFICIENT_DATA';
  }
  return mlConnected ? toPdfAscii(m.status || 'NOT_TRAINED') : 'NOT_TRAINED_BASELINE_ONLY';
}

export function buildIntelligenceBriefPdf(input: PdfIntelligenceInputs): {
  doc: jsPDF;
  extractedTextLines: string[];
} {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const generatedAt = input.generatedAt || new Date().toISOString();
  const focusProduct = input.product || 'Himalayan Apple';
  const metrics = input.metrics;
  const audit = metrics.datasetAudit || null;
  const genuineTotal = typeof audit?.genuine_records === 'number' ? audit.genuine_records : 0;
  const syntheticExcluded = typeof audit?.synthetic_records_excluded === 'number' ? audit.synthetic_records_excluded : 0;
  const trainedCount = (metrics.models || []).filter((m) => m.trained && m.artifactExists !== false).length;
  const totalModels = (metrics.models || []).length || 5;

  const extractedTextLines: string[] = [];
  let cursorY = 16;

  const addLineRaw = (text: string, x: number, y: number, maxWidth?: number) => {
    const clean = toPdfAscii(text);
    if (!clean) return 0;
    if (maxWidth) {
      const wrapped = doc.splitTextToSize(clean, maxWidth) as string[];
      doc.text(wrapped, x, y);
      extractedTextLines.push(...wrapped);
      return wrapped.length;
    }
    doc.text(clean, x, y);
    extractedTextLines.push(clean);
    return 1;
  };

  const ensureSpace = (neededMm: number) => {
    if (cursorY + neededMm > 282) {
      doc.addPage();
      cursorY = 16;
    }
  };

  const drawSectionHeading = (title: string) => {
    ensureSpace(14);
    doc.setFillColor(239, 238, 228);
    doc.rect(14, cursorY - 4.5, 182, 7.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(23, 63, 53);
    addLineRaw(title, 16, cursorY + 0.5);
    doc.setTextColor(37, 44, 41);
    doc.setFont('helvetica', 'normal');
    cursorY += 8;
  };

  // Top Brand Banner
  doc.setFillColor(23, 63, 53);
  doc.rect(14, 10, 182, 16, 'F');
  doc.setFillColor(197, 166, 106);
  doc.rect(14, 24.5, 182, 1.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(247, 245, 237);
  addLineRaw('PahadPulse AI 2.0 - Intelligence Brief', 18, 19);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  addLineRaw(
    `Uttarakhand Agricultural & Market Intelligence | District: ${input.district} | Focus: ${focusProduct}`,
    18,
    23.5
  );
  doc.setTextColor(37, 44, 41);
  cursorY = 33;

  // Report & Backend Provenance Metadata
  doc.setFontSize(8.8);
  const metaRows = [
    `Report Type: ${input.reportType.toUpperCase()} | District: ${input.district} | Commodity: ${focusProduct}`,
    `Report Generated Timestamp: ${generatedAt}`,
    `Model Last Updated Timestamp: ${metrics.lastUpdated || 'Not available (no trained artifact loaded)'}`,
    `FastAPI ML Service Connected: ${metrics.mlServiceConnected ? 'Yes' : 'No'} | Engine Mode: ${metrics.engineMode}`,
    `Models Trained: ${trainedCount}/${totalModels} | Validation Status: ${metrics.validationStatus}`,
    `Dataset Source: ${metrics.datasetSource}`,
    audit
      ? `Dataset Audit: Total ${audit.total_records ?? 0} rows | Genuine Records: ${genuineTotal} | Synthetic Excluded: ${syntheticExcluded} | Genuine Dates: ${(audit.date_range_genuine || []).join(' to ') || 'N/A'}`
      : 'Dataset Audit: No experimental audit metadata attached (FastAPI offline or baseline active)',
  ];
  metaRows.forEach((line) => {
    const count = addLineRaw(line, 14, cursorY, 182);
    cursorY += count * 4.4;
  });
  doc.setDrawColor(210, 208, 196);
  doc.line(14, cursorY + 1, 196, cursorY + 1);
  cursorY += 7;

  // Section 1: Executive Summary & Weather
  drawSectionHeading('EXECUTIVE SUMMARY & REGIONAL CONTEXT');
  doc.setFontSize(8.8);
  const weatherSummary = input.weather
    ? `Live Weather (${input.district}): ${input.weather.temperatureC ?? 'N/A'}C (${input.weather.condition ?? 'N/A'}), Precipitation: ${input.weather.precipitationMm ?? 'N/A'} mm, Humidity: ${input.weather.humidityPct ?? 'N/A'}%.`
    : `Live Weather (${input.district}): Unavailable at report generation.`;
  const executiveLine =
    trainedCount > 0
      ? `Verified ML status: ${trainedCount} of ${totalModels} ML models are trained on genuine records. Any untrained or blocked modules explicitly fall back to clearly labeled statistical baselines.`
      : `Verified ML status: 0 of ${totalModels} ML models are trained (${metrics.mlServiceConnected ? 'FastAPI service is online, and all 5 models are blocked due to insufficient genuine multi-date data' : 'FastAPI service is offline'}). All forecast figures below labeled Baseline are non-ML statistical reference estimates.`;

  [weatherSummary, executiveLine].forEach((p) => {
    const count = addLineRaw(p, 14, cursorY, 182);
    cursorY += count * 4.4 + 1;
  });
  cursorY += 3;

  // Section 2: Dedicated Backend Model Provenance & Evaluation Status (matches Dashboard)
  drawSectionHeading('BACKEND MODEL PROVENANCE & EVALUATION STATUS');
  doc.setFontSize(8.3);
  const provenanceHeaderLines = [
    `FastAPI Connection Status: ${metrics.mlServiceConnected ? 'Connected' : 'Disconnected'} | Predictions Source: ${trainedCount > 0 ? 'Trained ML Outputs (partial/full)' : 'Statistical Baseline Reference Only (Non-ML)'}`,
    `Dataset Source: ${metrics.datasetSource}`,
    `Dataset Audit: Genuine Records = ${genuineTotal} | Synthetic Records Excluded = ${syntheticExcluded} | Model Last Updated = ${metrics.lastUpdated || 'Not available'}`,
    `Validation Status: ${metrics.validationStatus}`,
  ];
  provenanceHeaderLines.forEach((line) => {
    const c = addLineRaw(line, 14, cursorY, 182);
    cursorY += c * 4.1;
  });
  cursorY += 2.5;

  const colWidths = [31, 35, 43, 39, 34]; // Total = 182mm
  const headers = ['ML Model', 'Algorithm', 'Training Status', 'Dataset', 'Evaluation Metrics'];

  const drawTableHeader = () => {
    ensureSpace(14);
    doc.setFillColor(23, 63, 53);
    doc.rect(14, cursorY, 182, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(247, 245, 237);
    let x = 14;
    headers.forEach((h, idx) => {
      addLineRaw(h, x + 1.5, cursorY + 4.7);
      x += colWidths[idx];
    });
    doc.setTextColor(37, 44, 41);
    doc.setFont('helvetica', 'normal');
    cursorY += 7;
  };

  drawTableHeader();

  (metrics.models || []).slice(0, 5).forEach((m, rowIdx) => {
    const rowGenuine = typeof m.usableGenuineRecords === 'number' ? m.usableGenuineRecords : genuineTotal;
    const rowSynthetic = typeof m.syntheticRecordsExcluded === 'number' ? m.syntheticRecordsExcluded : syntheticExcluded;
    const datasetSummary = `${rowGenuine} genuine | ${rowSynthetic} syn excl | Art: ${m.artifactExists ? 'Yes' : 'No'}`;
    const cells = [
      toPdfAscii(m.name),
      toPdfAscii(m.algorithms.join(', ')),
      formatTrainingStatusLabel(m, metrics.mlServiceConnected),
      toPdfAscii(datasetSummary),
      toPdfAscii(formatMetricsCell(m)),
    ];

    doc.setFontSize(7.0);
    const wrappedCells = cells.map((c, idx) => doc.splitTextToSize(c, colWidths[idx] - 3) as string[]);
    const maxLines = Math.max(...wrappedCells.map((wc) => wc.length), 1);
    const rowHeight = maxLines * 3.8 + 3.4;

    if (cursorY + rowHeight > 282) {
      doc.addPage();
      cursorY = 16;
      drawTableHeader();
      doc.setFontSize(7.4);
    }

    if (rowIdx % 2 === 1) {
      doc.setFillColor(247, 245, 237);
      doc.rect(14, cursorY, 182, rowHeight, 'F');
    }

    let x = 14;
    doc.setDrawColor(210, 208, 196);
    wrappedCells.forEach((wc, idx) => {
      doc.rect(x, cursorY, colWidths[idx], rowHeight);
      doc.text(wc, x + 1.5, cursorY + 4);
      extractedTextLines.push(wc.join(' '));
      x += colWidths[idx];
    });

    cursorY += rowHeight;
  });

  cursorY += 6;

  // Detailed per-model audit blocks covering every required metadata item
  ensureSpace(16);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(23, 63, 53);
  addLineRaw('Detailed Per-Model Training Audit, Artifacts & Forecast Availability', 14, cursorY);
  doc.setTextColor(37, 44, 41);
  doc.setFont('helvetica', 'normal');
  cursorY += 5.5;

  (metrics.models || []).slice(0, 5).forEach((m, idx) => {
    const statusLabel = formatTrainingStatusLabel(m, metrics.mlServiceConnected);
    const rowGenuine = typeof m.usableGenuineRecords === 'number' ? m.usableGenuineRecords : 0;
    const rowSynthetic = typeof m.syntheticRecordsExcluded === 'number' ? m.syntheticRecordsExcluded : syntheticExcluded;
    const artifactText = m.artifactExists
      ? `Yes (${(m.artifactFiles || []).join(', ') || 'loaded'})`
      : 'No (0 trained .joblib artifacts)';
    const forecastText = m.forecastAvailable
      ? 'Trained ML Predictions Available'
      : 'Unavailable (Statistical Baseline Reference Only)';
    const trainTs = m.trained ? m.lastUpdated || metrics.lastUpdated || 'Available' : `Not trained (Registry audit: ${metrics.lastUpdated || 'N/A'})`;
    const reasonText = !m.trained
      ? m.blockedReason || 'Insufficient genuine multi-date training data or FastAPI service disconnected.'
      : 'Trained and validated on chronological genuine holdout split.';

    ensureSpace(24);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.3);
    addLineRaw(`${idx + 1}. ${m.name} [${m.algorithms.join(', ')}] - Status: ${statusLabel}`, 14, cursorY, 182);
    cursorY += 4.3;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    const details = [
      `   Genuine Training Rows: ${rowGenuine} | Synthetic Excluded: ${rowSynthetic} | Audit/Train Time: ${trainTs}`,
      `   Artifacts: ${artifactText} | Forecast Availability: ${forecastText} | Metrics: ${formatMetricsCell(m)}`,
      `   Audit Note: ${reasonText}`,
    ];
    details.forEach((d) => {
      const c = addLineRaw(d, 14, cursorY, 182);
      cursorY += c * 3.8;
    });
    cursorY += 2.2;
  });

  cursorY += 3;

  // Section 3: Profit Planner & Forecast Availability Status (strictly non-fabricated)
  drawSectionHeading('PROFIT PLANNER & FORECAST AVAILABILITY');
  doc.setFontSize(8.3);
  const priceModelEntry = (metrics.models || []).find((m) => m.id === 'price_prediction');
  const priceTrained = Boolean(
    metrics.mlServiceConnected &&
      priceModelEntry?.trained &&
      priceModelEntry?.artifactExists !== false &&
      input.price?.mode === 'FASTAPI_ML_SERVICE'
  );
  const safeFocusProduct = String(focusProduct || '').trim().toLowerCase();
  const productObs = (input.observedMandiRecords || []).filter(
    (o) => String(o.product || '').trim().toLowerCase() === safeFocusProduct
  );
  const latestObs = productObs[0] || (input.observedMandiRecords || [])[0] || null;

  const planner = input.profitPlanner || {
    horizonDays: 30,
    mlServiceConnected: Boolean(metrics.mlServiceConnected),
    currentObservationAvailable: Boolean(latestObs),
    currentObservationSummary: latestObs
      ? `Available (${latestObs.product} at ${latestObs.mandi}, ${latestObs.observationDate || 'N/A'}, INR ${latestObs.pricePerKg}/kg)`
      : `Unavailable (0 recorded Firestore observations for ${focusProduct} in ${input.district})`,
    forecastAvailable: priceTrained,
    priceModelStatus: priceTrained
      ? 'Trained & Validated'
      : `Not Trained / Not Validated (${priceModelEntry?.status || 'BLOCKED_INSUFFICIENT_DATA'})`,
    projectionsAvailable: priceTrained,
  };

  const plannerLines = [
    `ML Service Connectivity: ${planner.mlServiceConnected ? 'Connected' : 'Disconnected'} | Price Model Status: ${planner.priceModelStatus}`,
    `Current Market Observation Availability: ${planner.currentObservationSummary}`,
    `AI Forecast Availability (${planner.horizonDays}-Day Horizon): ${planner.forecastAvailable ? 'Available' : 'Unavailable'}`,
    `Revenue & Profit Projections: ${planner.projectionsAvailable ? 'Available (computed from validated ML forecast)' : 'Unavailable (revenue, profit & margin are not fabricated without a validated ML forecast)'}`,
  ];
  plannerLines.forEach((line) => {
    ensureSpace(8);
    const c = addLineRaw(line, 14, cursorY, 182);
    cursorY += c * 4.2 + 0.5;
  });
  cursorY += 3;

  // Section 4: Explicit Separation of Trained Predictions vs Baselines vs Observed vs AI Recommendations
  drawSectionHeading('PREDICTIONS, STATISTICAL BASELINES, OBSERVED DATA & AI RECOMMENDATIONS');

  // 3A. Trained ML Predictions
  ensureSpace(14);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  addLineRaw('A. Trained ML Model Predictions (Verified Artifacts Only)', 14, cursorY);
  cursorY += 4.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);

  const trainedModels = (metrics.models || []).filter((m) => m.trained && m.artifactExists !== false);
  if (trainedModels.length === 0) {
    const c = addLineRaw(
      'No trained ML model predictions are available because 0/5 models have valid trained artifacts (all 5 models are currently BLOCKED_INSUFFICIENT_DATA or untrained).',
      14,
      cursorY,
      182
    );
    cursorY += c * 4.2 + 2;
  } else {
    const trainedLines: string[] = [];
    if (input.demand?.mode === 'FASTAPI_ML_SERVICE' && input.demand.forecast?.length) {
      const lastD = input.demand.forecast[input.demand.forecast.length - 1];
      trainedLines.push(`[TRAINED ML - Demand Forecasting] 30d projected demand index (${focusProduct}, ${input.district}): ${lastD.ensemble_demand ?? 'N/A'} pts on ${lastD.date ?? 'horizon end'}.`);
    }
    if (input.price?.mode === 'FASTAPI_ML_SERVICE' && input.price.forecast?.length) {
      trainedLines.push(`[TRAINED ML - Market Price Prediction] Best window: ${input.price.best_selling_window?.date ?? 'N/A'} at INR ${input.price.best_selling_window?.predicted_price ?? 'N/A'}/kg.`);
    }
    if (input.cropYield?.mode === 'FASTAPI_ML_SERVICE') {
      trainedLines.push(`[TRAINED ML - Crop Yield Prediction] Est. Yield: ${input.cropYield.estimated_yield_qtl_ha ?? 'N/A'} qtl/ha (Risk: ${input.cropYield.production_risk ?? 'N/A'}).`);
    }
    if (input.anomalies?.mode === 'FASTAPI_ML_SERVICE') {
      trainedLines.push(`[TRAINED ML - Anomaly Detection] Isolation Forest flagged ${input.anomalies.anomaly_count ?? 0} anomalies.`);
    }
    if (input.seasonal?.mode === 'FASTAPI_ML_SERVICE' && input.seasonal.series?.length) {
      const peak = input.seasonal.series.reduce((best, cur) => ((cur.seasonalDemand ?? 0) > (best.seasonalDemand ?? 0) ? cur : best), input.seasonal.series[0]);
      trainedLines.push(`[TRAINED ML - Seasonal Analysis] Peak seasonal month: ${peak.month ?? 'N/A'} (${peak.seasonalDemand ?? 'N/A'} pts).`);
    }
    if (trainedLines.length === 0) {
      trainedLines.push('Trained artifacts reported by registry, but inference endpoints returned baseline fallback for this query.');
    }
    trainedLines.forEach((line) => {
      ensureSpace(8);
      const c = addLineRaw(line, 14, cursorY, 182);
      cursorY += c * 4.2 + 1;
    });
    cursorY += 1.5;
  }

  // 3B. Statistical Baseline Estimates
  ensureSpace(22);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  addLineRaw('B. Statistical Baseline Estimates (Reference Fallback Only - NOT Trained ML)', 14, cursorY);
  cursorY += 4.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);

  const baselineLines: string[] = [];
  if (input.demand && input.demand.mode !== 'FASTAPI_ML_SERVICE') {
    const firstD = input.demand.forecast?.[0]?.ensemble_demand;
    const lastD = input.demand.forecast?.[input.demand.forecast.length - 1]?.ensemble_demand;
    baselineLines.push(
      `[STATISTICAL BASELINE - Demand] 30d baseline curve for ${focusProduct} in ${input.district}: ${firstD ?? 'N/A'} -> ${lastD ?? 'N/A'} index pts (Status: ${input.demand.ml_status || input.demand.mode || 'SAMPLE_STATISTICAL_BASELINE'}).`
    );
  }
  if (input.price && input.price.mode !== 'FASTAPI_ML_SERVICE') {
    baselineLines.push(
      `[STATISTICAL BASELINE - Price] Ref price INR ${input.price.current_reference_price ?? 'N/A'}/kg | Projected move: ${input.price.movement_direction ?? 'N/A'} (${input.price.expected_movement_pct ?? 0}%) | Peak window: ${input.price.best_selling_window?.date ?? 'N/A'} at INR ${input.price.best_selling_window?.predicted_price ?? 'N/A'}/kg (Status: ${input.price.ml_status || input.price.mode || 'SAMPLE_STATISTICAL_BASELINE'}).`
    );
  }
  if (input.cropYield && input.cropYield.mode !== 'FASTAPI_ML_SERVICE') {
    baselineLines.push(
      `[STATISTICAL BASELINE - Yield] Heuristic yield estimate for ${input.cropYield.crop || focusProduct} in ${input.district}: ${input.cropYield.estimated_yield_qtl_ha ?? 'N/A'} qtl/ha | Risk: ${input.cropYield.production_risk ?? 'N/A'} (Status: ${input.cropYield.ml_status || input.cropYield.mode || 'SAMPLE_STATISTICAL_BASELINE'}).`
    );
  }
  if (input.anomalies && input.anomalies.mode !== 'FASTAPI_ML_SERVICE') {
    baselineLines.push(
      `[STATISTICAL BASELINE - Anomalies] Z-score baseline flagged ${input.anomalies.anomaly_count ?? 0} points across ${(input.anomalies.results || []).length} synthetic rolling intervals (Status: ${input.anomalies.ml_status || input.anomalies.mode || 'SAMPLE_STATISTICAL_BASELINE'}).`
    );
  }
  if (input.seasonal && input.seasonal.mode !== 'FASTAPI_ML_SERVICE' && input.seasonal.series?.length) {
    const peakS = input.seasonal.series.reduce((b, c) => ((c.seasonalDemand ?? 0) > (b.seasonalDemand ?? 0) ? c : b), input.seasonal.series[0]);
    baselineLines.push(
      `[STATISTICAL BASELINE - Seasonal] Heuristic peak month: ${peakS.month ?? 'N/A'} (Demand ${peakS.seasonalDemand ?? 'N/A'} pts, Est Price INR ${peakS.seasonalPrice ?? 'N/A'}/kg) (Status: ${input.seasonal.ml_status || input.seasonal.mode || 'SAMPLE_STATISTICAL_BASELINE'}).`
    );
  }
  if (baselineLines.length === 0) {
    baselineLines.push('All 5 endpoints served live trained FastAPI predictions; no statistical fallback estimates required.');
  }
  baselineLines.forEach((line) => {
    ensureSpace(8);
    const c = addLineRaw(line, 14, cursorY, 182);
    cursorY += c * 4.1 + 1;
  });
  cursorY += 2;

  // 3C. Historical Observed Values
  ensureSpace(18);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  addLineRaw('C. Historical Observed Market Values (Genuine Records Only)', 14, cursorY);
  cursorY += 4.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);

  const safeInputDistrict = String(input.district || '').trim().toLowerCase();
  const districtInGenuine = (audit?.districts_genuine || []).some(
    (d) => String(d || '').trim().toLowerCase() === safeInputDistrict
  );
  const experimentalObsText = audit
    ? `Uploaded Experimental Dataset (${audit.dataset_file || 'CSV'}): ${genuineTotal} genuine single-day records (${(audit.date_range_genuine || []).join(', ') || 'N/A'}) across [${(audit.districts_genuine || []).join(', ')}]; ${districtInGenuine ? `${input.district} is present in single-day snapshot.` : `0 genuine historical rows exist for ${input.district} in this file.`} ${syntheticExcluded} synthetic augmented rows were strictly excluded.`
    : 'No verified historical dataset audit available.';

  const cObs = addLineRaw(experimentalObsText, 14, cursorY, 182);
  cursorY += cObs * 4.1 + 1;

  const userObs = input.observedMandiRecords || [];
  if (userObs.length > 0) {
    userObs.slice(0, 4).forEach((obs) => {
      ensureSpace(6);
      const c = addLineRaw(
        `[USER OBSERVED MANDI] ${obs.product} | ${obs.district} (${obs.mandi}) | Date: ${obs.observationDate || 'N/A'} | INR ${obs.pricePerKg}/kg`,
        14,
        cursorY,
        182
      );
      cursorY += c * 4.0;
    });
  } else {
    const c = addLineRaw(
      `User-Recorded Firestore Mandi Observations for ${input.district}: 0 recorded field observations found.`,
      14,
      cursorY,
      182
    );
    cursorY += c * 4.0;
  }
  cursorY += 2.5;

  // 3D. AI-Generated / Advisory Recommendations
  ensureSpace(16);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  addLineRaw('D. AI-Generated & Derived Advisory Recommendations (Not ML Model Accuracy)', 14, cursorY);
  cursorY += 4.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);

  const recs = input.recommendations || [];
  if (recs.length === 0) {
    const c = addLineRaw(
      'No AI advisory recommendations were attached for this brief.',
      14,
      cursorY,
      182
    );
    cursorY += c * 4.0;
  } else {
    recs.slice(0, 4).forEach((r, idx) => {
      ensureSpace(10);
      const tag = r.engineMode === 'CURATED_TOURISM_SIGNAL' ? 'CURATED TOURISM SIGNAL' : 'DERIVED ADVISORY';
      const c = addLineRaw(
        `${idx + 1}. [${tag}] ${r.title || 'Advisory'}: ${r.explanation || ''} (${r.supportingData || ''})`,
        14,
        cursorY,
        182
      );
      cursorY += c * 4.0 + 1;
    });
  }

  return { doc, extractedTextLines };
}
