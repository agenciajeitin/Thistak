import { NextResponse } from "next/server";

function mapWeatherCode(code: number): { icon: string; label: string } {
  if (code === 0) return { icon: "clear", label: "Céu limpo" };
  if (code <= 2) return { icon: "partly-cloudy", label: "Parcialmente nublado" };
  if (code === 3) return { icon: "cloudy", label: "Nublado" };
  if (code === 45 || code === 48) return { icon: "fog", label: "Neblina" };
  if (code >= 51 && code <= 57) return { icon: "drizzle", label: "Garoa" };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) {
    return { icon: "rain", label: "Chuva" };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { icon: "snow", label: "Neve" };
  }
  if (code >= 95) return { icon: "storm", label: "Tempestade" };
  return { icon: "partly-cloudy", label: "Tempo estável" };
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q")?.trim();

  // 1. Busca por país, estado ou cidade
  if (query && query.length >= 2) {
    try {
      const res = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
          query
        )}&count=10&language=pt&format=json`,
        { next: { revalidate: 3600 } }
      );
      if (!res.ok) {
        return NextResponse.json({ results: [] });
      }
      const data = (await res.json()) as {
        results?: Array<{
          id?: number;
          name: string;
          admin1?: string;
          country?: string;
          country_code?: string;
          latitude: number;
          longitude: number;
          timezone?: string;
          population?: number;
        }>;
      };
      const results = (data.results || []).map((r) => ({
        id: r.id ? String(r.id) : `${r.latitude.toFixed(2)},${r.longitude.toFixed(2)}`,
        name: r.name,
        state: r.admin1 || null,
        country: r.country || null,
        countryCode: r.country_code || null,
        lat: r.latitude,
        lon: r.longitude,
        timezone: r.timezone || null
      }));
      return NextResponse.json({ results });
    } catch {
      return NextResponse.json({ results: [] });
    }
  }

  // 2. Consulta detalhada de um ponto no globo (reverse geocode + clima + fuso horário)
  const latStr = searchParams.get("lat");
  const lonStr = searchParams.get("lon");
  if (!latStr || !lonStr) {
    return NextResponse.json({ error: "Parâmetros lat/lon ou q obrigatórios" }, { status: 400 });
  }

  const lat = Math.max(-85, Math.min(85, Number(latStr)));
  const lon = Math.max(-180, Math.min(180, Number(lonStr)));
  if (Number.isNaN(lat) || Number.isNaN(lon)) {
    return NextResponse.json({ error: "Coordenadas inválidas" }, { status: 400 });
  }

  const [geoRes, weatherRes] = await Promise.allSettled([
    fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(
        lat
      )}&longitude=${encodeURIComponent(lon)}&localityLanguage=pt`,
      { next: { revalidate: 86400 } }
    ),
    fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(
        lat
      )}&longitude=${encodeURIComponent(
        lon
      )}&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,is_day&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1`,
      { cache: "no-store" }
    )
  ]);

  let city: string | null = null;
  let state: string | null = null;
  let country: string | null = null;
  let countryCode: string | null = null;
  let oceanName: string | null = null;

  if (geoRes.status === "fulfilled" && geoRes.value.ok) {
    try {
      const geo = (await geoRes.value.json()) as {
        city?: string;
        locality?: string;
        principalSubdivision?: string;
        countryName?: string;
        countryCode?: string;
        localityInfo?: {
          informative?: Array<{ name?: string; description?: string }>;
        };
      };
      city = (geo.city || geo.locality || "").trim() || null;
      state = (geo.principalSubdivision || "").trim() || null;
      country = (geo.countryName || "").trim() || null;
      countryCode = (geo.countryCode || "").trim() || null;

      if (!country && Array.isArray(geo.localityInfo?.informative)) {
        const marine = geo.localityInfo.informative.find(
          (item) =>
            item.name &&
            /ocean|sea|oceano|mar|arctic|atlantic|pacific|indian/i.test(
              `${item.name} ${item.description || ""}`
            )
        );
        if (marine?.name) oceanName = marine.name;
      }
    } catch {
      // ignora
    }
  }

  let timezone: string | null = null;
  let utcOffsetSeconds: number | null = null;
  let temperature: number | null = null;
  let feelsLike: number | null = null;
  let humidity: number | null = null;
  let windSpeed: number | null = null;
  let tempMax: number | null = null;
  let tempMin: number | null = null;
  let isDay = true;
  let weatherIcon = "partly-cloudy";
  let weatherLabel = "Tempo estável";

  if (weatherRes.status === "fulfilled" && weatherRes.value.ok) {
    try {
      const w = (await weatherRes.value.json()) as {
        timezone?: string;
        utc_offset_seconds?: number;
        current?: {
          temperature_2m?: number;
          apparent_temperature?: number;
          relative_humidity_2m?: number;
          wind_speed_10m?: number;
          weather_code?: number;
          is_day?: number;
        };
        daily?: {
          temperature_2m_max?: number[];
          temperature_2m_min?: number[];
        };
      };
      timezone = w.timezone || null;
      utcOffsetSeconds =
        typeof w.utc_offset_seconds === "number" ? w.utc_offset_seconds : null;
      if (w.current) {
        if (typeof w.current.temperature_2m === "number") {
          temperature = Math.round(w.current.temperature_2m);
        }
        if (typeof w.current.apparent_temperature === "number") {
          feelsLike = Math.round(w.current.apparent_temperature);
        }
        if (typeof w.current.relative_humidity_2m === "number") {
          humidity = Math.round(w.current.relative_humidity_2m);
        }
        if (typeof w.current.wind_speed_10m === "number") {
          windSpeed = Math.round(w.current.wind_speed_10m);
        }
        isDay = w.current.is_day !== 0;
        const mapped = mapWeatherCode(w.current.weather_code ?? 2);
        weatherIcon = mapped.icon;
        weatherLabel = mapped.label;
      }
      if (w.daily?.temperature_2m_max?.[0] !== undefined) {
        tempMax = Math.round(w.daily.temperature_2m_max[0]);
      }
      if (w.daily?.temperature_2m_min?.[0] !== undefined) {
        tempMin = Math.round(w.daily.temperature_2m_min[0]);
      }
    } catch {
      // ignora
    }
  }

  return NextResponse.json({
    lat,
    lon,
    city,
    state,
    country,
    countryCode,
    oceanName,
    timezone,
    utcOffsetSeconds,
    weather: {
      temperature,
      feelsLike,
      humidity,
      windSpeed,
      tempMax,
      tempMin,
      isDay,
      icon: weatherIcon,
      label: weatherLabel
    }
  });
}
