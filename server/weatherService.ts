import { UTTARAKHAND_DISTRICTS } from '../src/data/uttarakhandData.ts';

export interface DistrictWeather {
  district: string;
  temperatureC: number;
  windSpeedKmh: number;
  precipitationMm: number;
  humidityPct: number;
  condition: string;
  source: 'open-meteo' | 'fallback';
  fetchedAt: string;
  dailyForecast: {
    date: string;
    tempMaxC: number;
    tempMinC: number;
    precipMm: number;
  }[];
}

const weatherCache = new Map<string, { data: DistrictWeather; expiresAt: number }>();
const CACHE_TTL_MS = 15 * 60 * 1000;

function weatherCodeToLabel(code: number): string {
  if (code === 0) return 'Clear Mountain Sky';
  if (code <= 3) return 'Partly Cloudy';
  if (code <= 48) return 'Valley Mist / Fog';
  if (code <= 67) return 'Light to Moderate Rain';
  if (code <= 77) return 'High-Altitude Snow';
  if (code <= 82) return 'Mountain Showers';
  return 'Thunderstorm Alert';
}

export async function getDistrictWeather(districtName: string | undefined | null): Promise<DistrictWeather> {
  const safeDistrictName = String(districtName || 'Nainital').trim().toLowerCase();
  const district = UTTARAKHAND_DISTRICTS.find(
    (d) => d.name.toLowerCase() === safeDistrictName
  ) || UTTARAKHAND_DISTRICTS[1];

  const cached = weatherCache.get(district.name);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const url = `https://api.open-meteo.com/v1/forecast?latitude=${district.lat}&longitude=${district.lng}&current=temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=Asia%2FKolkata&forecast_days=7`;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);

    if (!res.ok) {
      throw new Error(`Open-Meteo HTTP ${res.status}`);
    }

    const json = await res.json() as {
      current?: {
        temperature_2m?: number;
        relative_humidity_2m?: number;
        precipitation?: number;
        weather_code?: number;
        wind_speed_10m?: number;
      };
      daily?: {
        time?: string[];
        temperature_2m_max?: number[];
        temperature_2m_min?: number[];
        precipitation_sum?: number[];
      };
    };

    const current = json.current || {};
    const daily = json.daily || {};
    const times = daily.time || [];

    const data: DistrictWeather = {
      district: district.name,
      temperatureC: Number((current.temperature_2m ?? 18.5).toFixed(1)),
      windSpeedKmh: Number((current.wind_speed_10m ?? 8.2).toFixed(1)),
      precipitationMm: Number((current.precipitation ?? 0).toFixed(1)),
      humidityPct: Math.round(current.relative_humidity_2m ?? 62),
      condition: weatherCodeToLabel(current.weather_code ?? 1),
      source: 'open-meteo',
      fetchedAt: new Date().toISOString(),
      dailyForecast: times.slice(0, 7).map((date, idx) => ({
        date,
        tempMaxC: Number((daily.temperature_2m_max?.[idx] ?? 22).toFixed(1)),
        tempMinC: Number((daily.temperature_2m_min?.[idx] ?? 10).toFixed(1)),
        precipMm: Number((daily.precipitation_sum?.[idx] ?? 0).toFixed(1)),
      })),
    };

    weatherCache.set(district.name, { data, expiresAt: Date.now() + CACHE_TTL_MS });
    return data;
  } catch {
    // Graceful fallback if Open-Meteo is unreachable in sandbox
    const today = new Date();
    const baseTemp = Math.max(8, 24 - district.elevationM / 220);
    const fallback: DistrictWeather = {
      district: district.name,
      temperatureC: Number(baseTemp.toFixed(1)),
      windSpeedKmh: 9.4,
      precipitationMm: 2.0,
      humidityPct: 64,
      condition: 'Offline Weather Estimate (Open-Meteo Unavailable)',
      source: 'fallback',
      fetchedAt: new Date().toISOString(),
      dailyForecast: Array.from({ length: 7 }, (_, i) => {
        const dt = new Date(today.getTime() + i * 86400000);
        return {
          date: dt.toISOString().slice(0, 10),
          tempMaxC: Number((baseTemp + 4 + (i % 2)).toFixed(1)),
          tempMinC: Number((baseTemp - 5).toFixed(1)),
          precipMm: i === 3 ? 6.5 : 1.0,
        };
      }),
    };
    return fallback;
  }
}
