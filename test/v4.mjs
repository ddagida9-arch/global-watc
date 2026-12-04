// v4 테스트: 화면 언어별 뉴스 (네트워크 없이 모의 응답)
import assert from 'node:assert/strict';
import { LOCALES, localFeeds, collectLocalNews } from '../lib/news.js';

assert.equal(Object.keys(LOCALES).length, 20, '20개 언어 모두 뉴스 판이 있어야 함');
const f = localFeeds('ja');
assert.equal(f.length, 2);
assert.match(f[0][1], /hl=ja&gl=JP&ceid=JP%3Aja/);
assert.match(decodeURIComponent(f[0][1]), /地震/);
assert.deepEqual(localFeeds('xx'), []);

const now = Date.now();
const rss = (tag, n) => `<rss><channel>${Array.from({ length: n }, (_, i) => `<item><title>${tag} ${i}</title><link>https://ex.jp/${tag}/${i}</link><pubDate>${new Date(now - i * 6e4).toUTCString()}</pubDate></item>`).join('')}</channel></rss>`;
globalThis.fetch = async url => new Response(String(url).includes('/search') ? rss('地震速報', 5) : rss('世界ニュース', 5));
const base = { updated: now, items: [{ title: 'Red alert', url: 'https://gdacs.org/1', t: now, src: 'GDACS', hot: true }, { title: 'BBC x', url: 'https://bbc.co.uk/1', t: now, src: 'BBC World' }], sources: [] };
const r = await collectLocalNews('ja', base);
assert.equal(r.localOk, true);
assert.equal(r.items.length, 11, '재난 5 + 세계 5 + GDACS 1');
assert.ok(r.items[0].title.startsWith('地震速報') && r.items[0].hot, '재난 뉴스가 맨 앞, 주요 표시');
assert.ok(r.items[2].title.startsWith('世界'), '재난 2 : 세계 1 비율');
assert.equal(r.items.at(-1).src, 'GDACS', '전 세계 GDACS 경보를 뒤에 붙임');

globalThis.fetch = async () => new Response('fail', { status: 503 });
const r2 = await collectLocalNews('ja', base);
assert.equal(r2.localOk, false);
assert.equal(r2.items.length, 2, '실패하면 기본 피드 유지');
console.log('v4 테스트 통과 ✓');
