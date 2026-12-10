/**
 * Polígonos simplificados de continentes e principais ilhas ([lon, lat])
 * para renderização vetorial 60fps estilo cartografia astronômica.
 */
export type LonLat = [number, number];

export const WORLD_CONTINENTS: LonLat[][] = [
  // América do Norte + Central
  [
    [-168, 66], [-161, 70], [-141, 70], [-128, 70], [-110, 72], [-95, 70], [-82, 68],
    [-78, 62], [-66, 60], [-56, 52], [-60, 46], [-67, 45], [-70, 42], [-75, 35],
    [-81, 31], [-80, 25], [-82, 27], [-84, 30], [-90, 29], [-97, 26], [-96, 19],
    [-90, 21], [-87, 21], [-88, 16], [-83, 15], [-83, 10], [-78, 8], [-80, 7],
    [-85, 10], [-92, 14], [-105, 19], [-110, 24], [-114, 31], [-117, 32], [-122, 37],
    [-124, 42], [-125, 49], [-131, 55], [-138, 59], [-150, 60], [-162, 55], [-166, 60],
    [-168, 66]
  ],
  // Groenlândia
  [
    [-52, 60], [-43, 60], [-36, 66], [-22, 70], [-18, 77], [-25, 82], [-45, 83],
    [-62, 81], [-72, 77], [-60, 73], [-53, 68], [-52, 60]
  ],
  // Cuba / Caribe
  [[-85, 22], [-79, 23], [-74, 20], [-77, 20], [-82, 21], [-85, 22]],
  // América do Sul
  [
    [-78, 9], [-72, 12], [-62, 10], [-52, 4], [-49, 0], [-42, -3], [-35, -6],
    [-35, -10], [-39, -15], [-40, -22], [-48, -26], [-53, -33], [-58, -38], [-65, -43],
    [-68, -52], [-67, -55], [-73, -54], [-75, -47], [-72, -37], [-71, -30], [-70, -18],
    [-77, -12], [-81, -5], [-79, 2], [-78, 9]
  ],
  // Europa (continental)
  [
    [-9, 37], [-9, 43], [-2, 43], [-5, 48], [2, 51], [8, 54], [8, 57], [11, 57],
    [10, 54], [14, 54], [20, 55], [22, 59], [28, 60], [21, 65], [26, 70], [32, 70],
    [42, 67], [58, 69], [60, 60], [50, 50], [40, 47], [34, 45], [29, 41], [24, 38],
    [22, 37], [18, 40], [16, 38], [13, 41], [9, 44], [5, 43], [0, 39], [-5, 36], [-9, 37]
  ],
  // Escandinávia (Península)
  [
    [5, 59], [5, 62], [10, 65], [16, 69], [28, 71], [30, 69], [24, 65], [18, 60],
    [13, 56], [11, 58], [5, 59]
  ],
  // Reino Unido & Irlanda
  [[-6, 50], [-5, 54], [-5, 58], [-2, 58], [1, 53], [1, 51], [-6, 50]],
  [[-10, 52], [-9, 55], [-6, 55], [-6, 52], [-10, 52]],
  // Islândia
  [[-24, 64], [-22, 66], [-14, 66], [-14, 64], [-24, 64]],
  // África
  [
    [-6, 36], [10, 37], [11, 33], [20, 32], [32, 31], [38, 22], [43, 12], [51, 12],
    [49, 5], [41, -2], [40, -11], [35, -20], [33, -26], [28, -33], [18, -34],
    [15, -26], [12, -16], [12, -6], [9, 4], [2, 6], [-8, 5], [-16, 12], [-17, 15],
    [-16, 23], [-10, 30], [-6, 36]
  ],
  // Madagascar
  [[44, -25], [47, -15], [50, -12], [50, -20], [47, -25], [44, -25]],
  // Ásia + Oriente Médio
  [
    [27, 41], [36, 37], [35, 31], [34, 28], [43, 13], [54, 17], [59, 22], [56, 26],
    [49, 29], [56, 27], [62, 25], [68, 23], [73, 19], [77, 8], [81, 16], [89, 22],
    [94, 18], [98, 10], [103, 2], [104, 10], [109, 13], [107, 21], [114, 22], [121, 25],
    [122, 31], [120, 37], [124, 40], [129, 35], [131, 43], [140, 52], [141, 60],
    [156, 51], [163, 60], [178, 66], [170, 69], [140, 73], [105, 77], [75, 73],
    [60, 69], [58, 55], [45, 42], [35, 42], [27, 41]
  ],
  // Japão
  [[130, 31], [132, 34], [139, 35], [141, 41], [145, 44], [140, 45], [136, 37], [130, 33], [130, 31]],
  // Sri Lanka
  [[80, 6], [82, 7], [81, 9], [79, 8], [80, 6]],
  // Sumatra / Java / Bornéu / Filipinas
  [[95, 5], [100, 1], [106, -6], [103, -5], [96, 2], [95, 5]],
  [[106, -7], [114, -8], [114, -7], [106, -6], [106, -7]],
  [[109, -3], [117, -3], [118, 5], [115, 6], [110, 1], [109, -3]],
  [[120, 14], [122, 18], [126, 8], [122, 7], [120, 14]],
  // Austrália
  [
    [114, -22], [122, -17], [130, -12], [136, -12], [136, -15], [141, -12], [145, -15],
    [153, -26], [150, -37], [140, -38], [135, -34], [129, -32], [115, -34], [114, -22]
  ],
  // Nova Zelândia
  [[167, -46], [172, -41], [178, -37], [174, -35], [171, -43], [167, -46]],
  // Antártida
  [
    [-180, -76], [-130, -74], [-80, -73], [-60, -64], [-40, -74], [0, -70], [60, -68],
    [120, -67], [170, -72], [180, -76], [180, -89], [-180, -89], [-180, -76]
  ]
];

