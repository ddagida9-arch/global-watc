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
