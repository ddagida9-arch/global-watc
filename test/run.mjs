// 외부 네트워크 없이 수집기를 검증하는 테스트: 실제 응답 형식의 모의 데이터로 fetch를 대체한다.
import assert from 'node:assert/strict';
const now = Date.now(), iso = t => new Date(t).toISOString();
const FIX = {
  'earthquake.usgs.gov': { type: 'FeatureCollection', features: [
    { id: 'us7000abc', properties: { mag: 6.4, place: '45 km SSE of Hualien City, Taiwan', time: now - 3600e3, url: 'https://earthquake.usgs.gov/x', tsunami: 1, alert: 'orange' }, geometry: { coordinates: [121.7, 23.6, 15.2] } },
    { id: 'old', properties: { mag: 5, place: 'Fiji region', time: now - 40 * 864e5 }, geometry: { coordinates: [178, -18, 500] } } ] },
  'www.gdacs.org/gdacsapi': { features: [
    { geometry: { type: 'Point', coordinates: [125.1, 14.2] }, properties: { eventtype: 'TC', eventid: 1001, name: 'MAN-YI-24', alertlevel: 'Red', country: 'Philippines', fromdate: iso(now - 2 * 864e5).slice(0, 19), todate: iso(now - 3600e3).slice(0, 19), description: 'Tropical Cyclone MAN-YI-24', severitydata: { severitytext: 'Typhoon (maximum wind speed of 195 km/h)' }, url: { report: 'https://www.gdacs.org/report.aspx?eventid=1001' } } },
    { geometry: { type: 'Point', coordinates: [125.1, 14.2] }, properties: { eventtype: 'TC', eventid: 1001, alertlevel: 'Red', name: 'dup' } },
    { geometry: { type: 'Polygon', coordinates: [[[90, 23], [92, 23], [92, 25], [90, 25], [90, 23]]] }, properties: { eventtype: 'FL', eventid: 2002, name: 'Flood in Bangladesh', alertlevel: 'Orange', country: 'Bangladesh', fromdate: iso(now - 864e5) } },
    { geometry: { type: 'Point', coordinates: [0, 0] }, properties: { eventtype: 'EQ', eventid: 9 } } ] },
  'www.who.int/api': { value: [
    { Id: 'w1', Title: 'Marburg virus disease - Ethiopia', PublicationDateAndTime: iso(now - 3 * 864e5), UrlName: '2026-DON590' },
    { Id: 'w2', Title: 'Avian Influenza A(H5N1) – Cambodia and Viet Nam', PublicationDateAndTime: iso(now - 10 * 864e5), UrlName: '2026-DON588' },
    { Id: 'w3', Title: 'Dengue - Global situation', PublicationDateAndTime: iso(now - 5 * 864e5) },
    { Id: 'w4', Title: 'Cholera - Sudan', PublicationDateAndTime: iso(now - 400 * 864e5) } ] },
  'eonet.gsfc.nasa.gov': { events: [
    { id: 'EONET_1', title: 'Wildfire in Victoria, Australia', categories: [{ id: 'wildfires' }], sources: [{ url: 'https://inciweb.x' }], geometry: [{ date: iso(now - 5e6), type: 'Point', coordinates: [145, -37] }] },
    { id: 'EONET_2', title: 'Hurricane X', categories: [{ id: 'severeStorms' }], sources: [], geometry: [{ date: iso(now - 9e6), type: 'Point', coordinates: [-60, 15] }, { date: iso(now - 2e6), type: 'Point', coordinates: [-62, 16], magnitudeValue: 100, magnitudeUnit: 'kts' }] },
    { id: 'EONET_3', title: 'Iceberg', categories: [{ id: 'seaLakeIce' }], geometry: [{ date: iso(now), type: 'Point', coordinates: [0, -70] }] } ] },
};
const RSS = `<?xml version="1.0"?><rss><channel>
<item><title><![CDATA[[속보] 대만 화롄 해역 규모 6.4 지진 &amp; 쓰나미 주의보]]></title><link>https://www.yna.co.kr/view/AKR1</link><pubDate>${new Date(now - 6e5).toUTCString()}</pubDate></item>
<item><title>UN appeals for Sudan aid &#8211; update</title><link>https://news.un.org/a</link><pubDate>${new Date(now - 7e6).toUTCString()}</pubDate></item>
<item><title>no link item</title></item></channel></rss>`;
const ATOM = `<feed><entry><title>Typhoon nears Philippines</title><link href="https://example.org/t"/><updated>${iso(now - 1e6)}</updated></entry></feed>`;
let fail = new Set();
globalThis.fetch = async (url, opt) => {
  url = String(url);
  for (const h of fail) if (url.includes(h)) return new Response('err', { status: 503 });
  if (url.includes('acleddata.com/oauth')) return Response.json({ access_token: 'tok' });
  if (url.includes('acleddata.com/api')) {
    assert.equal(opt.headers.authorization, 'Bearer tok');
    return Response.json({ data: [
      { event_id_cnty: 'SDN1', event_date: iso(now - 864e5).slice(0, 10), event_type: 'Battles', sub_event_type: 'Armed clash', country: 'Sudan', admin1: 'Khartoum', location: 'Omdurman', latitude: '15.64', longitude: '32.48', fatalities: '12', notes: 'Clashes reported.' },
      { event_id_cnty: 'X2', event_date: iso(now).slice(0, 10), event_type: 'Strategic developments', latitude: '1', longitude: '1' } ] });
  }
  for (const k in FIX) if (url.includes(k)) return Response.json(FIX[k]);
  if (url.includes('example.org')) return new Response(ATOM);
  return new Response(RSS, { headers: { 'content-type': 'application/rss+xml' } });
};