export interface HubMarker {
  id: string;
  name: string;
  country: string;
  lat: number;
  lon: number;
}

export const FEATURED_HUBS: HubMarker[] = [
  { id: "sp", name: "São Paulo", country: "Brasil", lat: -23.5505, lon: -46.6333 },
  { id: "ny", name: "Nova York", country: "EUA", lat: 40.7128, lon: -74.006 },
  { id: "ldn", name: "Londres", country: "Reino Unido", lat: 51.5074, lon: -0.1278 },
  { id: "par", name: "Paris", country: "França", lat: 48.8566, lon: 2.3522 },
  { id: "zrh", name: "Zurique", country: "Suíça", lat: 47.3769, lon: 8.5417 },
  { id: "lis", name: "Lisboa", country: "Portugal", lat: 38.7223, lon: -9.1393 },
  { id: "tyo", name: "Tóquio", country: "Japão", lat: 35.6762, lon: 139.6503 },
  { id: "sel", name: "Seul", country: "Coreia do Sul", lat: 37.5665, lon: 126.978 },
  { id: "syd", name: "Sydney", country: "Austrália", lat: -33.8688, lon: 151.2093 },
  { id: "la", name: "Los Angeles", country: "EUA", lat: 34.0522, lon: -118.2437 }
];

/**
 * Calcula a estação do ano astronômica aproximada para qualquer latitude e data.
 */
export function getSeasonForLatitude(lat: number, date: Date): {
  name: string;
  zone: string;
  symbol: string;
} {
  if (Math.abs(lat) < 10) {
    const month = date.getMonth() + 1;
    const wet = (lat >= 0 && month >= 5 && month <= 10) || (lat < 0 && (month >= 11 || month <= 4));
    return {
      name: wet ? "Estação Úmida" : "Estação Seca",
      zone: "Zona Equatorial",
      symbol: "☀"
    };
  }

  const m = date.getMonth() + 1;
  const d = date.getDate();
  const mmdd = m * 100 + d;

  // Hemisfério Norte: Primavera (20 Mar), Verão (21 Jun), Outono (22 Set), Inverno (21 Dez)
  let northSeason = "Inverno";
  let symbol = "❄";
  if (mmdd >= 320 && mmdd < 621) {
    northSeason = "Primavera";
    symbol = "✿";
  } else if (mmdd >= 621 && mmdd < 922) {
    northSeason = "Verão";
    symbol = "☀";
  } else if (mmdd >= 922 && mmdd < 1221) {
    northSeason = "Outono";
    symbol = "🍂";
  }

  if (lat >= 0) {
    return { name: northSeason, zone: "Hemisfério Norte", symbol };
  }

  const southMap: Record<string, { name: string; symbol: string }> = {
    Primavera: { name: "Outono", symbol: "🍂" },
    Verão: { name: "Inverno", symbol: "❄" },
    Outono: { name: "Primavera", symbol: "✿" },
    Inverno: { name: "Verão", symbol: "☀" }
  };
  const s = southMap[northSeason];
  return { name: s.name, zone: "Hemisfério Sul", symbol: s.symbol };
}

/**
 * Calcula o ponto subsolar aproximado (lat, lon em graus) para desenhar o terminador Dia/Noite ao vivo.
 */
export function getSubsolarPoint(date: Date): { lat: number; lon: number } {
  const startOfYear = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const dayOfYear = (date.getTime() - startOfYear.getTime()) / 86400000;
  // Declinação solar aproximada
  const decl = -23.44 * Math.cos(((2 * Math.PI) / 365) * (dayOfYear + 10));
  const utcHours =
    date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;
  let lon = (12 - utcHours) * 15;
  if (lon > 180) lon -= 360;
  if (lon < -180) lon += 360;
  return { lat: decl, lon };
}
