import { isSupabaseConfigured, supabase } from './supabaseClient';
import type { WeatherState } from '../types/mimo';

function describeWeatherCode(code: number): string {
  if (code === 0) return 'Clear sky';
  if (code <= 3) return 'Partly cloudy';
  if (code <= 48) return 'Foggy';
  if (code <= 57) return 'Light drizzle';
  if (code <= 67) return 'Light rain';
  if (code <= 77) return 'Snow showers';
  if (code <= 82) return 'Rain showers';
  if (code <= 99) return 'Thunderstorm';
  return 'Mild conditions';
}

async function resolveLocationLabel(coords: { lat: number; lon: number }): Promise<string | undefined> {
  try {
    const response = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${coords.lat}&longitude=${coords.lon}&localityLanguage=en`
    );
    if (!response.ok) return undefined;
    const location = (await response.json()) as { city?: unknown; locality?: unknown };
    const city = typeof location.city === 'string' ? location.city.trim() : '';
    const locality = typeof location.locality === 'string' ? location.locality.trim() : '';
    return city || locality || undefined;
  } catch {
    return undefined;
  }
}

export function requestCurrentPosition(): Promise<{ lat: number; lon: number }> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('Geolocation unavailable on this device'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
      (err) => reject(err),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  });
}

export async function fetchWeatherByCity(city: string): Promise<WeatherState> {
  const trimmed = city.trim();
  if (!trimmed) {
    return { status: 'error', errorMessage: 'Please enter a valid city name.' };
  }
  try {
    const geoRes = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(trimmed)}&count=1&language=en&format=json`
    );
    if (!geoRes.ok) {
      return { status: 'error', errorMessage: `City lookup failed (${geoRes.status}).` };
    }
    const geoJson = (await geoRes.json()) as {
      results?: Array<{ latitude: number; longitude: number; name: string; country?: string }>;
    };
    const hit = geoJson.results?.[0];
    if (!hit) {
      return {
        status: 'unavailable',
        errorMessage: `I couldn't find weather data for "${trimmed}". Please try another city name.`,
      };
    }

    const res = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${hit.latitude}&longitude=${hit.longitude}&current=temperature_2m,weather_code&hourly=precipitation_probability&forecast_days=1&timezone=auto`
    );
    if (!res.ok) {
      return { status: 'error', errorMessage: `Weather service returned ${res.status}.` };
    }
    const payload = (await res.json()) as Record<string, unknown>;
    const current = payload.current as { temperature_2m?: number; weather_code?: number } | undefined;
    if (!current || typeof current.temperature_2m !== 'number') {
      return { status: 'unavailable', errorMessage: 'Weather data is temporarily unavailable.' };
    }

    const code = typeof current.weather_code === 'number' ? current.weather_code : 1;
    const summary = describeWeatherCode(code);
    const label = hit.country ? `${hit.name}, ${hit.country}` : hit.name;

    const hourly = payload.hourly as { time?: string[]; precipitation_probability?: number[] } | undefined;
    let rainAt: string | undefined;
    if (hourly?.time && hourly?.precipitation_probability) {
      const idx = hourly.precipitation_probability.findIndex((p) => p >= 50);
      if (idx >= 0 && hourly.time[idx]) {
        const dt = new Date(hourly.time[idx]);
        rainAt = dt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      }
    }

    return {
      status: 'ready',
      temperatureC: Math.round(current.temperature_2m),
      conditionCode: code,
      summary: rainAt ? `Rain likely at ${rainAt}` : summary,
      rainAt,
      locationLabel: label,
    };
  } catch (err) {
    return {
      status: 'unavailable',
      errorMessage: err instanceof Error ? err.message : 'Unable to fetch weather offline.',
    };
  }
}

export async function fetchLiveWeather(locationEnabled: boolean): Promise<WeatherState> {
  if (!locationEnabled) {
    return {
      status: 'permission_denied',
      errorMessage: 'Enable location permission to see local weather.',
    };
  }

  try {
    const coords = await requestCurrentPosition();
    let payload: Record<string, unknown> | null = null;

    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.functions.invoke('weather-proxy', {
        body: { lat: coords.lat, lon: coords.lon },
      });
      if (!error && data) {
        payload = data as Record<string, unknown>;
      }
    }

    if (!payload) {
      const res = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lon}&current=temperature_2m,weather_code&hourly=precipitation_probability&forecast_days=1&timezone=auto`
      );
      if (!res.ok) {
        return {
          status: 'error',
          errorMessage: `Weather service returned ${res.status}`,
        };
      }
      payload = (await res.json()) as Record<string, unknown>;
    }

    const current = payload.current as { temperature_2m?: number; weather_code?: number } | undefined;
    if (!current || typeof current.temperature_2m !== 'number') {
      return {
        status: 'unavailable',
        errorMessage: 'Weather data is temporarily unavailable.',
      };
    }

    const code = typeof current.weather_code === 'number' ? current.weather_code : 1;
    const summary = describeWeatherCode(code);
    const locationLabel = (await resolveLocationLabel(coords)) ?? 'Location unavailable';

    const hourly = payload.hourly as { time?: string[]; precipitation_probability?: number[] } | undefined;
    let rainAt: string | undefined;
    if (hourly?.time && hourly?.precipitation_probability) {
      const idx = hourly.precipitation_probability.findIndex((p) => p >= 50);
      if (idx >= 0 && hourly.time[idx]) {
        const dt = new Date(hourly.time[idx]);
        rainAt = dt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      }
    }

    return {
      status: 'ready',
      temperatureC: Math.round(current.temperature_2m),
      conditionCode: code,
      summary: rainAt ? `Rain likely at ${rainAt}` : summary,
      rainAt,
      locationLabel,
    };
  } catch (err) {
    const code = (err as { code?: number })?.code;
    if (code === 1) {
      return {
        status: 'permission_denied',
        errorMessage: 'Location permission denied. Allow location in Settings.',
      };
    }
    return {
      status: 'unavailable',
      errorMessage: err instanceof Error ? err.message : 'Unable to fetch weather offline.',
    };
  }
}