const { collectEvents } = await import('../lib/events.js');
const { collectNews, parseFeed } = await import('../lib/news.js');

// 1) 기본 소스
let d = await collectEvents(30);
const by = id => d.events.find(e => e.id === id);
assert.equal(d.sources.length, 5);
assert.ok(d.sources.slice(0, 4).every(s => s.ok), JSON.stringify(d.sources));
assert.match(d.sources[4].error, /미설정/, 'ACLED 미설정 표시');
const w = d.events.filter(e => e.src === 'WHO');
assert.equal(w.length, 3, 'WHO: 에티오피아 + 캄보디아 + 베트남 (전 세계·오래된 항목 제외)');
assert.ok(w.some(e => e.country === 'Vietnam') && w.find(e => e.country === 'Ethiopia').sev === 3);
const q = by('usgs-us7000abc');
assert.equal(q.cat, 'eq'); assert.equal(q.sev, 3); assert.equal(q.country, 'Taiwan'); assert.match(q.desc, /쓰나미/);
assert.ok(!by('usgs-old'), '30일 이전 지진은 제외');
const tc = by('gdacs-TC1001');
assert.equal(tc.sev, 4); assert.equal(tc.cat, 'storm'); assert.ok(Math.abs(tc.t - (now - 3600e3)) < 2000, 'GDACS 시각을 UTC로 해석');
assert.equal(d.events.filter(e => e.id === 'gdacs-TC1001').length, 1, '에피소드 중복 제거');
const fl = by('gdacs-FL2002'); assert.equal(fl.sev, 3); assert.ok(fl.lat > 23 && fl.lat < 25, '폴리곤 중심점');
assert.ok(!d.events.some(e => e.id.startsWith('gdacs-EQ')), 'GDACS 지진 제외');
assert.equal(by('eonet-EONET_2').sev, 4); assert.equal(by('eonet-EONET_2').lon, -62);
assert.ok(!by('eonet-EONET_3'), '해빙 제외');
assert.ok(d.events.every((e, i, a) => !i || a[i - 1].t >= e.t), '최신순 정렬');

// 2) ACLED 선택 소스
process.env.ACLED_EMAIL = 'a@b.c'; process.env.ACLED_PASSWORD = 'pw';
d = await collectEvents(30);
assert.equal(d.sources.length, 5);
const ac = by('acled-SDN1');
assert.equal(ac.cat, 'conflict'); assert.equal(ac.sev, 3); assert.equal(ac.lat, 15.64);
assert.ok(!by('acled-X2'), '전략적 동향 제외');

delete process.env.ACLED_EMAIL; delete process.env.ACLED_PASSWORD;

// 2b) GDACS 100건 한도: 100건이 차면 기간을 반으로 나눠 다시 요청, 최종 200건으로 제한
{
  const { gdacs } = await import('../lib/events.js');
  const realFetch = globalThis.fetch; const calls = [];
  globalThis.fetch = async url => {
    url = String(url); calls.push(url);
    const type = url.match(/eventlist=(\w+)/)[1], from = Date.parse(url.match(/fromDate=([\d-]+)/)[1]), to = Date.parse(url.match(/toDate=([\d-]+)/)[1]);
    if (type === 'VO') return new Response('', { status: 200 });
    if (type !== 'WF') return Response.json({ features: [] });
    // 하루 20건씩 산불이 있다고 가정 → 30일 = 600건, 응답은 최대 100건
    const all = [];
    for (let t = from; t <= to; t += 864e5) for (let i = 0; i < 20; i++) all.push({ geometry: { type: 'Point', coordinates: [i, 0] }, properties: { eventtype: 'WF', eventid: `${t}-${i}`, alertlevel: i === 0 ? 'Orange' : 'Green', fromdate: new Date(t).toISOString().slice(0, 19) } });
    return Response.json({ features: all.slice(0, 100) });
  };
  const g = await gdacs(30);
  globalThis.fetch = realFetch;
  assert.ok(!g.note, '실패 없음');
  assert.ok(calls.length > 5, '기간 분할 요청 발생: ' + calls.length);
  assert.equal(g.length, 200, 'GDACS 200건');
  assert.ok(g.slice(0, 10).every(e => e.sev === 3), '주황 경보가 먼저 남는다');
}

