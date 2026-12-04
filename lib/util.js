// 공통 유틸: 타임아웃 fetch, 인스턴스 메모리 캐시, JSON 응답
const UA = 'GlobalWatch/1.0 (+https://vercel.com)';

export function fetchT(url, opt = {}, ms = 9000) {
  return fetch(url, {
    ...opt,
    signal: AbortSignal.timeout(ms),
    headers: { 'user-agent': UA, accept: '*/*', ...(opt.headers || {}) },
  });
}

export async function getJSON(url, opt, ms) {
  const r = await fetchT(url, opt, ms);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

export async function getText(url, opt, ms) {
  const r = await fetchT(url, opt, ms);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.text();
}

// 서버리스 인스턴스가 살아 있는 동안 재사용되는 캐시 (CDN 캐시와 이중으로 동작)
const store = new Map();
export async function cached(key, ttlMs, fn) {
  const hit = store.get(key);
  if (hit && Date.now() - hit.t < ttlMs) return hit.v;
  const v = await fn();
  store.set(key, { t: Date.now(), v });
  return v;
}

export function json(data, maxAge = 300, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': `public, s-maxage=${maxAge}, stale-while-revalidate=${maxAge * 3}`,
      'access-control-allow-origin': '*',
    },
  });
}

// 소스별로 실패를 격리해서 모은다
export async function gather(list) {
  const res = await Promise.allSettled(list.map(([, fn]) => fn()));
  const items = [];
  const sources = res.map((r, i) => {
    const [name] = list[i];
    if (r.status === 'fulfilled') {
      items.push(...r.value);
      return r.value.note ? { name, ok: true, count: r.value.length, note: r.value.note } : { name, ok: true, count: r.value.length };
    }
    return { name, ok: false, count: 0, error: String(r.reason?.message || r.reason).slice(0, 120) };
  });
  return { items, sources };
}

export const ymd = d => d.toISOString().slice(0, 10);
// 시간대 표기가 없는 문자열은 UTC로 해석
export const parseUTC = s => {
  if (!s) return NaN;
  const str = String(s);
  return Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(str) ? str : str + 'Z');
};

export function centroid(geom) {
  if (!geom) return null;
  const { type, coordinates: c } = geom;
  if (type === 'Point') return [c[0], c[1]];
  let pts = [];
  if (type === 'Polygon') pts = c[0];
  else if (type === 'MultiPolygon') pts = c[0][0];
  else if (type === 'LineString') pts = c;
  if (!pts?.length) return null;
  const s = pts.reduce((a, p) => [a[0] + p[0], a[1] + p[1]], [0, 0]);
  return [s[0] / pts.length, s[1] / pts.length];
}
