// 로컬 미리보기용: 외부 피드 요청을 그럴듯한 모의 응답으로 대체 (node --import ./test/mock-fetch.mjs dev-server.mjs)
const real = globalThis.fetch, now = Date.now(), iso = t => new Date(t).toISOString();
let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
const quakes = Array.from({ length: 60 }, (_, i) => ({ id: 'q' + i, properties: { mag: 4.5 + R() * 2.8, place: `${Math.round(R() * 90)} km of ${['Hualien, Taiwan', 'Iquique, Chile', 'Sumatra, Indonesia', 'Honshu, Japan', 'Tonga', 'Kermadec Islands, New Zealand', 'Oaxaca, Mexico'][i % 7]}`, time: now - R() * 25 * 864e5, url: 'https://earthquake.usgs.gov/' }, geometry: { coordinates: [[121.6, -70.2, 97, 142, -175, -178, -97][i % 7] + R() * 3, [23.9, -20, 2, 37, -20, -30, 16][i % 7] + R() * 3, 10 + R() * 80] } }));
const gd = Array.from({ length: 25 }, (_, i) => { const t = ['TC', 'FL', 'VO', 'WF', 'DR'][i % 5]; const c = [[128, 15], [90, 24], [15, 37.7], [-120, 38], [35, 5]][i % 5]; return { geometry: { type: 'Point', coordinates: [c[0] + R() * 8 - 4, c[1] + R() * 6 - 3] }, properties: { eventtype: t, eventid: 5000 + i, name: `${t}-event-${i}`, alertlevel: ['Green', 'Orange', 'Red'][Math.floor(R() * 3)], country: ['Philippines', 'Bangladesh', 'Italy', 'United States', 'Kenya'][i % 5], todate: iso(now - R() * 20 * 864e5).slice(0, 19), description: 'GDACS mock', url: { report: 'https://www.gdacs.org/' } } }; });
const eo = Array.from({ length: 30 }, (_, i) => ({ id: 'E' + i, title: `Wildfire ${i}`, categories: [{ id: i % 6 ? 'wildfires' : 'volcanoes' }], sources: [{ url: 'https://eonet.gsfc.nasa.gov/' }], geometry: [{ date: iso(now - R() * 10 * 864e5), type: 'Point', coordinates: [-120 + R() * 260, -40 + R() * 100] }] }));
const rss = src => `<rss><channel>${Array.from({ length: 10 }, (_, i) => `<item><title>${src} 헤드라인 ${i + 1}: ${['태풍 북상, 필리핀 동부 경보', '유엔, 수단 인도적 지원 호소', '대만 동부 해역 규모 6.1 지진', '유럽 증시 혼조 마감', '홍해 항로 선박 공격 보고'][i % 5]}</title><link>https://example.com/${encodeURIComponent(src)}/${i}</link><pubDate>${new Date(now - R() * 864e5).toUTCString()}</pubDate></item>`).join('')}</channel></rss>`;
globalThis.fetch = async (url, opt) => {
  url = String(url);
  if (url.includes('localhost')) return real(url, opt);
  if (url.includes('usgs')) return Response.json({ features: quakes });
  if (url.includes('gdacsapi')) return Response.json({ features: gd });
  if (url.includes('eonet')) return Response.json({ events: eo });
  if (url.includes('who.int/api')) return Response.json({ value: [{ Id: 'a', Title: 'Marburg virus disease - Ethiopia', PublicationDateAndTime: iso(now - 2 * 864e5), UrlName: 'x' }, { Id: 'b', Title: 'Cholera - Sudan, South Sudan', PublicationDateAndTime: iso(now - 6 * 864e5), UrlName: 'y' }] });
  const name = ['yna', 'google', 'bbc', 'aljazeera', 'un.org', 'gdacs.org/xml'].find(k => url.includes(k)) || 'feed';
  return new Response(rss(name));
};
