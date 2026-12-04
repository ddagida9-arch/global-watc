// 재난·분쟁 이벤트 수집기. 모든 소스를 같은 형식으로 정규화한다:
// { id, cat, sev(1~4), lat, lon, t(ms), title, place, country, desc, src, url }
import { getJSON, fetchT, cached, gather, ymd, parseUTC, centroid } from './util.js';
import { findCountry } from './geo.js';

const DAY = 864e5;

/* USGS 지진 (규모 4.5 이상, 키 불필요) */
export async function usgs(days) {
  const feed = days <= 7 ? '4.5_week' : '4.5_month';
  const j = await getJSON(`https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/${feed}.geojson`);
  const since = Date.now() - days * DAY;
  return (j.features || [])
    .filter(f => f.properties?.time >= since && f.geometry?.coordinates)
    .map(f => {
      const p = f.properties, [lon, lat, depth] = f.geometry.coordinates;
      const m = Number(p.mag) || 0;
      let sev = m >= 7 ? 4 : m >= 6 ? 3 : m >= 5 ? 2 : 1;
      if (p.alert === 'red') sev = 4;
      else if (p.alert === 'orange') sev = Math.max(sev, 3);
      const place = p.place || '';
      return {
        id: 'usgs-' + f.id, cat: 'eq', sev, lat, lon, t: p.time,
        title: `규모 ${m.toFixed(1)} 지진`,
        place,
        country: place.includes(', ') ? place.split(', ').pop() : '',
        desc: `진원 깊이 ${Math.round(depth ?? 0)}km.` + (p.tsunami ? ' 쓰나미 관련 정보 발표.' : '') + (p.alert ? ` PAGER 피해 경보: ${p.alert}.` : ''),
        src: 'USGS', url: p.url || '',
      };
    });
}

/* GDACS 국제 재난 경보 (태풍·홍수·화산·산불·가뭄, 키 불필요). 지진은 USGS와 중복이라 제외
   GDACS 검색 API는 요청 1번에 최대 100건만 돌려준다. 그래서
   ① 재난 유형별로 따로 요청하고 ② 100건에 걸린 유형은 기간을 반씩 나눠 다시 요청한 뒤
   ③ 중복을 없애고 심각도·최신순으로 GDACS_MAX(기본 200)건을 남긴다. */
const GD = { TC: ['storm', '열대저기압'], FL: ['flood', '홍수'], VO: ['volcano', '화산'], WF: ['fire', '산불'], DR: ['drought', '가뭄'] };
const GD_SEV = { green: 1, orange: 3, red: 4 };
const GD_PAGE = 100;
async function gdacsQuery(type, from, to) {
  const url = `https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH?eventlist=${type}&fromDate=${ymd(from)}&toDate=${ymd(to)}&alertlevel=Green;Orange;Red`;
  // GDACS 응답은 느리고 가끔 끊기므로 15초 제한 + 1회 재시도
  for (let i = 0; ; i++) {
    try {
      const r = await fetchT(url, { headers: { accept: 'application/json' } }, 15000);
      if (r.status === 204) return [];
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const text = await r.text();
      if (!text.trim()) return []; // 해당 유형의 경보가 없으면 GDACS는 빈 본문을 돌려준다
      return JSON.parse(text).features || [];
    } catch (e) {
      if (i >= 1) throw e;
      await new Promise(r => setTimeout(r, 800));
    }
  }
}
// 100건이 꽉 차면 기간을 반으로 나눠 차례로(동시 요청 없이) 다시 요청한다.
// 나눈 요청이 실패하면 이미 받은 100건을 그대로 쓴다 (기존보다 나빠지지 않음).
export async function gdacsRange(type, from, to, depth = 0, errors = []) {
  const f = await gdacsQuery(type, from, to);
  if (f.length >= GD_PAGE && depth < 2 && to - from > 2 * DAY && Date.now() < (errors.deadline || Infinity)) {
    const mid = new Date((+from + +to) / 2);
    try {
      const a = await gdacsRange(type, from, mid, depth + 1, errors);
      const b = await gdacsRange(type, mid, to, depth + 1, errors);
      return a.concat(b);
    } catch (e) {
      errors.push(`${type} 분할 실패: ${e.message}`);
      console.error('[gdacs] split failed', type, e.message);
      return f;
    }
  }
  return f;
}
export async function gdacs(days) {
  const to = new Date(), from = new Date(Date.now() - days * DAY);
  const max = Math.max(50, Math.min(1000, Number(process.env.GDACS_MAX) || 200));
  const errors = [];
  errors.deadline = Date.now() + 20000; // 분할 수집은 최대 20초 (함수 제한 60초 안에 여유 있게 끝내기)
  // 유형별로 차례로 요청 (GDACS 동시 요청 제한 회피)
  const settled = [];
  for (const t of Object.keys(GD)) {
    try { settled.push({ status: 'fulfilled', value: await gdacsRange(t, from, to, 0, errors) }); }
    catch (e) { settled.push({ status: 'rejected', reason: e }); errors.push(`${t} 실패: ${e.message}`); console.error('[gdacs] type failed', t, e.message); }
  }
  if (settled.every(r => r.status === 'rejected')) throw settled[0].reason;
  const seen = new Set();
  const out = [];
  for (const f of settled.flatMap(r => (r.status === 'fulfilled' ? r.value : []))) {
    const p = f.properties || {};
    const g = GD[p.eventtype];
    if (!g) continue;
    const key = p.eventtype + p.eventid;
    if (seen.has(key)) continue;
    const c = centroid(f.geometry);
    if (!c) continue;
    seen.add(key);
    const sevTxt = p.severitydata?.severitytext || '';
    out.push({
      id: 'gdacs-' + key, cat: g[0], sev: GD_SEV[String(p.alertlevel).toLowerCase()] || 1,
      lon: c[0], lat: c[1], t: parseUTC(p.todate || p.fromdate) || Date.now(),
      title: `${g[1]} ${p.name || p.eventname || ''}`.trim(),
      place: p.country || p.name || '', country: (p.country || '').split(',')[0].trim(),
      desc: [p.description, sevTxt].filter(Boolean).join(' · '),
      src: 'GDACS', url: p.url?.report || '',
    });
  }
  const res = out.sort((a, b) => b.sev - a.sev || b.t - a.t).slice(0, max);
  if (errors.length) res.note = `일부 실패: ${errors.join(' / ').slice(0, 160)}`;
  return res;
}