// 2c) 나눈 요청이 실패해도 첫 100건은 남는다
{
  const { gdacs } = await import('../lib/events.js');
  const realFetch = globalThis.fetch; let n = 0;
  globalThis.fetch = async url => {
    url = String(url);
    const type = url.match(/eventlist=(\w+)/)[1];
    if (type !== 'WF') return Response.json({ features: [] });
    if (++n > 1) return new Response('busy', { status: 503 });
    return Response.json({ features: Array.from({ length: 100 }, (_, i) => ({ geometry: { type: 'Point', coordinates: [i, 0] }, properties: { eventtype: 'WF', eventid: i, alertlevel: 'Green', fromdate: new Date().toISOString().slice(0, 19) } })) });
  };
  const g = await gdacs(30);
  globalThis.fetch = realFetch;
  assert.equal(g.length, 100, '분할 실패 시 원래 100건 유지');
  assert.match(g.note, /분할 실패/);
}

// 3) 한 소스 장애 시 나머지는 정상
fail = new Set(['gdacs']);
d = await collectEvents(7);
const g = d.sources.find(s => s.name.startsWith('GDACS'));
assert.equal(g.ok, false); assert.match(g.error, /503/);
assert.ok(d.events.some(e => e.src === 'USGS'));
fail = new Set();

// 4) 뉴스
const n = await collectNews();
assert.ok(n.sources.every(s => s.ok));
const top = n.items[0];
assert.equal(top.title, '[속보] 대만 화롄 해역 규모 6.4 지진 & 쓰나미 주의보'); assert.equal(top.hot, true);
assert.ok(n.items.some(x => x.title === 'UN appeals for Sudan aid – update'));
assert.equal(n.items.filter(x => x.title.startsWith('[속보]')).length, 1, '여러 매체의 같은 제목 중복 제거');
assert.equal(parseFeed(ATOM, 'x')[0].url, 'https://example.org/t');
assert.ok(!n.items.some(x => x.title === 'no link item'));

// 4b) 수집기: 스냅샷·이력·상태 저장, 간격 제한
{
  const { runCollect, mergeHistory, getEvents } = await import('../lib/collector.js');
  const { load } = await import('../lib/store.js');
  const r1 = await runCollect({ force: true, trigger: 'test' });
  assert.equal(r1.skipped, false);
  assert.ok((await load('events')).events.length > 0);
  const st = await load('status');
  assert.equal(st.trigger, 'test'); assert.equal(st.storage, '메모리(임시)'); assert.ok(st.historyDays >= 1);
  const r2 = await runCollect({ trigger: 'manual' });
  assert.equal(r2.skipped, true, '4분 안의 공개 호출은 건너뜀');
  assert.ok((await getEvents()).events.length > 0, '신선한 스냅샷 재사용');
  const { save } = await import('../lib/store.js');
  const old = await load('events'); old.updated = Date.now() - 3600e3; await save('events', old);
  const t0 = Date.now(); const stale = await getEvents();
  assert.equal(stale.updated, old.updated, '오래된 스냅샷을 즉시 반환하고 수집은 뒤에서');
  assert.ok(Date.now() - t0 < 1000);
  const h0 = { days: { '2020-01-01': { total: 9 } } };
  const h = mergeHistory(h0, [{ t: Date.now(), sev: 4, cat: 'eq' }, { t: Date.now(), sev: 1, cat: 'fire' }]);
  assert.equal(h.days['2020-01-01'].total, 9, '오래된 기록 보존');
  const today = new Date().toISOString().slice(0, 10);
  assert.equal(h.days[today].total, 2); assert.equal(h.days[today].sev[4], 1);
}

// 5) API 핸들러 응답 형식
const ev = await (await import('../api/events.js')).GET();
assert.equal(ev.status, 200); assert.match(ev.headers.get('cache-control'), /s-maxage=120/);
for (const name of ['status', 'history', 'collect']) {
  const m = await import(`../api/${name}.js`);
  const res = await m.GET(new Request('http://x/api/' + name));
  assert.equal(res.status, 200, name);
}
const hist = await (await (await import('../api/history.js')).GET()).json();
assert.ok(hist.days.length >= 1);
assert.ok(Array.isArray((await ev.json()).events));
const nw = await (await import('../api/news.js')).GET();
assert.equal(nw.status, 200);
console.log('모든 테스트 통과 ✓', d.events.length, 'events /', n.items.length, 'news');
