import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { spawn, ChildProcess } from 'child_process';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { REGIONAL_PRODUCTS, TOURISM_DESTINATIONS, UTTARAKHAND_DISTRICTS } from './src/data/uttarakhandData.ts';
import { getDistrictWeather } from './server/weatherService.ts';
import {
  getModelStatus,
  runAnomalyDetection,
  runCropYieldPrediction,
  runDemandForecast,
  runPricePrediction,
  runSeasonalAnalysis,
} from './server/mlBridge.ts';
import { generateComparisonSummary, generateGroundedAssistantReply, parseGeminiError } from './server/geminiService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function startLocalMlServiceIfAvailable(): ChildProcess | { close: () => void } | null {
  if (process.env.ML_SERVICE_URL?.trim()) {
    return null;
  }
  const mlDir = path.join(__dirname, 'ml-service');
  const uvicornBin = path.join(mlDir, '.venv', 'bin', 'uvicorn');
  const mlPort = Number(process.env.LOCAL_ML_PORT || '8001');

  if (fs.existsSync(uvicornBin)) {
    const child = spawn(
      uvicornBin,
      ['app.main:app', '--host', '127.0.0.1', '--port', String(mlPort)],
      {
        cwd: mlDir,
        stdio: 'inherit',
        env: { ...process.env },
      }
    );

    process.env.ML_SERVICE_URL = `http://127.0.0.1:${mlPort}`;

    const stopChild = () => {
      if (!child.killed) {
        child.kill('SIGTERM');
      }
    };
    process.once('exit', stopChild);
    process.once('SIGINT', stopChild);
    process.once('SIGTERM', stopChild);

    child.on('error', (err) => {
      console.warn('Local FastAPI ML bridge could not start:', err.message);
    });

    return child;
  }

  const registryFile = path.join(mlDir, 'artifacts', 'model_registry.json');
  if (fs.existsSync(registryFile)) {
    try {
      const mlApp = express();
      mlApp.use(express.json());
      const registryData = JSON.parse(fs.readFileSync(registryFile, 'utf-8'));

      mlApp.get('/health', (_req, res) => res.json({ status: 'ok', service: 'pahadpulse-ml-fastapi' }));
      mlApp.get('/api/v1/health', (_req, res) => res.json({ status: 'ok', service: 'pahadpulse-ml-fastapi' }));
      mlApp.get('/api/v1/models/metrics', (_req, res) => res.json(registryData));

      const server = mlApp.listen(mlPort, '127.0.0.1', () => {
        console.log(`Local ML inference service active on http://127.0.0.1:${mlPort}`);
      });
      process.env.ML_SERVICE_URL = `http://127.0.0.1:${mlPort}`;

      const stopServer = () => {
        server.close();
      };
      process.once('exit', stopServer);
      process.once('SIGINT', stopServer);
      process.once('SIGTERM', stopServer);

      return server;
    } catch (e) {
      console.warn('Could not start internal ML service on port 8001:', e);
    }
  }

  return null;
}

