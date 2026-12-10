import { NextResponse } from "next/server";

interface GeoResult {
  latitude: number;
  longitude: number;
  city: string;
  timezone: string;
}

async function reverseGeocodeCity(lat: number, lon: number): Promise<string> {
  try {
    const res = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(
        lat
      )}&longitude=${encodeURIComponent(lon)}&localityLanguage=pt`,
      { next: { revalidate: 86400 } }
    );
    if (res.ok) {
      const data = (await res.json()) as {
        city?: string;
        locality?: string;
        principalSubdivision?: string;
      };
      const name = data.city || data.locality || data.principalSubdivision;
      if (name && name.trim()) return name.trim();
    }
  } catch {
    // fallback abaixo
  }
  return "Sua localização";
}

async function searchCities(query: string): Promise<
  Array<{ name: string; admin1?: string; country?: string; latitude: number; longitude: number }>
> {
  try {
    const res = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
        query
      )}&count=6&language=pt&format=json`,
      { next: { revalidate: 3600 } }
    );
    if (!res.ok) return [];
    const data = (await res.json()) as {
      results?: Array<{
        name: string;
        admin1?: string;
        country?: string;
        latitude: number;
        longitude: number;
      }>;
    };
    return Array.isArray(data.results) ? data.results : [];
  } catch {
    return [];
  }
}

async function resolveGeoFromIp(request: Request): Promise<GeoResult> {
  const hLat = request.headers.get("x-vercel-ip-latitude");
  const hLon = request.headers.get("x-vercel-ip-longitude");
  const hCity = request.headers.get("x-vercel-ip-city");
  const hTz = request.headers.get("x-vercel-ip-timezone");

  if (hLat && hLon) {
    return {
      latitude: Number(hLat),
      longitude: Number(hLon),
      city: hCity ? decodeURIComponent(hCity) : "Local",
      timezone: hTz || "auto"
    };
  }

  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const isLocalIp =
    !forwarded ||
    forwarded === "127.0.0.1" ||
    forwarded === "::1" ||
    forwarded.startsWith("192.168.") ||
    forwarded.startsWith("10.") ||
    forwarded.startsWith("100.");

  const ipEndpoint = isLocalIp
    ? "https://ipwho.is/"
    : `https://ipwho.is/${encodeURIComponent(forwarded)}`;

  try {
    const res = await fetch(ipEndpoint, { next: { revalidate: 1800 } });
    if (res.ok) {
      const data = await res.json();
      if (
        data &&
        data.success !== false &&
        typeof data.latitude === "number" &&
        typeof data.longitude === "number"
      ) {
        return {
          latitude: data.latitude,
          longitude: data.longitude,
          city: data.city || data.region || "Local",
          timezone: data.timezone?.id || "auto"
        };
      }
    }
  } catch {
    // fallback abaixo
  }

  return {
    latitude: -23.5505,
    longitude: -46.6333,
    city: "São Paulo",
    timezone: "America/Sao_Paulo"
  };
}

function describeWeatherCode(code: number): { label: string; icon: string } {
  if (code === 0) return { label: "Céu limpo", icon: "clear" };
  if (code === 1 || code === 2) return { label: "Parcialmente nublado", icon: "partly-cloudy" };
  if (code === 3) return { label: "Nublado", icon: "cloudy" };
  if (code === 45 || code === 48) return { label: "Neblina", icon: "fog" };
  if ([51, 53, 55, 56, 57].includes(code)) return { label: "Garoa", icon: "drizzle" };
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return { label: "Chuva", icon: "rain" };
  if ([71, 73, 75, 77, 85, 86].includes(code)) return { label: "Neve", icon: "snow" };
  if ([95, 96, 99].includes(code)) return { label: "Tempestade", icon: "storm" };
  return { label: "Tempo estável", icon: "cloudy" };
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);

    // Endpoint de busca de cidades para escolha individual
    const searchParam = searchParams.get("search");
    if (searchParam && searchParam.trim().length >= 2) {
      const results = await searchCities(searchParam.trim());
      return NextResponse.json({ ok: true, results }, { headers: { "Cache-Control": "no-store" } });
    }

    const latParam = searchParams.get("lat");
    const lonParam = searchParams.get("lon");
    const qParam = searchParams.get("q");

    let geo: GeoResult;

    if (latParam && lonParam && !Number.isNaN(Number(latParam)) && !Number.isNaN(Number(lonParam))) {
      const lat = Number(latParam);
      const lon = Number(lonParam);
      const explicitCity = searchParams.get("city")?.trim();
      const resolvedCity = explicitCity || (await reverseGeocodeCity(lat, lon));
      geo = {
        latitude: lat,
        longitude: lon,
        city: resolvedCity,
        timezone: "auto"
      };
    } else if (qParam && qParam.trim().length >= 2) {
      const matches = await searchCities(qParam.trim());
      if (matches.length > 0) {
        const first = matches[0];
        geo = {
          latitude: first.latitude,
          longitude: first.longitude,
          city: first.name,
          timezone: "auto"
        };
      } else {
        geo = await resolveGeoFromIp(request);
      }
    } else {
      geo = await resolveGeoFromIp(request);
    }

    const weatherUrl =
      `https://api.open-meteo.com/v1/forecast?latitude=${geo.latitude}&longitude=${geo.longitude}` +
      `&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day` +
      `&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=1&timezone=auto`;

    const weatherRes = await fetch(weatherUrl, { next: { revalidate: 600 } });

    if (!weatherRes.ok) {
      throw new Error("Open-Meteo unavailable");
    }

    const weatherData = await weatherRes.json();
    const current = weatherData.current || {};
    const daily = weatherData.daily || {};
    const code = typeof current.weather_code === "number" ? current.weather_code : 0;
    const isDay = current.is_day === 1;
    const { label, icon } = describeWeatherCode(code);

    return NextResponse.json(
      {
        ok: true,
        temperature: Math.round(Number(current.temperature_2m ?? 22)),
        feelsLike: Math.round(Number(current.apparent_temperature ?? current.temperature_2m ?? 22)),
        humidity: Math.round(Number(current.relative_humidity_2m ?? 60)),
        windSpeed: Math.round(Number(current.wind_speed_10m ?? 10)),
        tempMax: Array.isArray(daily.temperature_2m_max)
          ? Math.round(Number(daily.temperature_2m_max[0]))
          : null,
        tempMin: Array.isArray(daily.temperature_2m_min)
          ? Math.round(Number(daily.temperature_2m_min[0]))
          : null,
        rainChance: Array.isArray(daily.precipitation_probability_max)
          ? Math.round(Number(daily.precipitation_probability_max[0]))
          : null,
        weatherCode: code,
        icon,
        label,
        isDay,
        city: geo.city,
        latitude: geo.latitude,
        longitude: geo.longitude,
        timezone:
          weatherData.timezone || (geo.timezone !== "auto" ? geo.timezone : "America/Sao_Paulo")
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      {
        ok: false,
        temperature: null,
        feelsLike: null,
        humidity: null,
        windSpeed: null,
        tempMax: null,
        tempMin: null,
        rainChance: null,
        weatherCode: 0,
        icon: "partly-cloudy",
        label: "Clima indisponível",
        isDay: true,
        city: "Local",
        timezone: null
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }
}
