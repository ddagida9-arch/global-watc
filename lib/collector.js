// 자동 수집기: 모든 소스를 모아 스냅샷·일별 이력·상태를 저장한다.
// 크론(GitHub Actions 10분, Vercel 하루 1회)과 페이지 방문 둘 다 이 함수를 부른다.
import { collectEvents } from './events.js';
import { collectNews, collectLocalNews, LOCALES } from './news.js';
import { cached } from './util.js';
import { load, save, storageKind } from './store.js';
import { waitUntil } from '@vercel/functions';

export const EVENTS_FRESH = 10 * 60e3;   // 이보다 오래된 스냅샷이면 새로 수집
export const NEWS_FRESH = 3 * 60e3;
export const MIN_GAP = 4 * 60e3;         // 공개 호출의 최소 수집 간격 (남용 방지)
const DAY = 864e5;
const dayKey = t => new Date(t).toISOString().slice(0, 10);

export function mergeHistory(hist, events, now = Date.now(), windowDays = 30) {
  const days = { ...(hist?.days || {}) };
  const fresh = {};
  for (const e of events) {
    const k = dayKey(e.t);
    const d = (fresh[k] ||= { total: 0, sev: { 1: 0, 2: 0, 3: 0, 4: 0 }, cat: {} });
    d.total++; d.sev[e.sev] = (d.sev[e.sev] || 0) + 1; d.cat[e.cat] = (d.cat[e.cat] || 0) + 1;
  }
  // 수집 창의 가장 오래된 날은 일부만 들어오므로 덮어쓰지 않는다
  const firstFull = dayKey(now - (windowDays - 1) * DAY);
  for (const k in fresh) if (k >= firstFull || !days[k]) days[k] = fresh[k];
  const keep = Object.keys(days).sort().slice(-400);
  return { updated: now, days: Object.fromEntries(keep.map(k => [k, days[k]])) };
}

export async function runCollect({ force = false, trigger = 'manual' } = {}) {
  const prev = await load('status');
  if (!force && prev?.lastRun && Date.now() - prev.lastRun < MIN_GAP) return { skipped: true, status: prev };
  const t0 = Date.now();
  const [ev, news] = await Promise.all([collectEvents(30), collectNews(80).catch(() => null)]);
  const okEv = ev.sources.some(s => s.ok);
  if (okEv) await save('events', ev);
  if (news?.sources.some(s => s.ok)) await save('news', news);
  const hist = okEv ? mergeHistory(await load('history'), ev.events) : await load('history');
  if (okEv) await save('history', hist);
  const status = {
    lastRun: Date.now(), tookMs: Date.now() - t0, trigger, runs: (prev?.runs || 0) + 1,
    eventCount: ev.events.length, newsCount: news?.items.length || 0,
    sources: ev.sources, newsSources: news?.sources || [],
    storage: storageKind(), historyDays: hist ? Object.keys(hist.days).length : 0,
    lastOk: okEv ? Date.now() : prev?.lastOk || null,
  };
  await save('status', status);
  return { skipped: false, status, ev, news };
}

// 응답 뒤에도 수집을 끝까지 실행 (Vercel 밖에서는 그냥 기다리지 않음)
function background(p) {
  const safe = p.catch(e => console.error('[collect] background failed', e?.message || e));
  try { waitUntil(safe); } catch (_) {}
}

export async function getEvents() {
  const snap = await load('events');
  if (snap && Date.now() - snap.updated < EVENTS_FRESH) return snap;
  // 오래된 스냅샷이 있으면 바로 돌려주고, 새 수집은 뒤에서 실행
  if (snap) { background(runCollect({ trigger: 'visit' })); return snap; }
  try {
    const r = await runCollect({ trigger: 'visit' });
    return r.ev || (await load('events')) || snap;
  } catch (e) {
    if (snap) return snap;
    throw e;
  }
}

export async function getNews() {
  const snap = await load('news');
  if (snap && Date.now() - snap.updated < NEWS_FRESH) return snap;
  try {
    const n = await collectNews(80);
    if (n.sources.some(s => s.ok)) await save('news', n);
    return n;
  } catch (e) {
    if (snap) return snap;
    throw e;
  }
}

// v4: 화면 언어별 뉴스 (5분 인스턴스 캐시 + CDN 캐시). 'ko'는 기본 한국어 피드에 언어판을 더한다.
export async function getLocalNews(lang) {
  const base = await getNews();
  if (!lang || !LOCALES[lang]) return base;
  return cached('news-' + lang, 5 * 60e3, () => collectLocalNews(lang, base).catch(() => base));
}