/* WHO 질병 발생 소식 (Disease Outbreak News, 키 불필요). 좌표가 없어 국가 중심점에 표시 */
const WHO_HOT = /(ebola|marburg|plague|cholera|mers|h5n1|avian|mpox|nipah|yellow fever|anthrax|lassa)/i;
export async function who(days) {
  const url = 'https://www.who.int/api/news/diseaseoutbreaknews?sf_culture=en&$orderby=PublicationDateAndTime%20desc&$top=60';
  const j = await getJSON(url, { headers: { accept: 'application/json' } }, 12000);
  const since = Date.now() - Math.max(days, 60) * DAY;
  const out = [];
  for (const d of j.value || []) {
    const t = Date.parse(d.PublicationDateAndTime || d.PublicationDate || d.DateCreated);
    if (!(t >= since)) continue;
    const title = String(d.Title || d.OverrideTitle || '').trim();
    const parts = title.split(/\s[-–—]\s/);
    const where = parts.length > 1 ? parts[parts.length - 1] : '';
    const places = where.split(/,| and /).map(x => x.trim()).filter(Boolean);
    const disease = parts.length > 1 ? parts.slice(0, -1).join(' - ') : title;
    const locs = places.map(findCountry).filter(Boolean);
    if (!locs.length) continue;
    for (const c of locs.slice(0, 4)) {
      out.push({
        id: `who-${d.Id || d.UrlName || title}-${c.name}`, cat: 'health', sev: WHO_HOT.test(title) ? 3 : 2,
        lat: c.lat, lon: c.lon, t,
        title: `감염병 발생: ${disease}`, place: where || c.name, country: c.name,
        desc: 'WHO Disease Outbreak News. 국가 중심점에 표시됩니다.',
        src: 'WHO', url: d.UrlName ? `https://www.who.int/emergencies/disease-outbreak-news/item/${d.UrlName}` : 'https://www.who.int/emergencies/disease-outbreak-news',
      });
    }
  }
  return out;
}