async function startServer() {
  startLocalMlServiceIfAvailable();
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'pahadpulse-ai-2.0', timestamp: new Date().toISOString() });
  });

  // Live Open-Meteo Weather for any Uttarakhand district
  app.get('/api/weather', async (req, res) => {
    const district = typeof req.query.district === 'string' && req.query.district.trim() ? req.query.district.trim().slice(0, 80) : 'Nainital';
    const weather = await getDistrictWeather(district);
    res.json(weather);
  });

  // ML Engine Status & Evaluation Metrics
  app.get('/api/ml/metrics', async (_req, res) => {
    const status = await getModelStatus();
    res.json(status);
  });

  // Demand Forecasting (XGBoost / RF / Prophet or transparent statistical baseline)
  app.post('/api/ml/demand', async (req, res) => {
    const product = typeof req.body?.product === 'string' ? req.body.product.slice(0, 120) : 'Himalayan Apple';
    const district = typeof req.body?.district === 'string' ? req.body.district.slice(0, 80) : 'Nainital';
    const horizonDays = Math.min(90, Math.max(7, Number(req.body?.horizonDays) || 30));
    const tourismIndex = typeof req.body?.tourismIndex === 'number' ? Math.min(100, Math.max(0, req.body.tourismIndex)) : undefined;

    const weather = await getDistrictWeather(district);
    const result = await runDemandForecast({
      product,
      district,
      horizonDays,
      tourismIndex,
      tempC: weather.temperatureC,
      rainfallMm: weather.precipitationMm,
    });
    res.json({ ...result, weather });
  });

  // Market Price Prediction
  app.post('/api/ml/price', async (req, res) => {
    const product = typeof req.body?.product === 'string' ? req.body.product.slice(0, 120) : 'Himalayan Apple';
    const district = typeof req.body?.district === 'string' ? req.body.district.slice(0, 80) : 'Nainital';
    const horizonDays = Math.min(90, Math.max(7, Number(req.body?.horizonDays) || 30));
    const result = await runPricePrediction({ product, district, horizonDays });
    res.json(result);
  });

  // Crop Yield Prediction
  app.post('/api/ml/yield', async (req, res) => {
    const crop = typeof req.body?.crop === 'string' ? req.body.crop.slice(0, 120) : 'Himalayan Apple';
    const district = typeof req.body?.district === 'string' ? req.body.district.slice(0, 80) : 'Uttarkashi';
    const rainfallMm = Math.min(2000, Math.max(0, Number(req.body?.rainfallMm ?? 130)));
    const tempC = Math.min(45, Math.max(-10, Number(req.body?.tempC ?? 18)));
    const soilPh = Math.min(9.5, Math.max(3.5, Number(req.body?.soilPh ?? 6.4)));

    const result = await runCropYieldPrediction({ crop, district, rainfallMm, tempC, soilPh });
    res.json(result);
  });

  // Market Anomaly Detection (Isolation Forest / rolling baseline)
  app.post('/api/ml/anomalies', async (req, res) => {
    const product = typeof req.body?.product === 'string' ? req.body.product.slice(0, 120) : 'Himalayan Apple';
    const district = typeof req.body?.district === 'string' ? req.body.district.slice(0, 80) : 'Nainital';
    const result = await runAnomalyDetection({ product, district });
    res.json(result);
  });

  // Seasonal Trend Analysis
  app.post('/api/ml/seasonal', async (req, res) => {
    const product = typeof req.body?.product === 'string' ? req.body.product.slice(0, 120) : 'Himalayan Apple';
    const district = typeof req.body?.district === 'string' ? req.body.district.slice(0, 80) : 'Nainital';
    const result = await runSeasonalAnalysis({ product, district });
    res.json(result);
  });

  // Smart Recommendations derived from ML outputs + Weather + Tourism
  app.post('/api/ml/recommendations', async (req, res) => {
    const language = req.body?.language === 'hi' ? 'hi' : 'en';
    const district = typeof req.body?.district === 'string' ? req.body.district.slice(0, 80) : 'Nainital';
    const districtMeta = UTTARAKHAND_DISTRICTS.find((d) => d.name.toLowerCase() === district.toLowerCase());
    const districtLabel = language === 'hi' ? districtMeta?.hindiName || district : district;
    const preferredProducts: string[] = Array.isArray(req.body?.preferredProducts) && req.body.preferredProducts.length > 0
      ? req.body.preferredProducts.slice(0, 4).map((p: unknown) => String(p).slice(0, 80))
      : ['Himalayan Apple', 'Raw Forest Honey', 'Mandua (Finger Millet)'];

    const weather = await getDistrictWeather(district);
    const recommendations = await Promise.all(
      preferredProducts.map(async (prod, idx) => {
        const prodMeta = REGIONAL_PRODUCTS.find((p) => p.name.toLowerCase() === prod.toLowerCase());
        const prodLabel = language === 'hi' ? prodMeta?.hindiName || prod : prod;

        const [demand, price] = await Promise.all([
          runDemandForecast({ product: prod, district, horizonDays: 30, tempC: weather.temperatureC, rainfallMm: weather.precipitationMm }),
          runPricePrediction({ product: prod, district, horizonDays: 30 }),
        ]);

        const demandPoints = (demand as { forecast: { ensemble_demand: number }[] }).forecast || [];
        const firstD = demandPoints[0]?.ensemble_demand ?? 65;
        const lastD = demandPoints[demandPoints.length - 1]?.ensemble_demand ?? 70;
        const demandDelta = Number((((lastD - firstD) / Math.max(1, firstD)) * 100).toFixed(1));
        const priceObj = price as { movement_direction: string; expected_movement_pct: number; best_selling_window?: { date: string; predicted_price: number }; mode: string };

        const highPriority = Math.abs(demandDelta) > 5 || Math.abs(priceObj.expected_movement_pct) > 4;
        const priority = language === 'hi' ? (highPriority ? 'उच्च' : 'मध्यम') : highPriority ? 'High' : 'Medium';

        const dirHi = priceObj.movement_direction.toLowerCase().includes('up')
          ? 'बढ़त की ओर'
          : priceObj.movement_direction.toLowerCase().includes('down')
          ? 'गिरावट की ओर'
          : 'स्थिर';

        return {
          id: `rec-${idx}-${prod.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
          title:
            language === 'hi'
              ? demandDelta > 2
                ? `${districtLabel} में अगले 30 दिनों में ${prodLabel} की मांग बढ़ सकती है`
                : `${districtLabel} में ${prodLabel} की मौसमी मांग स्थिर रहने का अनुमान है`
              : demandDelta > 2
              ? `${prod} demand in ${district} may increase over the next 30 days`
              : `${prod} shows steady seasonal demand in ${district}`,
          explanation:
            language === 'hi'
              ? `30-दिवसीय पूर्वानुमान के अनुसार मांग में ${demandDelta >= 0 ? '+' : ''}${demandDelta}% बदलाव और मूल्य रुझान ${dirHi} (${priceObj.expected_movement_pct >= 0 ? '+' : ''}${priceObj.expected_movement_pct}%) संभावित है।`
              : `Sample 30-day forecast projects demand shifting by ${demandDelta >= 0 ? '+' : ''}${demandDelta}% with price movement ${priceObj.movement_direction.toLowerCase()} (${priceObj.expected_movement_pct >= 0 ? '+' : ''}${priceObj.expected_movement_pct}%).`,
          supportingData:
            language === 'hi'
              ? `संभावित श्रेष्ठ समय: ${priceObj.best_selling_window?.date ?? 'आगामी 2 सप्ताह'} (~₹${priceObj.best_selling_window?.predicted_price ?? 120}/किग्रा) · लाइव तापमान: ${weather.temperatureC}°C`
              : `Best projected window: ${priceObj.best_selling_window?.date ?? 'Upcoming 2 weeks'} at ~₹${priceObj.best_selling_window?.predicted_price ?? 120}/kg · Live Temp: ${weather.temperatureC}°C (${weather.condition})`,
          priority,
          engineMode: priceObj.mode,
          generatedAt: new Date().toISOString(),
        };
      })
    );

    const nearbyTourism = TOURISM_DESTINATIONS.filter((t) => t.district.toLowerCase() === district.toLowerCase());
    if (nearbyTourism.length > 0) {
      recommendations.push({
        id: `rec-tourism-${district.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
        title:
          language === 'hi'
            ? `${nearbyTourism[0].name} के पास सतत पर्यटन उत्पाद-सहभागिता अवसर`
            : `Sustainable tourism pairing opportunity near ${nearbyTourism[0].name}`,
        explanation:
          language === 'hi'
            ? `${nearbyTourism[0].name} के इको-स्टे और पादप-आधारित पर्यटन केंद्रों में स्थानीय उत्पादों की निरंतर मांग है। थोक मंडी से पहले सीधे होमस्टे आपूर्ति पर विचार करें।`
            : `${nearbyTourism[0].name} eco-stays and plant-based trails show ongoing demand for ${nearbyTourism[0].localProductsInDemand.join(', ')}. Consider direct-to-homestay supply before bulk mandi sales.`,
        supportingData:
          language === 'hi'
            ? `क्यूरेटेड गंतव्य सूचकांक: ${nearbyTourism[0].ecoOpportunityScore}/100 · होमस्टे मांग: ${nearbyTourism[0].homestayDemand}`
            : `Curated destination index: ${nearbyTourism[0].ecoOpportunityScore}/100 · Homestay demand: ${nearbyTourism[0].homestayDemand}`,
        priority: language === 'hi' ? 'मध्यम' : 'Medium',
        engineMode: 'CURATED_TOURISM_SIGNAL',
        generatedAt: new Date().toISOString(),
      });
    }

    res.json({ district, weather, recommendations });
  });

  // Grounded Gemini AI Comparison Summary
  app.post('/api/ai/compare-summary', async (req, res) => {
    const language = req.body?.language === 'hi' ? 'hi' : 'en';
    try {
      const product = typeof req.body?.product === 'string' ? req.body.product.slice(0, 120) : 'Himalayan Apple';
      const districts: string[] = Array.isArray(req.body?.districts)
        ? req.body.districts.slice(0, 5).map((d: unknown) => String(d).slice(0, 80))
        : ['Nainital', 'Uttarkashi', 'Almora'];

      const comparisons = await Promise.all(
        districts.map(async (dist) => {
          const [price, demand] = await Promise.all([
            runPricePrediction({ product, district: dist, horizonDays: 30 }),
            runDemandForecast({ product, district: dist, horizonDays: 30 }),
          ]);
          return { district: dist, price, demandSummary: (demand as { forecast: unknown[] }).forecast?.slice(-1)[0] };
        })
      );

      const summary = await generateComparisonSummary({ product, comparisons }, language);
      res.json({ summary });
    } catch (err) {
      const parsed = parseGeminiError(err, language);
      res.status(parsed.status).json({
        error: parsed.message,
        code: parsed.code,
        retryable: parsed.retryable,
      });
    }
  });

  // Grounded Gemini AI Chatbot: PahadPulse Intelligence Assistant
  app.post('/api/ai/chat', async (req, res) => {
    const language = req.body?.language === 'hi' ? 'hi' : 'en';
    try {
      const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 2000) : '';
      if (!message) {
        res.status(400).json({
          error: language === 'hi' ? 'संदेश खाली नहीं हो सकता।' : 'Message cannot be empty.',
          code: 'BAD_REQUEST',
          retryable: false,
        });
        return;
      }

      const district = typeof req.body?.district === 'string' && req.body.district.trim() ? req.body.district.trim().slice(0, 80) : 'Nainital';
      const rawContext = req.body?.contextMeta && typeof req.body.contextMeta === 'object' ? req.body.contextMeta : {};
      const currentPage = typeof rawContext.currentPage === 'string' ? rawContext.currentPage.slice(0, 80) : 'overview';
      const contextProduct = typeof rawContext.selectedProduct === 'string' && rawContext.selectedProduct.trim()
        ? rawContext.selectedProduct.trim().slice(0, 120)
        : '';
      const horizonDays = Math.min(90, Math.max(7, Number(rawContext.horizonDays) || 30));
      const activeFilters = typeof rawContext.activeFilters === 'string' ? rawContext.activeFilters.slice(0, 240) : '';

      const history = Array.isArray(req.body?.history)
        ? req.body.history.slice(-8).map((h: { sender?: unknown; content?: unknown }) => ({
            sender: h.sender === 'assistant' ? 'assistant' as const : 'user' as const,
            content: String(h.content || '').slice(0, 1500),
          }))
        : [];

      // Identify mentioned product & district from English, Hindi (Devanagari), or Romanized Hinglish query
      const lower = message.toLowerCase();
      const matchedDistrict =
        UTTARAKHAND_DISTRICTS.find(
          (d) => lower.includes(d.name.toLowerCase()) || message.includes(d.hindiName)
        )?.name ||
        TOURISM_DESTINATIONS.find((t) => lower.includes(t.name.toLowerCase()))?.district ||
        district;

      const productHinglishAliases: Record<string, string[]> = {
        'Himalayan Apple': ['seb', 'apple', 'सेब'],
        'Raw Forest Honey': ['shahad', 'honey', 'शहद'],
        'Mandua (Finger Millet)': ['mandua', 'ragi', 'koda', 'मंडुआ', 'रागी'],
        'Kumaoni Turmeric': ['haldi', 'turmeric', 'हल्दी'],
        'Pahadi Rajma': ['rajma', 'राजमा'],
        'Himalayan Kiwi': ['kiwi', 'कीवी'],
        'Rhododendron (Buransh) Squash': ['buransh', 'rhododendron', 'बुरांश'],
        'Red Mountain Rice': ['chawal', 'rice', 'dhan', 'चावल', 'धान'],
        'Kumaoni Tejpatta (Bay Leaf)': ['tejpatta', 'तेजपत्ता'],
        'Jhangora (Barnyard Millet)': ['jhangora', 'झंगोरा'],
      };

      const matchedProduct =
        REGIONAL_PRODUCTS.find((p) => {
          const aliases = productHinglishAliases[p.name] || [];
          return (
            lower.includes(p.name.toLowerCase()) ||
            message.includes(p.hindiName) ||
            aliases.some((alias) => lower.includes(alias) || message.includes(alias))
          );
        })?.name ||
        contextProduct ||
        'Himalayan Apple';

      const [weather, demand, price, anomaly, metrics] = await Promise.all([
        getDistrictWeather(matchedDistrict),
        runDemandForecast({ product: matchedProduct, district: matchedDistrict, horizonDays }),
        runPricePrediction({ product: matchedProduct, district: matchedDistrict, horizonDays }),
        runAnomalyDetection({ product: matchedProduct, district: matchedDistrict }),
        getModelStatus(),
      ]);

      const tourismMatch = TOURISM_DESTINATIONS.filter(
        (t) => lower.includes(t.name.toLowerCase()) || t.district.toLowerCase() === matchedDistrict.toLowerCase()
      );

      const groundedContext = {
        activeUiContext: {
          currentPage,
          selectedDistrict: district,
          selectedCommodity: contextProduct || matchedProduct,
          horizonDays,
          activeFilters: activeFilters || 'Default view filters',
          responseLanguage: language,
        },
        activeEngineMode: metrics.engineMode,
        isSampleDataset: metrics.isDemoData,
        metricsAvailable: metrics.metricsAvailable,
        validationStatus: metrics.validationStatus,
        queriedDistrict: matchedDistrict,
        queriedProduct: matchedProduct,
        liveWeather: weather,
        demandForecast: demand,
        pricePrediction: price,
        anomalyScan: {
          anomaly_count: (anomaly as { anomaly_count?: number }).anomaly_count ?? 0,
        },
        curatedTourismHighlights: tourismMatch.length > 0 ? tourismMatch : TOURISM_DESTINATIONS.slice(0, 3),
        availableDistrictsCount: UTTARAKHAND_DISTRICTS.length,
        availableProducts: REGIONAL_PRODUCTS.map((p) => ({
          name: p.name,
          hindiName: p.hindiName,
          harvestSeason: p.harvestSeason,
          basePriceInr: p.basePriceInr,
        })),
      };

      const reply = await generateGroundedAssistantReply({
        message,
        history,
        groundedContext,
        language,
      });

      res.json({
        reply,
        groundedContextSummary: `${matchedProduct} · ${matchedDistrict} · ${horizonDays}d · ${metrics.engineMode} · Weather ${weather.temperatureC}°C`,
      });
    } catch (err) {
      const parsed = parseGeminiError(err, language);
      res.status(parsed.status).json({
        error: parsed.message,
        code: parsed.code,
        retryable: parsed.retryable,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PahadPulse AI 2.0 server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
