// 국가 이름 → 중심 좌표. 소스마다 다른 국가 표기를 Natural Earth 이름으로 맞춘다.
import { CENTROIDS } from './centroids.js';

const ALIAS = {
  'democratic republic of the congo': 'Dem. Rep. Congo', 'drc': 'Dem. Rep. Congo', 'congo': 'Congo',
  'republic of the congo': 'Congo', 'united states': 'United States of America', 'usa': 'United States of America',
  'viet nam': 'Vietnam', 'republic of korea': 'South Korea', 'korea': 'South Korea',
  "democratic people's republic of korea": 'North Korea', 'türkiye': 'Turkey', 'turkiye': 'Turkey',
  'united republic of tanzania': 'Tanzania', "lao people's democratic republic": 'Laos',
  'syrian arab republic': 'Syria', 'russian federation': 'Russia', 'south sudan': 'S. Sudan',
  'central african republic': 'Central African Rep.', 'dominican republic': 'Dominican Rep.',
  'bosnia and herzegovina': 'Bosnia and Herz.', 'equatorial guinea': 'Eq. Guinea',
  'republic of moldova': 'Moldova', "cote d'ivoire": "Côte d'Ivoire", 'ivory coast': "Côte d'Ivoire",
  'occupied palestinian territory': 'Palestine', 'gaza': 'Palestine', 'west bank': 'Palestine',
  'eswatini': 'eSwatini', 'swaziland': 'eSwatini', 'czech republic': 'Czechia', 'burma': 'Myanmar',
  'solomon islands': 'Solomon Is.', 'north macedonia': 'Macedonia', 'timor-leste': 'Timor-Leste',
  'united kingdom of great britain and northern ireland': 'United Kingdom', 'uk': 'United Kingdom',
};
const norm = s => String(s || '').toLowerCase().replace(/\(.*?\)/g, '').replace(/^the\s+/, '').replace(/\s+/g, ' ').trim();
const INDEX = new Map(Object.keys(CENTROIDS).map(k => [norm(k), k]));

export function findCountry(name) {
  const n = norm(name);
  if (!n) return null;
  const key = ALIAS[n] || INDEX.get(n) || INDEX.get(norm(ALIAS[n]));
  if (key && CENTROIDS[key]) return { name: key, lon: CENTROIDS[key][0], lat: CENTROIDS[key][1] };
  // 부분 일치 (예: "Islamic Republic of Iran")
  for (const [k, v] of INDEX) if (k.length > 3 && (n.includes(k) || k.includes(n))) return { name: v, lon: CENTROIDS[v][0], lat: CENTROIDS[v][1] };
  return null;
}
