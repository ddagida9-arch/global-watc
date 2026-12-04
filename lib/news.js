// 뉴스 RSS/Atom 집계기 (의존성 없음). 제목·출처·링크·시각만 제공하고 본문은 원문 링크로 보낸다.
import { getText, gather } from './util.js';

export const DEFAULT_FEEDS = [
  ['연합뉴스', 'https://www.yna.co.kr/rss/international.xml'],
  ['Google 뉴스', 'https://news.google.com/rss/headlines/section/topic/WORLD?hl=ko&gl=KR&ceid=KR:ko'],
  ['BBC World', 'https://feeds.bbci.co.uk/news/world/rss.xml'],
  ['Al Jazeera', 'https://www.aljazeera.com/xml/rss/all.xml'],
  ['UN News', 'https://news.un.org/feed/subscribe/en/news/all/rss.xml'],
  ['GDACS', 'https://www.gdacs.org/xml/rss.xml'],
];

export function feedsFromEnv() {
  const raw = process.env.NEWS_FEEDS;
  if (!raw) return DEFAULT_FEEDS;
  const list = raw.split(',').map(s => s.split('|').map(x => x.trim())).filter(x => x[0] && /^https?:\/\//.test(x[1] || ''));
  return list.length ? list : DEFAULT_FEEDS;
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export const decode = s => s
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
    if (e[0] === '#') {
      const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return ENT[e.toLowerCase()] ?? m;
  });
const clean = s => decode(decode(s || '')).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const tag = (xml, name) => {
  const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? m[1] : '';
};

export function parseFeed(xml, src) {
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
  return blocks.map(b => {
    let link = clean(tag(b, 'link'));
    if (!link) link = (b.match(/<link[^>]*href="([^"]+)"/i) || [])[1] || '';
    const when = tag(b, 'pubDate') || tag(b, 'published') || tag(b, 'updated') || tag(b, 'dc:date');
    return { title: clean(tag(b, 'title')), url: decode(link).trim(), t: Date.parse(clean(when)) || 0, src };
  }).filter(x => x.title && /^https?:\/\//.test(x.url));
}

const HOT = /(속보|긴급|breaking|urgent|지진|쓰나미|earthquake|tsunami|미사일|missile|공습|airstrike|폭발|explosion|태풍|typhoon|hurricane|cyclone|홍수|flood|산불|wildfire|화산|volcan|전쟁|war\b|교전|쿠데타|coup)/i;

export async function collectNews(limit = 80) {
  const feeds = feedsFromEnv();
  const { items, sources } = await gather(feeds.map(([name, url]) => [name, async () => parseFeed(await getText(url, {}, 8000), name)]));
  const seen = new Set();
  const out = items
    .sort((a, b) => b.t - a.t)
    .filter(x => {
      const k = x.title.toLowerCase().replace(/\s+-\s+[^-]+$/, '').slice(0, 60);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, limit)
    .map(x => ({ ...x, hot: HOT.test(x.title) }));
  return { updated: Date.now(), items: out, sources };
}

// ── v4: 선택한 화면 언어의 뉴스 ─────────────────────────────────────────────
// Google 뉴스의 언어별 판(세계 헤드라인 + 재난 키워드 검색)을 모은다. 키 불필요.
// [hl, gl, ceid, 재난 검색어]
export const LOCALES = {
  ko: ['ko', 'KR', 'KR:ko', '지진 OR 태풍 OR 홍수 OR 산불 OR 화산 OR 폭염'],
  en: ['en-US', 'US', 'US:en', 'earthquake OR hurricane OR typhoon OR flood OR wildfire OR volcano'],
  ja: ['ja', 'JP', 'JP:ja', '地震 OR 台風 OR 洪水 OR 山火事 OR 噴火 OR 津波'],
  zh: ['zh-CN', 'CN', 'CN:zh-Hans', '地震 OR 台风 OR 洪水 OR 山火 OR 火山'],
  'zh-TW': ['zh-TW', 'TW', 'TW:zh-Hant', '地震 OR 颱風 OR 洪水 OR 野火 OR 火山'],
  es: ['es', 'ES', 'ES:es', 'terremoto OR huracán OR inundaciones OR incendio forestal OR volcán'],
  fr: ['fr', 'FR', 'FR:fr', 'séisme OR ouragan OR inondations OR incendie OR volcan'],
  de: ['de', 'DE', 'DE:de', 'Erdbeben OR Taifun OR Hurrikan OR Hochwasser OR Waldbrand OR Vulkan'],
  ru: ['ru', 'RU', 'RU:ru', 'землетрясение OR тайфун OR наводнение OR лесной пожар OR вулкан'],
  pt: ['pt-BR', 'BR', 'BR:pt-419', 'terremoto OR furacão OR enchente OR incêndio florestal OR vulcão'],
  it: ['it', 'IT', 'IT:it', 'terremoto OR uragano OR alluvione OR incendio OR vulcano'],
  ar: ['ar', 'AE', 'AE:ar', 'زلزال OR إعصار OR فيضانات OR حرائق OR بركان'],
  hi: ['hi', 'IN', 'IN:hi', 'भूकंप OR चक्रवात OR बाढ़ OR जंगल की आग OR ज्वालामुखी'],
  vi: ['vi', 'VN', 'VN:vi', 'động đất OR bão OR lũ lụt OR cháy rừng OR núi lửa'],
  th: ['th', 'TH', 'TH:th', 'แผ่นดินไหว OR พายุ OR น้ำท่วม OR ไฟป่า OR ภูเขาไฟ'],
  id: ['id', 'ID', 'ID:id', 'gempa OR topan OR banjir OR kebakaran hutan OR gunung api'],
  tr: ['tr', 'TR', 'TR:tr', 'deprem OR kasırga OR sel OR orman yangını OR yanardağ'],
  pl: ['pl', 'PL', 'PL:pl', 'trzęsienie ziemi OR huragan OR powódź OR pożar lasu OR wulkan'],
  nl: ['nl', 'NL', 'NL:nl', 'aardbeving OR orkaan OR overstroming OR bosbrand OR vulkaan'],
  uk: ['uk', 'UA', 'UA:uk', 'землетрус OR тайфун OR повінь OR лісова пожежа OR вулкан'],
};

export function localFeeds(lang) {
  const L = LOCALES[lang];
  if (!L) return [];
  const [hl, gl, ceid, q] = L, qs = `hl=${hl}&gl=${gl}&ceid=${encodeURIComponent(ceid)}`, tag = lang.toUpperCase();
  return [
    [`Google News · ${tag}`, `https://news.google.com/rss/search?q=${encodeURIComponent(`(${q}) when:2d`)}&${qs}`],
    [`Google News World · ${tag}`, `https://news.google.com/rss/headlines/section/topic/WORLD?${qs}`],
  ];
}

// 선택한 언어의 뉴스를 앞에, 전 세계 피드의 GDACS 경보를 뒤에 섞는다.
// 재난 검색 결과는 모두 '주요(hot)'로 표시해 티커에서 강조된다.
export async function collectLocalNews(lang, base, limit = 60) {
  const feeds = localFeeds(lang);
  if (!feeds.length) return base;
  const { items, sources } = await gather(feeds.map(([name, url], i) => [name, async () =>
    parseFeed(await getText(url, {}, 8000), name).map(x => ({ ...x, hot: i === 0 || HOT.test(x.title) }))]));
  const seen = new Set(), dis = [], world = [];
  for (const x of items.sort((a, b) => b.t - a.t)) {
    const k = x.title.toLowerCase().replace(/\s+-\s+[^-]+$/, '').slice(0, 60);
    if (seen.has(k)) continue;
    seen.add(k);
    (x.src.includes('World') ? world : dis).push(x);
  }
  // 재난 2 : 세계 1 비율로 섞어 재난 소식이 묻히지 않게 한다
  const local = [];
  while ((dis.length || world.length) && local.length < limit) {
    if (dis.length) local.push(dis.shift());
    if (dis.length) local.push(dis.shift());
    if (world.length) local.push(world.shift());
  }
  const alerts = (base?.items || []).filter(x => x.src === 'GDACS').slice(0, 10);
  if (!local.length) return { ...(base || { items: [] }), lang, localOk: false, localSources: sources };
  return { updated: Date.now(), lang, localOk: true, items: [...local, ...alerts], sources: [...sources, ...(base?.sources || [])] };
}