/* NASA EONET 자연 현상 (키 불필요) */
const EO = { wildfires: 'fire', volcanoes: 'volcano', severeStorms: 'storm', floods: 'flood', drought: 'drought', manmade: 'industrial', landslides: 'flood' };
const EO_KO = { fire: '산불', volcano: '화산 활동', storm: '폭풍', flood: '홍수·산사태', drought: '가뭄', industrial: '인위적 재해' };
export async function eonet(days) {
  const j = await getJSON(`https://eonet.gsfc.nasa.gov/api/v3/events?status=all&days=${days}`, {}, 12000);
  const out = [];
  for (const e of j.events || []) {
    const cat = EO[e.categories?.[0]?.id];
    if (!cat) continue;
    const g = e.geometry?.[e.geometry.length - 1];
    const c = g && centroid(g);
    if (!c) continue;
    const mag = Number(g.magnitudeValue);
    let sev = cat === 'volcano' ? 2 : 1;
    if (cat === 'storm' && mag) sev = mag >= 96 ? 4 : mag >= 64 ? 3 : mag >= 34 ? 2 : 1;
    out.push({
      id: 'eonet-' + e.id, cat, sev, lon: c[0], lat: c[1], t: Date.parse(g.date) || Date.now(),
      title: `${EO_KO[cat]}: ${e.title}`, place: e.title, country: '',
      desc: mag ? `강도 ${mag} ${g.magnitudeUnit || ''}`.trim() : 'NASA 위성 관측 기반 자연 현상.',
      src: 'NASA EONET', url: e.sources?.[0]?.url || e.link || '',
    });
  }
  return out;
}

/* ACLED 분쟁·시위 (선택: ACLED_EMAIL, ACLED_PASSWORD 환경변수 필요, OAuth) */
async function acledToken() {
  return cached('acled-token', 20 * 3600e3, async () => {
    const body = new URLSearchParams({
      username: process.env.ACLED_EMAIL, password: process.env.ACLED_PASSWORD,
      grant_type: 'password', client_id: 'acled',
    });
    const r = await fetchT('https://acleddata.com/oauth/token', {
      method: 'POST', body, headers: { 'content-type': 'application/x-www-form-urlencoded' },
    });
    if (!r.ok) throw new Error(`ACLED 인증 실패 HTTP ${r.status}`);
    const j = await r.json();
    if (!j.access_token) throw new Error('ACLED 토큰 없음');
    return j.access_token;
  });
}
const AC = {
  'Battles': ['conflict', '교전'],
  'Violence against civilians': ['conflict', '민간인 대상 폭력'],
  'Explosions/Remote violence': ['attack', '폭발·원격 공격'],
  'Protests': ['unrest', '시위'],
  'Riots': ['unrest', '폭동'],
};
export async function acled(days) {
  const token = await acledToken();
  const from = ymd(new Date(Date.now() - days * DAY)), to = ymd(new Date());
  const fields = 'event_id_cnty|event_date|event_type|sub_event_type|country|admin1|location|latitude|longitude|fatalities|notes';
  const url = `https://acleddata.com/api/acled/read?event_date=${from}|${to}&event_date_where=BETWEEN&fields=${fields}&limit=3000`;
  const j = await getJSON(url, { headers: { authorization: `Bearer ${token}` } }, 15000);
  return (j.data || []).filter(d => AC[d.event_type]).map(d => {
    const [cat, ko] = AC[d.event_type], f = Number(d.fatalities) || 0;
    return {
      id: 'acled-' + d.event_id_cnty, cat, sev: f >= 50 ? 4 : f >= 10 ? 3 : f >= 1 ? 2 : 1,
      lat: Number(d.latitude), lon: Number(d.longitude), t: parseUTC(d.event_date + 'T12:00:00'),
      title: `${ko}${d.sub_event_type && d.sub_event_type !== d.event_type ? ' (' + d.sub_event_type + ')' : ''}`,
      place: [d.location, d.admin1].filter(Boolean).join(', '), country: d.country || '',
      desc: (f ? `사망 ${f}명. ` : '') + (d.notes || '').slice(0, 280),
      src: 'ACLED', url: 'https://acleddata.com/',
    };
  });
}

export async function collectEvents(days = 30) {
  const list = [['USGS 지진', () => usgs(days)], ['GDACS 재난경보', () => gdacs(days)], ['NASA EONET', () => eonet(days)], ['WHO 감염병', () => who(days)]];
  if (process.env.ACLED_EMAIL && process.env.ACLED_PASSWORD) list.push(['ACLED 분쟁', () => acled(days)]);
  else list.push(['ACLED 분쟁', async () => { throw new Error('미설정: ACLED_EMAIL·ACLED_PASSWORD 환경변수 필요'); }]);
  const { items, sources } = await gather(list);
  const events = items
    .filter(e => Number.isFinite(e.lat) && Number.isFinite(e.lon) && Number.isFinite(e.t))
    .sort((a, b) => b.t - a.t)
    .slice(0, 2500);
  return { updated: Date.now(), days, events, sources };
}
