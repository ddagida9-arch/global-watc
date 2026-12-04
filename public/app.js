// GLOBAL WATCH 프론트엔드: 2D 지도 / 3D 지구본, 실시간 피드, 관심 지역 알림, 재생, 명령 팔레트
'use strict';
{
/* ================= 기본 데이터 ================= */
const CAT = {eq:['지진','i-eq'],storm:['태풍·폭풍','i-storm'],flood:['홍수','i-flood'],fire:['산불','i-fire'],volcano:['화산','i-volcano'],drought:['가뭄','i-drought'],conflict:['무력충돌','i-conflict'],attack:['공습·미사일','i-attack'],unrest:['시위·소요','i-unrest'],health:['감염병','i-health'],cyber:['사이버','i-cyber'],industrial:['산업사고','i-industrial']};
const PAL = {
  std:{eq:'#ffb020',storm:'#4fc3f7',flood:'#3d7ff0',fire:'#ff5a36',volcano:'#ff8fab',drought:'#c9a36b',conflict:'#ff2d3d',attack:'#ff7f11',unrest:'#f7d046',health:'#5fd068',cyber:'#00d5c0',industrial:'#a6b0bf'},
  cb:{eq:'#E69F00',storm:'#56B4E9',flood:'#3D8FD9',fire:'#D55E00',volcano:'#CC79A7',drought:'#DDCC77',conflict:'#EE3377',attack:'#EE7733',unrest:'#F0E442',health:'#009E73',cyber:'#44AA99',industrial:'#AAAAAA'}};
const SEV = ['','정보','주의','경계','심각'], W8 = [0,1,2,4,8];
const HS = [['우크라이나-러시아 전선',48.5,37,5],['가자·이스라엘',31.5,34.6,5],['이란-이스라엘',32.5,47,4],['홍해·바브엘만데브',14,42.5,4],['수단 내전',14,29,5],['사헬 지역',14,0,4],['콩고 동부',-1.5,29,4],['미얀마 내전',21,96,4],['대만해협',24,120.5,3],['한반도',38.4,127.3,3],['남중국해',12,114,3],['아이티',18.9,-72.5,3],['카슈미르',34,75,3]];
const SANC = new Set(['643','364','408','760','112','862','192','104']);
const REG = {전체:[[-170,-58],[180,78]],동아시아:[[95,15],[150,50]],한반도:[[123,32],[132,44]],중동:[[25,10],[65,42]],유럽:[[-12,34],[45,64]],아프리카:[[-20,-35],[52,30]],북미:[[-130,12],[-60,60]],남미:[[-85,-56],[-33,13]],'동남아·대양주':[[90,-45],[180,25]]};
const PRESET = {한반도:REG.한반도,'일본':[[128,30],[146,46]],'중국 동부':[[108,20],[124,42]],동남아:[[92,-11],[128,23]],중동:REG.중동,유럽:REG.유럽,'미국 서부':[[-125,30],[-110,49]],'환태평양 지진대':[[110,-50],[180,60]]};

/* ================= 유틸 ================= */
const $ = id => document.getElementById(id);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeUrl = u => /^https?:\/\//i.test(String(u || '')) ? String(u) : '';
const ago = t => { const m = Math.round((Date.now() - t) / 6e4); return m < 1 ? '방금' : m < 60 ? m + '분 전' : m < 1440 ? Math.round(m / 60) + '시간 전' : Math.round(m / 1440) + '일 전'; };
const hm = t => new Date(t).toLocaleTimeString('ko-KR', {hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Asia/Seoul'});
const kst = t => new Date(t).toLocaleString('ko-KR', {timeZone:'Asia/Seoul'});
const icon = (id, color) => `<svg class="ic"${color ? ` style="color:${color}"` : ''}><use href="#${id}"/></svg>`;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const store = {get(k, d){ try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch(_) { return d; } }, set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch(_) {} }};
const PREF = Object.assign({skin:'night',pal:'std',view:'2d',spin:true,sound:false,notify:false,watchOnly:false,accent:'',colors:{},me:null}, store.get('gw-pref', {}));
if (!PREF.colors || typeof PREF.colors !== 'object') PREF.colors = {};
const UI = Object.assign({L:true,R:true,B:true}, store.get('gw-ui', {}));
let WATCH = store.get('gw-watch', [{id:'w-kr',name:'한반도',box:REG.한반도,min:3,on:true}]);
const savePref = () => store.set('gw-pref', PREF), saveWatch = () => store.set('gw-watch', WATCH);
const HEX = /^#[0-9a-f]{6}$/i;
const col = c => (HEX.test(PREF.colors[c] || '') && PREF.colors[c]) || PAL[PREF.pal][c] || '#999';

let EV = [], MODE = 'loading', SRC = [], uid = 0, LAST_NEWS = [];
const st = {range:7, on:new Set(Object.keys(CAT)), ovl:{hot:true,sanc:true,night:true,watch:true,heat:false}, minSev:1, q:'', live:true, sel:null, replay:null};
// URL로 공유된 상태 읽기 (?view=3d&range=30&layers=eq,fire&sev=3)
try { const u = new URLSearchParams(location.search);
  if (u.get('view')) PREF.view = u.get('view') === '3d' ? '3d' : '2d';
  if ([1,7,30].includes(+u.get('range'))) st.range = +u.get('range');
  if (u.get('layers')) st.on = new Set(u.get('layers').split(',').filter(k => CAT[k]));
  if (+u.get('sev')) st.minSev = clamp(+u.get('sev'), 1, 4);
} catch(_) {}

const inBox = (e, b) => { const [[w,s],[en,n]] = b; const lonOk = w <= en ? e.lon >= w && e.lon <= en : e.lon >= w || e.lon <= en; return lonOk && e.lat >= s && e.lat <= n; };
const inWatch = e => WATCH.some(z => z.on && inBox(e, z.box));
const tEnd = () => st.replay ?? Date.now();
const vis = () => { const end = tEnd(), start = Date.now() - st.range * 864e5; return EV.filter(e => st.on.has(e.cat) && e.t >= start && e.t <= end); };
const feedRows = () => { const q = st.q.trim().toLowerCase(); return vis().filter(e => e.sev >= st.minSev && (!PREF.watchOnly || inWatch(e)) && (!q || (e.title + e.place + e.country + CAT[e.cat][0] + e.src).toLowerCase().includes(q))).sort((a, b) => b.t - a.t); };
const norm = x => ({id:String(x.id ?? 'u' + (++uid)), cat:CAT[x.cat] ? x.cat : 'industrial', sev:clamp(Math.round(+x.sev || 1), 1, 4), lat:+x.lat, lon:+x.lon, t:typeof x.t === 'number' ? x.t : (Date.parse(x.t) || Date.now()), title:String(x.title || CAT[x.cat]?.[0] || '이벤트'), place:String(x.place || ''), country:String(x.country || ''), desc:String(x.desc || ''), src:String(x.src || ''), url:safeUrl(x.url)});

/* ================= 테마 · 색상 스튜디오 ================= */
const ACCENTS = ['#38d3e8','#3ccf7a','#8b7bff','#ffb020','#ff5fa2','#5b8cff'];
// HSL → HEX
const hsl = (h, s, l) => { s /= 100; l /= 100; const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))); return '#' + [f(0), f(8), f(4)].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join(''); };
const hueOf = hex => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (!d) return 0; const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return (h * 60 + 360) % 360; };
// 강조색에서 출발해 황금각(137.5°)으로 색상을 벌려 12개 레이어 색을 만든다. 테마 밝기에 맞춰 채도·명도 조절
let genSeed = 0;
function genPalette(){
  const base = hueOf(HEX.test(PREF.accent || '') ? PREF.accent : getComputedStyle(document.body).getPropertyValue('--cyan').trim() || '#38d3e8') + genSeed * 23;
  const day = PREF.skin === 'day', out = {};
  // 위험도 높은 유형(무력충돌·공습)은 붉은 계열을 유지해 의미가 흐려지지 않게 한다
  const fixed = {conflict:[355, 85, day ? 46 : 58], attack:[22, 92, day ? 46 : 56]};
  Object.keys(CAT).filter(k => !fixed[k]).forEach((k, i) => { let h = (base + i * 137.508) % 360; if (h > 340 || h < 15) h = (h + 40) % 360; out[k] = hsl(h, day ? 70 : 78, day ? 42 + (i % 3) * 4 : 58 + (i % 3) * 6); });
  for (const k in fixed) out[k] = hsl(...fixed[k]);
  genSeed++; return out;
}
function setColors(c){ PREF.colors = c; savePref(); applySkin(); gE.selectAll('*').remove(); render(); }

/* ================= 테마 ================= */
function applySkin(){
  document.body.dataset.skin = PREF.skin;
  document.querySelectorAll('[data-skin]').forEach(b => b.tagName === 'BUTTON' && b.setAttribute('aria-pressed', b.dataset.skin === PREF.skin));
  document.querySelectorAll('[data-pal]').forEach(b => b.setAttribute('aria-pressed', b.dataset.pal === PREF.pal));
  if (HEX.test(PREF.accent || '')) document.body.style.setProperty('--cyan', PREF.accent); else document.body.style.removeProperty('--cyan');
  $('accents').innerHTML = ACCENTS.map(a => `<button class="acc" data-acc="${a}" style="--c:${a}" aria-pressed="${PREF.accent === a}" title="${a}"></button>`).join('')
    + `<label class="acc custom" title="직접 선택" style="--c:${HEX.test(PREF.accent || '') ? PREF.accent : '#888888'}"><input type="color" id="accPick" value="${HEX.test(PREF.accent || '') ? PREF.accent : '#38d3e8'}" aria-label="직접 선택"></label>`
    + `<button class="acc none" data-acc="" aria-pressed="${!PREF.accent}" title="초기화">×</button>`;
  $('swatches').innerHTML = Object.keys(CAT).map(k => `<label title="${CAT[k][0]} · 눌러서 색상 바꾸기">${icon(CAT[k][1], col(k))}<input type="color" data-k="${k}" value="${col(k)}" aria-label="${CAT[k][0]}"></label>`).join('');
  const meta = document.querySelector('meta[name=theme-color]'); if (meta) meta.content = getComputedStyle(document.body).getPropertyValue('--bg').trim() || '#070d17';
}

/* ================= 패널 접기/펼치기 ================= */
const wrap = $('wrap'), drawer = $('drawer');
function setPanel(k, open){ UI[k] = open;
  if (k === 'L'){ wrap.classList.toggle('noL', !open); $('tgL').textContent = open ? '◀' : '▶'; $('tgL').setAttribute('aria-expanded', open); }
  if (k === 'R'){ wrap.classList.toggle('noR', !open); $('tgR').textContent = open ? '▶' : '◀'; $('tgR').setAttribute('aria-expanded', open); }
  if (k === 'B'){ drawer.classList.toggle('off', !open); $('tgB').firstChild.textContent = open ? '▼' : '▲'; $('tgB').setAttribute('aria-expanded', open); }
  $('left').inert = !UI.L; $('right').inert = !UI.R; drawer.inert = !UI.B;
  if (!document.body.classList.contains('kiosk')) store.set('gw-ui', UI);
  if (k === 'B' && open) setTimeout(() => { drawTL(); drawHist(); }, 450);
  if (typeof renderRails === 'function' && EV) renderRails();
}
['L','R','B'].forEach(k => { setPanel(k, UI[k]); $('tg' + k).onclick = e => { e.stopPropagation(); setPanel(k, !UI[k]); }; });

/* ================= 지도 (2D / 3D) ================= */
const svg = d3.select('#map'), defs = svg.append('defs'), root = svg.append('g');
defs.html('<pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="var(--land)"/><line x1="0" y1="0" x2="0" y2="6" stroke="var(--hatch)" stroke-width="2"/></pattern>');
const gS = root.append('path').attr('class','sphere'), gG = root.append('path').attr('class','grat'), gL = root.append('g'), gN = root.append('path').attr('class','night'), gHeat = root.append('g').attr('class','heat'),
      gW = root.append('g'), gH = root.append('g'), gE = root.append('g'), gT = root.append('g');
const GRAT = d3.geoGraticule10(), path = d3.geoPath();
let proj, W = 0, H = 0, K = 1, rot = [-127, -28], g3 = 1, land = null, nightGeo = null;
const HSGEO = HS.map(h => ({h, geo:d3.geoCircle().center([h[2], h[1]]).radius(h[3] * 1.1)()}));
const is3d = () => PREF.view === '3d';
function makeProj(){
  if (is3d()){ proj = d3.geoOrthographic().translate([W/2, H/2]).scale((Math.min(W, H)/2 - 16) * g3).rotate(rot).clipAngle(90).precision(.6); }
  else proj = d3.geoNaturalEarth1().fitExtent([[10,10],[W-10,H-10]], {type:'Sphere'});
  path.projection(proj);
}
const sun = () => { const d = new Date(), doy = (Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5, dec = -23.44 * Math.cos(2 * Math.PI / 365 * (doy + 10)), h = d.getUTCHours() + d.getUTCMinutes() / 60; return [180 - h * 15, dec]; };
const updNight = () => { const [lo, la] = sun(); nightGeo = d3.geoCircle().center([lo + 180, -la]).radius(90)(); };
const front = (lon, lat) => !is3d() || d3.geoDistance([-rot[0], -rot[1]], [lon, lat]) < 1.56;
const rScale = () => is3d() ? Math.min(1.7, Math.sqrt(g3)) : 1 / Math.sqrt(K);
const textScale = () => is3d() ? 1 : 1 / K;

function redraw(){
  if (!proj) return;
  gS.attr('d', path({type:'Sphere'})); gG.attr('d', path(GRAT));
  if (land) gL.selectAll('path').attr('d', path);
  gN.attr('d', st.ovl.night ? path(nightGeo) : null);
  drawHot(); drawWatch(); placeEv(); drawHeat();
}
function drawHot(){
  const data = st.ovl.hot ? HSGEO : [];
  gH.selectAll('path').data(data, d => d.h[0]).join('path').attr('class','hs').attr('d', d => path(d.geo));
  const small = W < 600 && (is3d() ? g3 < 1.6 : K < 2.5), ts = textScale();
  gT.selectAll('text.hsl').data(data, d => d.h[0]).join('text').attr('class','hsl').text(d => d.h[0]).each(function(d){
    const p = proj([d.h[2], d.h[1]]), show = p && !small && front(d.h[2], d.h[1]);
    this.style.display = show ? null : 'none';
    if (show) d3.select(this).attr('x', p[0] + 10 * ts).attr('y', p[1] + 4 * ts).style('font-size', 11 * ts + 'px').style('stroke-width', 3 * ts + 'px');
  });
}
function drawWatch(){
  drawMe();
  const data = st.ovl.watch ? WATCH.filter(z => z.on) : [], ts = textScale();
  gW.selectAll('path.wz').data(data, z => z.id).join('path').attr('class','wz').attr('d', z => path(d3.geoGraticule().extent(z.box).outline()));
  gT.selectAll('text.wzl').data(data, z => z.id).join('text').attr('class','wzl').text(z => '★ ' + z.name).each(function(z){
    const lon = z.box[0][0], lat = z.box[1][1], p = proj([lon, lat]), show = p && front(lon, lat);
    this.style.display = show ? null : 'none';
    if (show) d3.select(this).attr('x', p[0] + 4 * ts).attr('y', p[1] - 5 * ts).style('font-size', 11 * ts + 'px').style('stroke-width', 3 * ts + 'px');
  });
}
// 밀도 히트맵: 보이는 이벤트를 심각도 가중치로 커널 밀도 추정 → 등치선. 회전 중에는 120ms마다 한 번만 계산
let heatT = 0, heatQ = 0;
function drawHeat(){
  if (!st.ovl.heat || !proj || !W){ gHeat.selectAll('*').remove(); return; }
  const now = performance.now();
  if (now - heatT < 120){ clearTimeout(heatQ); heatQ = setTimeout(drawHeat, 130); return; }
  heatT = now;
  const pts = [];
  for (const e of vis()) if (front(e.lon, e.lat)){ const p = proj([e.lon, e.lat]); if (p) pts.push([p[0], p[1], W8[e.sev]]); }
  const bw = clamp(Math.min(W, H) / (is3d() ? 30 : 26) * (is3d() ? Math.sqrt(g3) : 1), 10, 44);
  const cs = d3.contourDensity().x(p => p[0]).y(p => p[1]).weight(p => p[2]).size([W, H]).bandwidth(bw).cellSize(4).thresholds(9)(pts);
  const mx = d3.max(cs, c => c.value) || 1, color = d3.scaleSequential(d3.interpolateYlOrRd).domain([0, mx]);
  gHeat.selectAll('path').data(cs.slice(1)).join('path').attr('d', d3.geoPath()).attr('fill', c => color(c.value)).attr('fill-opacity', (c, i) => Math.min(.75, .18 + .07 * i));
}
function drawEv(){
  const d = vis().sort((a, b) => a.sev - b.sev);
  const sel = gE.selectAll('g.e').data(d, e => e.id);
  sel.exit().remove();
  sel.enter().append('g').attr('class','e').each(function(e){
    const g = d3.select(this), c = col(e.cat), r = [0,3,4.2,5.6,7.4][e.sev];
    if (e.sev >= 4) g.append('circle').attr('class','ring').attr('stroke', c).attr('data-r', r);
    g.append('circle').attr('class','ev').attr('fill', c).attr('data-r', r).attr('fill-opacity', e.sev >= 3 ? 1 : e.sev === 1 ? .62 : .82)
      .on('mousemove', ev => showTip(ev, `${icon(CAT[e.cat][1], c)} <b>${esc(e.title)}</b><br>${esc(e.place || e.country)} · ${ago(e.t)}`))
      .on('mouseleave', hideTip).on('click', ev => { ev.stopPropagation(); select(e.id, false); });
  });
  gE.selectAll('g.e').order();
  placeEv(); drawHeat();
}
function placeEv(){
  const rs = rScale();
  gE.selectAll('g.e').each(function(e){
    const p = front(e.lon, e.lat) && proj([e.lon, e.lat]);
    if (!p){ this.style.display = 'none'; return; }
    this.style.display = null;
    for (const c of this.children){ c.setAttribute('cx', p[0]); c.setAttribute('cy', p[1]); c.setAttribute('r', c.dataset.r * rs); }
    this.lastChild.classList.toggle('sel', e.id === st.sel);
  });
}
const tip = $('tip'), hideTip = () => tip.style.display = 'none';
const showTip = (ev, html) => { const b = $('mapbox').getBoundingClientRect(); tip.innerHTML = html; tip.style.display = 'block'; tip.style.left = Math.min(ev.clientX - b.left + 12, b.width - 270) + 'px'; tip.style.top = (ev.clientY - b.top + 12) + 'px'; };

// 2D: 확대·이동 / 3D: 끌어서 회전, 휠 확대
let lastT = null, lastInteract = 0;
const z2 = d3.zoom().scaleExtent([1, 14]).on('zoom', ev => { if (!proj) return; K = ev.transform.k; root.attr('transform', ev.transform); placeEv(); drawHot(); drawWatch(); hideTip(); });
const z3 = d3.zoom().scaleExtent([.6, 8]).on('zoom', ev => {
  const t = ev.transform;
  if (ev.sourceEvent && lastT && ev.sourceEvent.type !== 'wheel'){ const k = .25 / g3; rot = [rot[0] + (t.x - lastT.x) * k, clamp(rot[1] - (t.y - lastT.y) * k, -85, 85)]; }
  if (ev.sourceEvent) lastInteract = Date.now();
  g3 = t.k; lastT = t; makeProj(); redraw(); hideTip();
});
let t2 = d3.zoomIdentity;
function setView(v){
  if (v === PREF.view && proj) return;
  if (proj && !is3d()) t2 = d3.zoomTransform(svg.node());
  PREF.view = v; savePref();
  document.querySelectorAll('.view button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v));
  $('bSpin').hidden = v !== '3d';
  $('mapbox').classList.toggle('is3d', v === '3d');
  svg.on('.zoom', null);
  makeProj();
  if (v === '3d'){ root.attr('transform', null); K = 1; lastT = null; svg.call(z3); svg.call(z3.transform, d3.zoomIdentity.scale(g3)); }
  else { svg.call(z2); svg.call(z2.transform, t2); K = t2.k; }
  svg.on('dblclick.zoom', null);
  makeProj(); redraw();
}
function fit(){ const b = $('mapbox'); W = b.clientWidth; H = b.clientHeight; if (!W || !H) return; svg.attr('viewBox', `0 0 ${W} ${H}`); z2.extent([[0,0],[W,H]]).translateExtent([[-W*.2,-H*.2],[W*1.2,H*1.2]]); makeProj(); redraw(); }
function fly3(lon, lat, scale){
  const r0 = rot.slice(), g0 = g3, r1 = [-lon, -lat], dl = ((r1[0] - r0[0] + 540) % 360) - 180;
  svg.transition().duration(900).tween('fly', () => t => { rot = [r0[0] + dl * t, r0[1] + (r1[1] - r0[1]) * t]; g3 = g0 + (scale - g0) * t; makeProj(); redraw(); })
    .on('end', () => { lastT = null; svg.call(z3.transform, d3.zoomIdentity.scale(g3)); });
  lastInteract = Date.now();
}
function goBox(box){
  const [[x0,y0],[x1,y1]] = box;
  if (is3d()){ const span = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0) * 1.4); fly3((x0 + x1) / 2, (y0 + y1) / 2, clamp(150 / span, .9, 7)); return; }
  const a = proj([x0, y1]), b = proj([x1, y0]), k2 = Math.min(14, .9 / Math.max((b[0] - a[0]) / W, (b[1] - a[1]) / H));
  svg.transition().duration(750).call(z2.transform, d3.zoomIdentity.translate(W/2, H/2).scale(k2).translate(-(a[0] + b[0]) / 2, -(a[1] + b[1]) / 2));
}
const goReg = k => goBox(REG[k]);
function flyTo(lon, lat){
  if (is3d()) return fly3(lon, lat, Math.max(g3, 2.6));
  const [px, py] = proj([lon, lat]), k = Math.max(K, 4);
  svg.transition().duration(700).call(z2.transform, d3.zoomIdentity.translate(W/2, H/2).scale(k).translate(-px, -py));
}
$('zi').onclick = () => svg.transition().call((is3d() ? z3 : z2).scaleBy, 1.6);
$('zo').onclick = () => svg.transition().call((is3d() ? z3 : z2).scaleBy, 1 / 1.6);
$('zr').onclick = () => is3d() ? fly3(127, 28, 1) : goReg('전체');
svg.on('click', () => { $('card').classList.remove('on'); st.sel = null; renderList(); placeEv(); });
// 자동 회전
d3.timer((() => { let prev = 0; return el => { const dt = el - prev; prev = el;
  if (is3d() && PREF.spin && !st.dragging && Date.now() - lastInteract > 4000 && !document.hidden){ rot = [rot[0] + dt * .004, rot[1]]; makeProj(); redraw(); }
}; })());

/* ================= 상세 카드 ================= */
// 선택한 이벤트 주변 500km 안의 다른 이벤트 (보이는 조건 기준, 가까운 순)
function nearby(e, km = 500){
  return vis().filter(x => x.id !== e.id).map(x => [x, d3.geoDistance([e.lon, e.lat], [x.lon, x.lat]) * 6371]).filter(x => x[1] <= km).sort((a, b) => a[1] - b[1]);
}
function nearHtml(e){
  const n = nearby(e);
  if (!n.length) return `<p class="near none">주변 500km 이내에 다른 이벤트가 없습니다</p>`;
  return `<div class="near"><b>주변 500km 이내 이벤트</b> <span class="num">${n.length}건</span><ul>${n.slice(0, 5).map(([x, d]) => `<li data-near="${esc(x.id)}">${icon(CAT[x.cat][1], col(x.cat))}<span>${esc(x.title)}</span><span class="s s${x.sev}">${SEV[x.sev]}</span><span class="num">${Math.round(d)}km</span></li>`).join('')}</ul></div>`;
}
function select(id, fly){
  const e = EV.find(x => x.id === String(id)); if (!e) return;
  st.sel = e.id; const c = col(e.cat), card = $('card');
  card.style.borderLeftColor = c;
  card.innerHTML = `<button class="x" aria-label="닫기">${icon('i-close')}</button><div class="meta">${icon(CAT[e.cat][1], c)}<span style="color:${c}">${esc(CAT[e.cat][0])}</span><span class="s s${e.sev}">${SEV[e.sev]}</span><span>${esc(ago(e.t))}</span>${e.src ? `<span>출처 ${esc(e.src)}</span>` : ''}${inWatch(e) ? '<span style="color:var(--cyan)">★ 관심 지역</span>' : ''}</div><h3>${esc(e.title)}</h3><div class="meta"><span>${esc(e.place)}</span>${e.country ? `<span>${esc(e.country)}</span>` : ''}<span class="num">${e.lat.toFixed(2)}, ${e.lon.toFixed(2)}</span></div>${e.desc ? `<p>${esc(e.desc)}</p>` : ''}<div class="meta" style="margin-top:8px"><span>${esc(kst(e.t))} KST</span>${e.url ? `<a href="${esc(e.url)}" target="_blank" rel="noopener">원문 보기 ↗</a>` : ''}<button class="mini" data-share>${icon('i-link')}이 이벤트 링크 복사</button></div>${nearHtml(e)}<div class="wx" id="wx"><div class="h">${icon('i-wx')}<span>현장 날씨</span></div><p class="note">불러오는 중…</p></div>`;
  loadWx(e);
  card.classList.add('on');
  card.querySelectorAll('[data-near]').forEach(li => li.onclick = ev => { ev.stopPropagation(); select(li.dataset.near, true); });
  card.querySelector('[data-share]').onclick = async ev => { ev.stopPropagation(); toastInfo('이 이벤트 링크 복사', (await copy(shareUrl(e.id))) ? '이벤트 링크를 복사했습니다.' : shareUrl(e.id)); };
  card.querySelector('.x').onclick = ev => { ev.stopPropagation(); card.classList.remove('on'); st.sel = null; renderList(); placeEv(); };
  if (fly) flyTo(e.lon, e.lat);
  renderList(); placeEv();
}

/* ================= 패널 내용 ================= */
$('regs').innerHTML = Object.keys(REG).map(k => `<button data-k="${k}">${k}</button>`).join('');
$('regs').onclick = e => { const k = e.target.dataset.k; if (k) goReg(k); };
const OV = [['hot','분쟁 핫스팟','i-conflict'],['sanc','국제 제재 대상국','i-layers'],['night','주야 경계선','i-drought'],['watch','관심 지역 표시','i-bell'],['heat','밀도 히트맵','i-heat']];
const toggleOvl = k => { st.ovl[k] = !st.ovl[k]; renderOvl(); if (k === 'sanc') gL.selectAll('path').classed('sanc', d => st.ovl.sanc && SANC.has(d.id)); redraw(); renderRails(); };
function renderOvl(){ $('ovl').innerHTML = OV.map(o => `<button class="lay" data-o="${o[0]}" aria-pressed="${st.ovl[o[0]]}">${icon(o[2])}${o[1]}</button>`).join(''); }
$('ovl').onclick = e => { const b = e.target.closest('.lay'); if (b) toggleOvl(b.dataset.o); };
$('lays').onclick = e => { const b = e.target.closest('.lay'); if (!b) return; toggleLayer(b.dataset.c); };
$('allOn').onclick = () => { st.on = st.on.size === Object.keys(CAT).length ? new Set() : new Set(Object.keys(CAT)); render(); };
const toggleLayer = k => { st.on.has(k) ? st.on.delete(k) : st.on.add(k); render(); };
const setRange = r => { st.range = r; document.querySelectorAll('.top .seg:not(.view) button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.r === r)); stopReplay(); render(); };
document.querySelector('.top .seg:not(.view)').onclick = e => { const r = e.target.closest('button')?.dataset.r; if (r) setRange(+r); };
document.querySelector('.view').onclick = e => { const v = e.target.closest('button')?.dataset.v; if (v) setView(v); };
const setSev = v => { st.minSev = v; document.querySelectorAll('.sev button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.s === v)); renderList(); };
document.querySelector('.sev').onclick = e => { const v = e.target.closest('button')?.dataset.s; if (v) setSev(+v); };
$('q').oninput = e => { st.q = e.target.value; renderList(); };
$('list').onclick = e => { const li = e.target.closest('li[data-id]'); if (li) select(li.dataset.id, true); };
$('watchOnly').checked = PREF.watchOnly;
$('watchOnly').onchange = e => { PREF.watchOnly = e.target.checked; savePref(); renderList(); };
const liveLabel = () => { $('live').setAttribute('aria-pressed', st.live); $('live').textContent = st.live ? (MODE === 'live' ? '● 자동 갱신' : '● 실시간 수신') : '❚❚ 갱신 일시정지'; };
$('live').onclick = () => { st.live = !st.live; liveLabel(); if (st.live && MODE === 'live') loadEvents(); };
const setSpin = v => { PREF.spin = v; savePref(); $('bSpin').setAttribute('aria-pressed', v); lastInteract = 0; };
$('bSpin').onclick = () => setSpin(!PREF.spin);

function renderLayers(){
  const all = EV.filter(e => e.t >= Date.now() - st.range * 864e5);
  $('lays').innerHTML = Object.entries(CAT).map(([k, [n, ic]]) => `<button class="lay" data-c="${k}" aria-pressed="${st.on.has(k)}">${icon(ic, col(k))}${n}<span class="c num">${all.filter(e => e.cat === k).length}</span></button>`).join('');
}
function renderList(fresh){
  const rows = feedRows(); $('fc').textContent = `· ${rows.length}건`;
  $('list').innerHTML = rows.length ? rows.slice(0, 250).map(e => `<li data-id="${esc(e.id)}" class="${e.id === st.sel ? 'sel' : ''}${fresh && fresh.has(e.id) ? ' new' : ''}"><span class="ico">${icon(CAT[e.cat][1], col(e.cat))}</span><span class="t">${inWatch(e) ? '<span style="color:var(--cyan)">★</span> ' : ''}${esc(e.title)}</span><span class="s s${e.sev}">${SEV[e.sev]}</span><span class="w">${esc(e.place || e.country)} · ${ago(e.t)}${e.src ? ' · ' + esc(e.src) : ''}</span></li>`).join('')
    : `<li class="empty">${PREF.watchOnly ? '관심 지역 안에 조건에 맞는 이벤트가 없습니다.' : '조건에 맞는 이벤트가 없습니다. 레이어나 검색어를 바꿔 보세요.'}</li>`;
}
const realC = c => c && c !== '미상';
function renderStats(){
  const v = vis(), now = tEnd();
  $('kT').textContent = v.length; $('kS').textContent = v.filter(e => e.sev === 4).length;
  $('kC').textContent = new Set(v.map(e => e.country).filter(realC)).size; $('kH').textContent = v.filter(e => e.t > now - 36e5).length;
  $('gti').textContent = Math.min(100, Math.round(v.reduce((a, e) => a + W8[e.sev], 0) / (st.range * 6) + HS.reduce((a, h) => a + h[3], 0) * .8)) + ' / 100';
  const cc = Object.keys(CAT).map(k => [k, v.filter(e => e.cat === k).length]).filter(x => x[1]).sort((a, b) => b[1] - a[1]), mx = cc[0]?.[1] || 1;
  $('cats').innerHTML = cc.map(([k, n]) => `<div class="row"><span>${icon(CAT[k][1], col(k))}${CAT[k][0]}</span><span class="tr"><i style="width:${n / mx * 100}%;background:${col(k)}"></i></span><span class="num">${n}</span></div>`).join('') || '<p class="sub">데이터 없음</p>';
  const by = {}; v.forEach(e => { if (realC(e.country)) by[e.country] = (by[e.country] || 0) + W8[e.sev]; });
  const top = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 8), m2 = top[0]?.[1] || 1;
  $('cii').innerHTML = top.map(([c, n]) => `<div class="row"><span title="${esc(c)}">${esc(c)}</span><span class="tr"><i style="width:${n / m2 * 100}%;background:linear-gradient(90deg,#ff9a3c,var(--red))"></i></span><span class="num">${n}</span></div>`).join('') || '<p class="sub">국가 정보가 있는 이벤트가 없습니다</p>';
  drawTL();
}

/* ================= 시간대별 차트 + 재생 ================= */
const tl = $('tl');
function drawTL(){
  const w = tl.clientWidth, h = tl.clientHeight; if (!w || !h) return;
  const nb = st.range === 1 ? 24 : st.range === 7 ? 28 : 30, span = st.range * 864e5, t0 = Date.now() - span, bw = span / nb, b = Array.from({length:nb}, () => [0, 0]);
  EV.forEach(e => { if (!st.on.has(e.cat)) return; const i = Math.min(nb - 1, Math.floor((e.t - t0) / bw)); if (i >= 0){ b[i][0]++; if (e.sev >= 3) b[i][1]++; } });
  const mx = Math.max(1, ...b.map(x => x[0])), pl = 26, pb = 20, cw = (w - pl) / nb, y = n => (h - pb) - n / mx * (h - pb - 8);
  let o = `<line x1="${pl}" x2="${w}" y1="${h - pb}" y2="${h - pb}" stroke="var(--line)"/><text class="ax" x="0" y="12">${mx}</text><text class="ax" x="0" y="${h - pb}">0</text>`;
  const cut = st.replay ? (st.replay - t0) / span : 2;
  b.forEach((x, i) => { const X = pl + i * cw + 1, bw2 = Math.max(1, cw - 2), op = (i + .5) / nb <= cut ? 1 : .25; o += `<rect x="${X}" y="${y(x[0])}" width="${bw2}" height="${h - pb - y(x[0])}" fill="var(--cyan)" opacity="${.45 * op}"/><rect x="${X}" y="${y(x[1])}" width="${bw2}" height="${h - pb - y(x[1])}" fill="var(--red)" opacity="${op}"/>`; });
  if (st.replay){ const X = pl + (w - pl) * clamp(cut, 0, 1); o += `<line x1="${X}" x2="${X}" y1="0" y2="${h - pb}" stroke="var(--amber)" stroke-width="2"/>`; }
  const lab = st.range === 1 ? ['24시간 전','12시간 전','현재'] : [`${st.range}일 전`, `${Math.round(st.range / 2)}일 전`, '현재'];
  o += `<text class="ax" x="${pl}" y="${h - 4}">${lab[0]}</text>` + (w > 320 ? `<text class="ax" x="${pl + (w - pl) / 2}" y="${h - 4}" text-anchor="middle">${lab[1]}</text>` : '') + `<text class="ax" x="${w}" y="${h - 4}" text-anchor="end">${lab[2]}</text>`;
  tl.innerHTML = o;
}
const roT = new ResizeObserver(() => { drawTL(); drawHist(); }); roT.observe(tl); roT.observe($('hist'));
let playing = null;
function setReplay(t){
  st.replay = t; $('replayBar').hidden = t == null;
  if (t != null) $('replayTime').textContent = '재생 중 · ' + kst(t) + ' KST';
  drawEv(); renderStats();
}
function stopReplay(){ if (playing){ cancelAnimationFrame(playing.raf); playing = null; } $('replay').innerHTML = icon('i-play') + '재생'; if (st.replay != null){ setReplay(null); renderList(); } }
function playReplay(){
  if (playing) return stopReplay();
  const span = st.range * 864e5, start = Date.now() - span, dur = 20000, t0 = performance.now();
  $('replay').innerHTML = icon('i-pause') + '멈춤';
  let lastDraw = 0;
  const step = now => { const p = (now - t0) / dur; if (p >= 1){ stopReplay(); return; }
    if (now - lastDraw > 90){ lastDraw = now; setReplay(start + span * p); }
    playing.raf = requestAnimationFrame(step); };
  playing = {raf:requestAnimationFrame(step)};
}
$('replay').onclick = playReplay;
$('replayStop').onclick = stopReplay;
// 차트를 끌어서 특정 시점까지 보기
d3.select('#tlFig').on('pointerdown pointermove', ev => {
  if (ev.type === 'pointermove' && !ev.buttons) return;
  if (playing){ cancelAnimationFrame(playing.raf); playing = null; $('replay').innerHTML = icon('i-play') + '재생'; }
  const r = tl.getBoundingClientRect(), p = clamp((ev.clientX - r.left - 26) / (r.width - 26), 0, 1), span = st.range * 864e5;
  setReplay(p > .995 ? null : Date.now() - span + span * p); if (p > .995) renderList();
});

/* ================= 일별 누적 기록 ================= */
let HIST = [];
const hist = $('hist');
function drawHist(){
  const w = hist.clientWidth, h = hist.clientHeight; if (!w || !h) return;
  const d = HIST.slice(-90);
  if (d.length < 2){ hist.innerHTML = `<text class="ax" x="0" y="20">${MODE === 'live' ? `기록이 쌓이는 중입니다 (${d.length}일)` : '수집 서버에 연결되면 표시됩니다'}</text>`; return; }
  const mx = Math.max(1, ...d.map(x => x.total)), pl = 30, pb = 20, x = i => pl + i / (d.length - 1) * (w - pl - 4), y = n => (h - pb) - n / mx * (h - pb - 8), bw = Math.max(1, (w - pl) / d.length - 1);
  let o = `<line x1="${pl}" x2="${w}" y1="${h - pb}" y2="${h - pb}" stroke="var(--line)"/><text class="ax" x="0" y="12">${mx}</text>`;
  d.forEach((v, i) => { const s = (v.sev?.[3] || 0) + (v.sev?.[4] || 0); if (s) o += `<rect x="${x(i) - bw / 2}" y="${y(s)}" width="${bw}" height="${h - pb - y(s)}" fill="var(--red)" opacity=".8"/>`; });
  o += `<path d="${d.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ',' + y(v.total).toFixed(1)).join('')}" fill="none" stroke="var(--cyan)" stroke-width="2"/>`;
  o += `<text class="ax" x="${pl}" y="${h - 4}">${d[0].day.slice(5)}</text><text class="ax" x="${w}" y="${h - 4}" text-anchor="end">${d[d.length - 1].day.slice(5)}</text>`;
  hist.innerHTML = o;
}
async function loadHist(){ try { const r = await fetch('/api/history', {cache:'no-store'}); if (!r.ok) throw 0; const j = await r.json(); HIST = Array.isArray(j.days) ? j.days : []; $('histSub').textContent = `자동 수집기가 쌓은 날짜별 건수 · ${HIST.length}일 (선 = 전체, 막대 = 경계 이상)`; } catch(_) { HIST = []; } drawHist(); }

/* ================= 관심 지역 + 알림 ================= */
$('wPreset').innerHTML = '<option value="__view">현재 화면 영역</option>' + Object.keys(PRESET).map(k => `<option>${k}</option>`).join('');
function renderWatch(){
  $('watchList').innerHTML = WATCH.length ? WATCH.map(z => `<li class="${z.on ? '' : 'off'}" data-id="${esc(z.id)}"><span class="nm" title="이 지역으로 이동">★ ${esc(z.name)}</span><span class="lv">${SEV[z.min]}+</span><button data-a="tog" title="${z.on ? '알림 끄기' : '알림 켜기'}">${icon('i-bell')}</button><button data-a="del" title="삭제">${icon('i-close')}</button></li>`).join('') : '<li class="off">관심 지역이 없습니다</li>';
}
$('watchList').onclick = e => { const li = e.target.closest('li[data-id]'); if (!li) return; const z = WATCH.find(x => x.id === li.dataset.id); if (!z) return;
  const a = e.target.closest('button')?.dataset.a;
  if (a === 'del') WATCH = WATCH.filter(x => x !== z); else if (a === 'tog') z.on = !z.on; else { goBox(z.box); return; }
  saveWatch(); renderWatch(); drawWatch(); renderList(); };
function viewBox(){
  if (is3d()){ const c = [-rot[0], -rot[1]], s = 60 / g3; return [[c[0] - s, clamp(c[1] - s * .7, -85, 85)], [c[0] + s, clamp(c[1] + s * .7, -85, 85)]]; }
  const t = d3.zoomTransform(svg.node()), a = proj.invert(t.invert([0, 0])), b = proj.invert(t.invert([W, H]));
  if (!a || !b || !isFinite(a[0]) || !isFinite(b[0])) return REG.전체;
  return [[clamp(Math.min(a[0], b[0]), -180, 180), clamp(Math.min(a[1], b[1]), -85, 85)], [clamp(Math.max(a[0], b[0]), -180, 180), clamp(Math.max(a[1], b[1]), -85, 85)]];
}
$('wAdd').onclick = () => { const p = $('wPreset').value, box = p === '__view' ? viewBox() : PRESET[p];
  const name = p === '__view' ? `화면 영역 ${WATCH.length + 1}` : p;
  WATCH.push({id:'w-' + Date.now(), name, box:box.map(c => c.map(v => +v.toFixed(2))), min:+$('wMin').value, on:true});
  saveWatch(); renderWatch(); drawWatch(); renderList(); toastInfo('관심 지역 추가', `${name} · ${SEV[+$('wMin').value]} 이상 새 이벤트를 알려드립니다.`); };
$('wSound').checked = PREF.sound; $('wNotify').checked = PREF.notify;
$('wSound').onchange = e => { PREF.sound = e.target.checked; savePref(); if (PREF.sound) beep(); };
$('wNotify').onchange = async e => { PREF.notify = e.target.checked;
  if (PREF.notify){ try { const p = 'Notification' in window ? await Notification.requestPermission() : 'denied'; if (p !== 'granted'){ PREF.notify = false; e.target.checked = false; toastInfo('브라우저 알림', '이 브라우저에서 알림 권한을 받지 못했습니다. 화면 안 알림은 계속 표시됩니다.'); } } catch(_) { PREF.notify = false; e.target.checked = false; } }
  savePref(); };
let actx = null;
function beep(){ try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); const o = actx.createOscillator(), g = actx.createGain(); o.type = 'sine'; o.frequency.value = 880; g.gain.setValueAtTime(.0001, actx.currentTime); g.gain.exponentialRampToValueAtTime(.2, actx.currentTime + .02); g.gain.exponentialRampToValueAtTime(.0001, actx.currentTime + .35); o.connect(g).connect(actx.destination); o.start(); o.stop(actx.currentTime + .4); } catch(_) {} }
function alertNew(list){
  let watchHits = 0;
  for (const e of list){
    const z = WATCH.find(z => z.on && e.sev >= z.min && inBox(e, z.box));
    if (z){ watchHits++; toast(e, `★ ${z.name}`);
      if (PREF.notify && 'Notification' in window && Notification.permission === 'granted'){ try { new Notification(`[${z.name}] ${SEV[e.sev]} · ${CAT[e.cat][0]}`, {body:`${e.title} — ${e.place || e.country}`, tag:e.id}); } catch(_) {} }
    } else if (nearMe(e)){ watchHits++; toast(e, `📍 내 주변 ${Math.round(meDist(e))}km`);
      if (PREF.notify && 'Notification' in window && Notification.permission === 'granted'){ try { new Notification(`📍 ${Math.round(meDist(e))}km · ${SEV[e.sev]} · ${CAT[e.cat][0]}`, {body:`${e.title} — ${e.place || e.country}`, tag:e.id}); } catch(_) {} }
    } else if (e.sev >= 3 && st.on.has(e.cat) && !PREF.watchOnly) toast(e);
  }
  if (watchHits && PREF.sound) beep();
}

/* ================= 수집 상태 ================= */
function renderSrc(){
  const off = s => /미설정/.test(s.error || '');
  $('srcs').innerHTML = MODE === 'live' ? SRC.map(s => `<li class="${s.ok ? '' : off(s) ? 'off' : 'bad'}"><i></i><span>${esc(s.name)}${s.ok ? (s.note ? `<small>${esc(s.note)}</small>` : '') : `<small>${esc(s.error || '오류')}</small>`}</span><span class="num">${s.ok ? s.count : off(s) ? '꺼짐' : '—'}</span></li>`).join('')
    : `<li class="sim"><i></i><span>${MODE === 'user' ? '사용자 데이터' : '시뮬레이션 샘플'}<small>${MODE === 'user' ? '붙여 넣은 JSON' : '수집 서버(/api) 미연결 또는 수신 실패'}</small></span></li>`;
  $('mode').textContent = MODE === 'live' ? `실데이터 · ${hm(Date.now())} 갱신` : MODE === 'user' ? '사용자 데이터' : '시뮬레이션 샘플 데이터';
}
async function loadStatus(){
  try { const r = await fetch('/api/status', {cache:'no-store'}); if (!r.ok) throw 0; const j = await r.json(), s = j.status;
    $('status').innerHTML = s ? `<span>저장소 <b>${esc(j.storage)}</b></span><span>마지막 수집 <b>${ago(s.lastRun)}</b> (${esc(s.trigger)}, ${Math.round(s.tookMs / 100) / 10}초)</span><span>누적 수집 <b>${s.runs}회</b> · 기록 <b>${s.historyDays}일</b></span><span>뉴스 <b>${s.newsCount}건</b> · 이벤트 <b>${s.eventCount}건</b></span><span>자동 일정: ${j.config.schedules.map(esc).join(' · ')}</span>`
      : `<span>아직 수집 기록이 없습니다.</span>`;
  } catch(_) { $('status').innerHTML = `<span>${MODE === 'live' ? '상태 정보를 불러오지 못했습니다' : '수집 서버에 연결되지 않은 미리보기입니다'}</span>`; }
}
$('bCollect').onclick = async () => {
  const b = $('bCollect'); b.disabled = true; b.innerHTML = icon('i-refresh') + '수집 중…';
  try { const r = await fetch('/api/collect', {method:'POST', headers:{'x-gw-trigger':'button'}}); if (!r.ok) throw 0; const j = await r.json();
    toastInfo('자동 수집', j.skipped ? `최근 4분 안에 이미 수집했습니다 (${ago(j.status.lastRun)}).` : `수집 완료 · 이벤트 ${j.status.eventCount}건, 뉴스 ${j.status.newsCount}건`);
    await loadEvents(); loadStatus(); loadHist(); loadNews();
  } catch(_) { toastInfo('자동 수집', '수집 서버에 연결할 수 없습니다.'); }
  b.disabled = false; b.innerHTML = icon('i-refresh') + '지금 새로 수집';
};

/* ================= 아이콘 레일 (패널을 접었을 때) ================= */
function renderRails(){
  if (!UI.L) $('railL').innerHTML = `<button class="ro" data-open="L" title="왼쪽 패널 펼치기">${icon('i-chev')}</button>` + Object.entries(CAT).map(([k, [n, ic]]) => `<button data-c="${k}" aria-pressed="${st.on.has(k)}" title="${n}" style="--c:${col(k)}">${icon(ic)}</button>`).join('')
    + `<button data-o="heat" aria-pressed="${st.ovl.heat}" title="밀도 히트맵">${icon('i-heat')}</button>`;
  if (!UI.R){ const v = vis(), n = s => v.filter(e => e.sev === s).length;
    $('railR').innerHTML = `<button class="ro" data-open="R" title="오른쪽 패널 펼치기">${icon('i-chev')}</button>`
      + [[4, 'var(--red)'], [3, '#ff9a3c'], [2, '#f7d046']].map(([s, c]) => `<button class="cnt" data-s="${s}" title="${SEV[s]}" style="--c:${c}"><b class="num">${n(s)}</b><small>${SEV[s]}</small></button>`).join('')
      + `<button class="cnt" data-s="1" title="${esc(SEV[1])}+"><b class="num">${v.length}</b><small>${icon('i-list')}</small></button>`
      + `<button data-brief title="상황 브리핑">${icon('i-brief')}</button>`; }
}
$('railL').onclick = e => { const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.open) setPanel('L', true); else if (b.dataset.c) toggleLayer(b.dataset.c); else if (b.dataset.o) { toggleOvl(b.dataset.o); renderRails(); } };
$('railR').onclick = e => { const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.brief != null) return openBrief();
  if (b.dataset.s) setSev(+b.dataset.s);
  setPanel('R', true); };

function render(fresh){ renderLayers(); renderList(fresh); renderStats(); drawEv(); renderRails(); renderMe(); }
const toastBox = $('toast');
function pushToast(d){ toastBox.prepend(d); while (toastBox.children.length > 4) toastBox.lastChild.remove(); setTimeout(() => d.remove(), 8000); }
const toast = (e, tag) => { const d = document.createElement('div'); d.innerHTML = `<b>${tag ? esc(tag) + ' · ' : ''}${SEV[e.sev]} · ${esc(CAT[e.cat][0])}</b>${esc(e.title)} — ${esc(e.place || e.country)}`; d.onclick = () => select(e.id, true); pushToast(d); };
const toastInfo = (t, m) => { const d = document.createElement('div'); d.className = 'info'; d.innerHTML = `<b>${esc(t)}</b>${esc(m)}`; d.onclick = () => d.remove(); pushToast(d); };

/* ================= 실데이터 (/api) ================= */
async function loadEvents(){
  try { const r = await fetch('/api/events', {cache:'no-store'}); if (!r.ok) throw 0; const j = await r.json(); if (!Array.isArray(j.events)) throw 0;
    const first = MODE !== 'live', known = new Set(EV.map(e => e.id)); if (first) gE.selectAll('*').remove();
    EV = j.events.map(norm).filter(e => isFinite(e.lat) && isFinite(e.lon)); MODE = 'live'; SRC = j.sources || [];
    const fresh = new Set(first ? [] : EV.filter(e => !known.has(e.id)).map(e => e.id));
    alertNew(EV.filter(e => fresh.has(e.id)).slice(0, 6));
    render(fresh); renderSrc(); liveLabel(); return true;
  } catch(_) { return false; }
}
const newsLang = () => (window.GW_I18N && window.GW_I18N.lang) || 'ko';
let newsReq = 0;
async function loadNews(){ const my = ++newsReq, lang = newsLang(); try { const r = await fetch('/api/news?lang=' + encodeURIComponent(lang), {cache:'no-store'}); if (my !== newsReq) return true; if (!r.ok) throw 0; const j = await r.json(); if (!Array.isArray(j.items) || !j.items.length) throw 0;
  LAST_NEWS = j.items.map(x => ({title:String(x.title || ''), src:String(x.src || ''), url:safeUrl(x.url), t:+x.t || 0, hot:!!x.hot})); renderTicker(LAST_NEWS); const tl = $('tLang'); tl.hidden = false; tl.textContent = j.localOk === false ? 'GLOBAL' : lang.toUpperCase(); tl.title = j.localOk === false ? '' : lang; return true; } catch(_) { return false; } }
addEventListener('gw-lang', () => { if (MODE !== 'sim') loadNews(); });

/* ================= 뉴스 티커 (왼쪽 → 오른쪽) ================= */
const track = $('ttrack');
function renderTicker(items){ if (!items.length) return; const list = items.slice(0, 40).reverse();
  const one = list.map(x => { const inner = `<span class="sr">${esc(x.src)}</span><b>${esc(x.title)}</b>${x.t ? `<span class="tm">${ago(x.t)}</span>` : ''}`; return x.url ? `<a class="ti${x.hot ? ' hot' : ''}" href="${esc(x.url)}" target="_blank" rel="noopener">${inner}</a>` : `<span class="ti${x.hot ? ' hot' : ''}">${inner}</span>`; }).join('');
  track.innerHTML = one + one.replace(/<a /g, '<a tabindex="-1" aria-hidden="true" ');
  requestAnimationFrame(() => track.style.setProperty('--dur', Math.max(40, track.scrollWidth / 2 / 65) + 's'));
  $('tUpd').textContent = hm(Date.now()); }
$('tpause').onclick = e => { const p = $('ticker').classList.toggle('paused'); e.currentTarget.textContent = p ? '▶' : '❚❚'; e.currentTarget.setAttribute('aria-pressed', p); };
const simNews = () => renderTicker([...EV].sort((a, b) => b.t - a.t).slice(0, 30).map(e => ({title:`[${CAT[e.cat][0]}] ${e.title} — ${e.place}`, src:'샘플', url:'', t:e.t, hot:e.sev >= 3})));

/* ================= 시뮬레이션 (수집 서버가 없을 때) ================= */
function startSim(){
  const P = {eq:[['일본 혼슈 동쪽 해역','Japan',36,142],['인도네시아 술라웨시','Indonesia',-2,121],['칠레 중부 해안','Chile',-30,-71.5],['튀르키예 동부','Turkey',38.5,38.5],['필리핀 민다나오','Philippines',7,126.5],['알래스카 남부','United States of America',58,-152],['대만 화롄','Taiwan',23.9,121.6],['한국 경북 동해안','South Korea',36,129.4]],
  storm:[['필리핀 동부 해상','Philippines',13,128],['오키나와 남쪽 해상','Japan',24,128],['벵골만','India',16,88],['멕시코만','United States of America',25,-90],['제주 남쪽 해상','South Korea',32,126.5]],
  flood:[['방글라데시 실렛','Bangladesh',24.9,91.8],['파키스탄 신드','Pakistan',26.5,68.3],['나이지리아 보르노','Nigeria',11.8,13.1],['브라질 남부','Brazil',-30,-52],['베트남 중부','Vietnam',16,107.5]],
  fire:[['미국 캘리포니아 북부','United States of America',39,-121.5],['호주 뉴사우스웨일스','Australia',-33,150],['캐나다 브리티시컬럼비아','Canada',53,-122],['그리스 아티카','Greece',38.1,23.9],['한국 경북 의성','South Korea',36.35,128.7]],
  volcano:[['에트나 화산','Italy',37.75,15],['킬라우에아 화산','United States of America',19.4,-155.3],['사쿠라지마','Japan',31.58,130.66],['레이캬네스 반도','Iceland',63.9,-22.4]],
  conflict:[['우크라이나 도네츠크 전선','Ukraine',48.3,37.6],['가자지구','Palestine',31.45,34.4],['수단 다르푸르','Sudan',13.6,25.3],['미얀마 샨주','Myanmar',21.5,97.5],['콩고 북키부','Dem. Rep. Congo',-1.4,29.2],['말리 중부','Mali',14.5,-4]],
  attack:[['이란 이스파한','Iran',32.65,51.67],['홍해 남부 해상','Yemen',15,41.5],['키이우','Ukraine',50.45,30.52],['러시아 벨고로드','Russia',50.6,36.6]],
  unrest:[['프랑스 파리','France',48.86,2.35],['케냐 나이로비','Kenya',-1.29,36.82],['방글라데시 다카','Bangladesh',23.8,90.4],['세르비아 베오그라드','Serbia',44.8,20.46]],
  health:[['콩고 킨샤사','Dem. Rep. Congo',-4.3,15.3],['우간다 캄팔라','Uganda',.31,32.58],['수단 포트수단','Sudan',19.6,37.2]],
  cyber:[['미국 버지니아','United States of America',39,-77.5],['독일 프랑크푸르트','Germany',50.1,8.7],['대한민국 서울','South Korea',37.55,126.98]],
  industrial:[['대한민국 울산','South Korea',35.5,129.35],['중국 톈진','China',39.1,117.2],['미국 휴스턴','United States of America',29.7,-95.2]]};
  let s = 20261204; const R = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const T = {eq:() => { const m = 4.2 + R() * 3.4; return [`규모 ${m.toFixed(1)} 지진`, `진원 깊이 ${Math.round(8 + R() * 90)}km.`, m >= 6.5 ? 4 : m >= 5.8 ? 3 : m >= 5 ? 2 : 1]; }, storm:() => { const w = Math.round(18 + R() * 45); return [`열대저기압 최대풍속 ${w}m/s`, '북서진 중.', w >= 44 ? 4 : w >= 33 ? 3 : w >= 25 ? 2 : 1]; },
    flood:() => ['집중호우·하천 범람', '이재민 집계 중.', 1 + Math.floor(R() * 4)], fire:() => ['대형 산불 확산', '위성 열점 탐지 기반.', 1 + Math.floor(R() * 4)], volcano:() => ['화산 활동 경보', '분연 관측.', 1 + Math.floor(R() * 4)],
    conflict:() => ['교전·포격 보고', '현지 보도 기반 집계.', 1 + Math.floor(R() * 4)], attack:() => ['드론·미사일 공격 보고', '피해 규모 교차 검증 중.', 2 + Math.floor(R() * 3)], unrest:() => ['대규모 시위', '일부 지역 교통 통제.', 1 + Math.floor(R() * 3)],
    health:() => ['감염병 집단 발생', '역학조사 진행.', 1 + Math.floor(R() * 4)], cyber:() => ['대규모 서비스 장애', '원인 분석 중.', 1 + Math.floor(R() * 3)], industrial:() => ['산업 시설 화재·폭발', '유해물질 누출 감시.', 1 + Math.floor(R() * 3)]};
  const Wt = {eq:16,storm:7,flood:10,fire:12,volcano:5,conflict:24,attack:12,unrest:9,health:6,cyber:4,industrial:4}, cats = Object.keys(Wt), tot = cats.reduce((a, c) => a + Wt[c], 0);
  const mk = (cat, t) => { const pl = P[cat][Math.floor(R() * P[cat].length)], [ti, de, sv] = T[cat](); return {id:'sim-' + (++uid), cat, sev:sv, lat:pl[2] + (R() - .5) * 1.6, lon:pl[3] + (R() - .5) * 1.6, t, title:ti, place:pl[0], country:pl[1], desc:de + ' (시뮬레이션)', src:'샘플', url:''}; };
  const now = Date.now(); EV = []; for (const c in Wt) for (let i = 0; i < Wt[c] * 3; i++) EV.push(mk(c, now - Math.pow(R(), 1.6) * 30 * 864e5));
  MODE = 'sim'; render(); renderSrc(); liveLabel();
  setInterval(() => { if (!st.live || MODE !== 'sim' || st.replay) return; let r = R() * tot, c = cats[0]; for (const k of cats){ r -= Wt[k]; if (r <= 0){ c = k; break; } }
    const e = mk(c, Date.now()); EV.push(e); if (EV.length > 900) EV.shift(); alertNew([e]); render(new Set([e.id])); }, 9000);
}

/* ================= 내보내기 / 링크 ================= */
function shareUrl(ev){ const u = new URL(location.href.split('?')[0].split('#')[0]); if (ev) u.searchParams.set('ev', ev); if (GW_LANG_Q()) u.searchParams.set('lang', GW_LANG_Q()); u.searchParams.set('view', PREF.view); u.searchParams.set('range', st.range); if (st.on.size < Object.keys(CAT).length) u.searchParams.set('layers', [...st.on].join(',')); if (st.minSev > 1) u.searchParams.set('sev', st.minSev); return u.toString(); }
const GW_LANG_Q = () => (window.GW_I18N && window.GW_I18N.lang !== 'ko') ? window.GW_I18N.lang : '';
async function copy(text){ try { await navigator.clipboard.writeText(text); return true; } catch(_) { return false; } }
function download(name, text, type){ try { const url = URL.createObjectURL(new Blob([text], {type})); const a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000); return true; } catch(_) { return false; } }
async function doExport(kind){
  const rows = feedRows(), stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-'), m = $('xmsg');
  if (kind === 'link'){ m.textContent = (await copy(shareUrl())) ? '링크를 복사했습니다.' : shareUrl(); return; }
  let text, type, name;
  if (kind === 'csv'){ const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    text = '﻿' + ['id,유형,심각도,시각(UTC),위도,경도,제목,장소,국가,출처,링크', ...rows.map(e => [e.id, CAT[e.cat][0], SEV[e.sev], new Date(e.t).toISOString(), e.lat, e.lon, e.title, e.place, e.country, e.src, e.url].map(q).join(','))].join('\r\n');
    type = 'text/csv;charset=utf-8'; name = `global-watch-${stamp}.csv`; }
  else { text = JSON.stringify(rows, null, 1); type = 'application/json'; name = `global-watch-${stamp}.json`; }
  m.textContent = download(name, text, type) ? `${rows.length}건을 ${name}(으)로 저장했습니다.` : ((await copy(text)) ? '다운로드가 막혀 클립보드에 복사했습니다.' : '이 화면에서는 내보내기를 사용할 수 없습니다.');
}

/* ================= 팝오버 / 모달 ================= */
function openPop(btn, pop){ const open = pop.hidden; closePops(); if (!open) return; const r = btn.getBoundingClientRect(); pop.hidden = false; pop.style.top = (r.bottom + 6) + 'px'; pop.style.left = clamp(r.right - pop.offsetWidth, 8, innerWidth - pop.offsetWidth - 8) + 'px'; btn.setAttribute('aria-expanded', 'true'); }
function closePops(){ for (const [b, p] of [['bTheme','popTheme'],['bExport','popExport']]){ $(p).hidden = true; $(b).setAttribute('aria-expanded', 'false'); } }
$('bTheme').onclick = e => { e.stopPropagation(); openPop(e.currentTarget, $('popTheme')); };
$('bExport').onclick = e => { e.stopPropagation(); $('xmsg').textContent = ''; openPop(e.currentTarget, $('popExport')); };
document.addEventListener('click', e => { if (!e.target.closest('.pop')) closePops(); });
$('popTheme').onclick = e => { e.stopPropagation(); const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'palGen'){ setColors(genPalette()); toastInfo('색상 스튜디오', '새 색상 팔레트를 만들었습니다'); return; }
  if (b.id === 'palReset'){ setColors({}); return; }
  if (b.dataset.acc != null){ PREF.accent = b.dataset.acc; savePref(); applySkin(); renderRails(); drawTL(); drawHist(); return; }
  if (b.dataset.skin){ PREF.skin = b.dataset.skin; } if (b.dataset.pal){ PREF.pal = b.dataset.pal; PREF.colors = {}; gE.selectAll('*').remove(); }
  savePref(); applySkin(); render(); };
// 색상 고르기: 고르는 동안(input)은 미리보기, 확정(change)하면 저장
$('popTheme').addEventListener('input', e => { const t = e.target; if (t.type !== 'color') return;
  if (t.id === 'accPick'){ document.body.style.setProperty('--cyan', t.value); t.parentElement.style.setProperty('--c', t.value); return; }
  if (t.dataset.k){ t.previousElementSibling.style.color = t.value; gE.selectAll('g.e').filter(d => d.cat === t.dataset.k).selectAll('circle').attr('fill', function(){ return this.classList.contains('ev') ? t.value : null; }).attr('stroke', function(){ return this.classList.contains('ring') ? t.value : null; }); } });
$('popTheme').addEventListener('change', e => { const t = e.target; if (t.type !== 'color') return;
  if (t.id === 'accPick'){ PREF.accent = t.value; savePref(); applySkin(); renderRails(); return; }
  if (t.dataset.k) setColors({...PREF.colors, [t.dataset.k]: t.value}); });
$('popExport').onclick = e => { const k = e.target.closest('button')?.dataset.x; if (k) doExport(k); };
const SKINS = ['night','day','contrast'];
const cycleSkin = () => { PREF.skin = SKINS[(SKINS.indexOf(PREF.skin) + 1) % 3]; savePref(); applySkin(); toastInfo('화면 테마', {night:'야간 관제',day:'주간',contrast:'고대비'}[PREF.skin]); };
const openModal = id => { $(id).hidden = false; };
const closeModal = id => { $(id).hidden = true; };
document.querySelectorAll('.modal').forEach(m => m.addEventListener('click', e => { if (e.target === m || e.target.closest('[data-close]')) m.hidden = true; }));
$('bHelp').onclick = () => openModal('help');

// 명령 팔레트
let cmdItems = [], cmdSel = 0;
function commands(){
  return [
    ['2D 평면 지도로 보기','i-map',() => setView('2d'),'G'], ['3D 지구본으로 보기','i-globe',() => setView('3d'),'G'],
    [`지구본 자동 회전 ${PREF.spin ? '끄기' : '켜기'}`,'i-spin',() => setSpin(!PREF.spin),'R'],
    ['테마: 야간 관제','i-palette',() => { PREF.skin = 'night'; savePref(); applySkin(); }], ['테마: 주간','i-palette',() => { PREF.skin = 'day'; savePref(); applySkin(); }], ['테마: 고대비','i-palette',() => { PREF.skin = 'contrast'; savePref(); applySkin(); }],
    [`색상: ${PREF.pal === 'std' ? '색각 친화 팔레트로' : '표준 팔레트로'}`,'i-palette',() => { PREF.pal = PREF.pal === 'std' ? 'cb' : 'std'; savePref(); applySkin(); gE.selectAll('*').remove(); render(); }],
    ['관제 모드 시작/종료','i-expand',toggleKiosk,'F'], ['시간 재생','i-play',playReplay,'P'],
    ['상황 브리핑 열기','i-brief',openBrief,'I'], ['밀도 히트맵 켜기/끄기','i-heat',() => toggleOvl('heat'),'H'], ['색상 팔레트 자동 생성','i-wand',() => setColors(genPalette())], ['이벤트 색상 초기화','i-palette',() => setColors({})],
    ['CSV로 내보내기','i-download',() => doExport('csv')], ['JSON으로 내보내기','i-download',() => doExport('json')], ['현재 화면 링크 복사','i-link',() => doExport('link')],
    ['지금 새로 수집','i-refresh',() => $('bCollect').click()], ['단축키 도움말','i-help',() => openModal('help'),'?'],
    ['왼쪽 패널 접기/펼치기','i-layers',() => setPanel('L', !UI.L),'['], ['오른쪽 패널 접기/펼치기','i-list',() => setPanel('R', !UI.R),']'], ['하단 분석 패널 접기/펼치기','i-chart',() => setPanel('B', !UI.B),'B'],
    ['기간: 24시간','i-chart',() => setRange(1),'1'], ['기간: 7일','i-chart',() => setRange(7),'2'], ['기간: 30일','i-chart',() => setRange(30),'3'],
    ['심각도: 경계 이상만','i-bell',() => setSev(3)], ['심각도: 전체','i-bell',() => setSev(1)],
    ...Object.keys(CAT).map(k => [`레이어 ${st.on.has(k) ? '끄기' : '켜기'}: ${CAT[k][0]}`, CAT[k][1], () => toggleLayer(k)]),
  ].map(([label, ic, run, key]) => ({group:'명령', label, ic, run, key}));
}
function cmdSearch(q){
  q = q.trim().toLowerCase();
  const m = s => !q || s.toLowerCase().includes(q);
  const out = [];
  const regions = Object.keys(REG).filter(m).map(k => ({group:'지역', label:k + '(으)로 이동', ic:'i-pin', run:() => goReg(k)}));
  const countries = q.length >= 2 && land ? land.filter(f => m(f.properties.name)).slice(0, 6).map(f => ({group:'국가', label:f.properties.name, ic:'i-pin', run:() => { const c = d3.geoCentroid(f); flyTo(c[0], c[1]); }})) : [];
  const evs = q.length >= 1 ? vis().filter(e => (e.title + e.place + e.country + CAT[e.cat][0]).toLowerCase().includes(q)).sort((a, b) => b.sev - a.sev || b.t - a.t).slice(0, 10).map(e => ({group:'이벤트', label:`${e.title} — ${e.place || e.country}`, ic:CAT[e.cat][1], color:col(e.cat), key:SEV[e.sev], run:() => select(e.id, true)})) : [];
  const cmds = commands().filter(c => m(c.label)).slice(0, q ? 8 : 12);
  // 검색어가 있으면 이벤트·지역·국가를 먼저, 없으면 명령을 먼저
  out.push(...(q ? [...evs, ...regions, ...countries, ...cmds] : [...cmds, ...regions]));
  return out;
}
function renderCmd(){
  let g = '';
  $('cmdlist').innerHTML = cmdItems.map((it, i) => { const head = it.group !== g ? `<li class="grp">${it.group}</li>` : ''; g = it.group;
    return head + `<li role="option" data-i="${i}" aria-selected="${i === cmdSel}">${icon(it.ic, it.color)}<span>${esc(it.label)}</span>${it.key ? `<span class="k">${esc(it.key)}</span>` : ''}</li>`; }).join('') || '<li class="grp">결과가 없습니다</li>';
  $('cmdlist').querySelector('[aria-selected=true]')?.scrollIntoView({block:'nearest'});
}
function openCmd(){ openModal('cmdk'); $('cmdq').value = ''; cmdItems = cmdSearch(''); cmdSel = 0; renderCmd(); setTimeout(() => $('cmdq').focus(), 0); }
const runCmd = i => { const it = cmdItems[i]; if (!it) return; closeModal('cmdk'); it.run(); };
$('bCmd').onclick = openCmd;
$('cmdq').oninput = e => { cmdItems = cmdSearch(e.target.value); cmdSel = 0; renderCmd(); };
$('cmdq').onkeydown = e => { if (e.key === 'ArrowDown'){ cmdSel = Math.min(cmdItems.length - 1, cmdSel + 1); renderCmd(); e.preventDefault(); } else if (e.key === 'ArrowUp'){ cmdSel = Math.max(0, cmdSel - 1); renderCmd(); e.preventDefault(); } else if (e.key === 'Enter'){ runCmd(cmdSel); e.preventDefault(); } };
$('cmdlist').onclick = e => { const li = e.target.closest('li[data-i]'); if (li) runCmd(+li.dataset.i); };

/* ================= 관제 모드 ================= */
let kiosk = null;
function toggleKiosk(){
  if (kiosk){ clearInterval(kiosk.timer); document.body.classList.remove('kiosk'); ['L','R','B'].forEach(k => setPanel(k, kiosk.ui[k])); kiosk = null; try { document.fullscreenElement && document.exitFullscreen(); } catch(_) {} return; }
  kiosk = {ui:{...UI}, i:0};
  document.body.classList.add('kiosk'); setPanel('L', false); setPanel('R', false);
  try { document.documentElement.requestFullscreen?.().catch(() => {}); } catch(_) {}
  const tour = ['전체','동아시아','중동','유럽','아프리카','북미','남미','동남아·대양주'];
  if (is3d()) setSpin(true);
  kiosk.timer = setInterval(() => { kiosk.i = (kiosk.i + 1) % tour.length; goReg(tour[kiosk.i]); }, 15000);
  toastInfo('관제 모드', '15초마다 지역을 순환합니다. Esc 또는 F로 종료');
}
$('bKiosk').onclick = toggleKiosk;

/* ================= 키보드 ================= */
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k'){ e.preventDefault(); $('cmdk').hidden ? openCmd() : closeModal('cmdk'); return; }
  if (e.key === 'Escape'){ if (!$('cmdk').hidden) closeModal('cmdk'); else if (!$('help').hidden) closeModal('help'); else if (!$('brief').hidden) closeModal('brief'); else if (kiosk) toggleKiosk(); else if (st.replay != null) stopReplay(); closePops(); return; }
  if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey || !$('cmdk').hidden) return;
  const act = {'[':() => setPanel('L', !UI.L), ']':() => setPanel('R', !UI.R), b:() => setPanel('B', !UI.B), g:() => setView(is3d() ? '2d' : '3d'), r:() => setSpin(!PREF.spin), '/':openCmd, '?':() => openModal('help'), f:toggleKiosk, t:cycleSkin, p:playReplay, h:() => toggleOvl('heat'), i:openBrief, '1':() => setRange(1), '2':() => setRange(7), '3':() => setRange(30)}[e.key.length === 1 ? e.key.toLowerCase() : e.key];
  if (act){ e.preventDefault(); act(); }
});

/* ================= 사용자 데이터 ================= */
$('load').onclick = () => { try { const a = JSON.parse($('paste').value); if (!Array.isArray(a)) throw 0; const ok = a.filter(x => CAT[x.cat] && isFinite(x.lat) && isFinite(x.lon)).map(norm); if (!ok.length) throw 0;
  EV = ok; MODE = 'user'; st.live = false; liveLabel(); setRange(30); gE.selectAll('*').remove(); render(); renderSrc(); $('msg').textContent = `${ok.length}건 적용됨`; } catch(_) { $('msg').textContent = '형식을 확인하세요: 위 예시와 같은 JSON 배열이어야 합니다.'; } };

/* ================= 상황 브리핑 (자동 요약) ================= */
function openBrief(){
  const v = vis().filter(e => e.sev >= st.minSev), end = tEnd(), span = st.range * 864e5;
  // 직전 같은 길이 기간과 비교 (수집 창 30일 안에서만 가능)
  const prev = st.range < 30 ? EV.filter(e => st.on.has(e.cat) && e.sev >= st.minSev && e.t >= end - 2 * span && e.t < end - span).length : null;
  const diff = prev ? Math.round((v.length - prev) / prev * 100) : null;
  const byC = {}; v.forEach(e => { if (realC(e.country)) byC[e.country] = (byC[e.country] || 0) + W8[e.sev]; });
  const topC = Object.entries(byC).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const byK = {}; v.forEach(e => byK[e.cat] = (byK[e.cat] || 0) + 1);
  const topK = Object.entries(byK).sort((a, b) => b[1] - a[1])[0];
  const topE = v.filter(e => e.sev >= 3).sort((a, b) => b.sev - a.sev || b.t - a.t).slice(0, 6);
  const kpi = (lab, val, cls = '') => `<div class="bk ${cls}"><small>${lab}</small><b class="num">${val}</b></div>`;
  $('briefAt').textContent = `생성 시각 ${kst(Date.now())} KST`;
  $('briefBody').innerHTML = `<div class="bkpi">${kpi('기간', st.range === 1 ? '24시간' : st.range + '일')}${kpi('표시 이벤트', v.length)}${kpi('심각', v.filter(e => e.sev === 4).length, 'red')}${kpi('경계', v.filter(e => e.sev === 3).length, 'amb')}${kpi('영향 국가', new Set(v.map(e => e.country).filter(realC)).size)}${kpi('직전 기간 대비', diff == null ? '—' : (diff > 0 ? '+' : '') + diff + '%', diff > 0 ? 'red' : '')}</div>
  <div class="bgrid">
    <section><h4>주요 심각·경계 이벤트</h4>${topE.length ? `<ol class="blist">${topE.map(e => `<li data-ev="${esc(e.id)}">${icon(CAT[e.cat][1], col(e.cat))}<span><b>${esc(e.title)}</b><small>${esc(e.place || e.country)} · ${ago(e.t)}</small></span><span class="s s${e.sev}">${SEV[e.sev]}</span></li>`).join('')}</ol>` : '<p class="note">해당 없음</p>'}</section>
    <section><h4>피해 집중 국가</h4>${topC.length ? topC.map(([c, n]) => `<div class="row"><span>${esc(c)}</span><span class="tr"><i style="width:${n / topC[0][1] * 100}%;background:linear-gradient(90deg,#ff9a3c,var(--red))"></i></span><span class="num">${n}</span></div>`).join('') : '<p class="note">해당 없음</p>'}
      <h4>최다 발생 유형</h4>${topK ? `<p class="bcat">${icon(CAT[topK[0]][1], col(topK[0]))}${CAT[topK[0]][0]} <span class="num">${topK[1]}건</span></p>` : '<p class="note">해당 없음</p>'}
      <h4>관심 지역 현황</h4>${WATCH.filter(z => z.on).map(z => { const n = v.filter(e => inBox(e, z.box)), s = n.filter(e => e.sev >= z.min).length; return `<div class="wrow"><span>★ ${esc(z.name)}</span><span class="num">${n.length}건</span>${s ? `<span class="s s4">${SEV[z.min]}+ ${s}건</span>` : ''}</div>`; }).join('') || '<p class="note">관심 지역이 없습니다</p>'}
    </section>
  </div>`;
  $('briefBody').querySelectorAll('[data-ev]').forEach(li => li.onclick = () => { closeModal('brief'); select(li.dataset.ev, true); });
  $('briefMsg').textContent = '';
  openModal('brief');
}
$('bBrief').onclick = openBrief;
$('briefCopy').onclick = async () => { const t = $('briefH').innerText + ' · ' + $('briefAt').innerText + '\n\n' + $('briefBody').innerText.replace(/\n{2,}/g, '\n') + '\n\n' + shareUrl();
  $('briefMsg').textContent = (await copy(t)) ? '브리핑을 복사했습니다.' : '복사하지 못했습니다'; };
$('briefPrint').onclick = () => { document.body.classList.add('printing'); window.print(); setTimeout(() => document.body.classList.remove('printing'), 500); };

/* ================= 앱 설치 (PWA) ================= */
let installEv = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEv = e; $('bInstall').hidden = false; });
$('bInstall').onclick = async () => { if (!installEv) return; installEv.prompt(); try { await installEv.userChoice; } catch(_) {} installEv = null; $('bInstall').hidden = true; };
if ('serviceWorker' in navigator && location.protocol === 'https:') addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
addEventListener('offline', () => toastInfo('자동 수집', '오프라인 · 저장된 데이터 표시 중'));

// 공유 링크로 열면 해당 이벤트를 바로 선택 (?ev=...)
function openSharedEvent(){
  let id = null; try { id = new URLSearchParams(location.search).get('ev'); } catch(_) {}
  const e = id && EV.find(x => x.id === id); if (!e) return;
  if (e.t < Date.now() - st.range * 864e5) setRange(30);
  if (!st.on.has(e.cat)){ st.on.add(e.cat); render(); }
  setTimeout(() => select(e.id, true), 300);
}


/* ================= v4: 내 위치 주변 감시 ================= */
// 기준 위치(GPS 또는 지도 중심)와 반경을 정하면 반경 안 이벤트를 요약하고, 새 이벤트를 알린다.
const meDist = e => PREF.me ? d3.geoDistance([PREF.me.lon, PREF.me.lat], [e.lon, e.lat]) * 6371 : Infinity;
const nearMe = e => !!(PREF.me && PREF.me.on && e.sev >= 2 && meDist(e) <= PREF.me.r);
function drawMe(){
  const m = PREF.me, ring = m ? [d3.geoCircle().center([m.lon, m.lat]).radius(m.r / 111.2)()] : [];
  gW.selectAll('path.me-ring').data(ring).join('path').attr('class','me-ring').attr('d', d => path(d));
  const pt = m && proj ? proj([m.lon, m.lat]) : null, show = pt && front(m.lon, m.lat) ? [pt] : [], rs = is3d() ? 1 : 1 / K;
  gT.selectAll('circle.me-halo').data(show).join('circle').attr('class','me-halo').attr('cx', p => p[0]).attr('cy', p => p[1]).attr('r', 6 * rs);
  gT.selectAll('circle.me-dot').data(show).join('circle').attr('class','me-dot').attr('cx', p => p[0]).attr('cy', p => p[1]).attr('r', 5.5 * rs);
}
function renderMe(){
  const m = PREF.me, box = $('meSum'); if (!box) return;
  $('meR').value = String(m?.r || 500); $('meOn').checked = !!m?.on;
  if (!m){ box.innerHTML = '<p class="note">위치를 설정하면 주변 이벤트를 알려드립니다</p>'; return; }
  const list = vis().map(e => [e, meDist(e)]).filter(x => x[1] <= m.r).sort((a, b) => b[0].sev - a[0].sev || a[1] - b[1]);
  const n4 = list.filter(x => x[0].sev === 4).length, n3 = list.filter(x => x[0].sev === 3).length;
  box.innerHTML = `<div class="mesum"><div class="k"><span>${esc(m.label || '내 위치')}</span><span class="num">${m.lat.toFixed(2)}, ${m.lon.toFixed(2)}</span></div>`
    + `<div class="k"><b>${list.length}</b><span>건</span><span class="s s4">심각</span><span class="num">${n4}</span><span class="s s3">경계</span><span class="num">${n3}</span></div>`
    + (list.length ? `<ul>${list.slice(0, 5).map(([e, d]) => `<li data-me="${esc(e.id)}">${icon(CAT[e.cat][1], col(e.cat))}<span class="t">${esc(e.title)}</span><span class="s s${e.sev}">${SEV[e.sev]}</span><span class="d">${Math.round(d)}km</span></li>`).join('')}</ul>` : '<p class="note">반경 안 이벤트가 없습니다</p>') + '</div>';
}
function setMe(lat, lon, label){
  PREF.me = {lat:+lat.toFixed(4), lon:+lon.toFixed(4), r:+$('meR').value || 500, on:PREF.me ? PREF.me.on : true, label};
  savePref(); renderMe(); drawMe(); flyTo(lon, lat);
  toastInfo('내 위치 주변', `${label} · ${PREF.me.r}km`);
}
$('meFind').onclick = () => {
  if (!navigator.geolocation){ toastInfo('내 위치 주변', '위치를 가져오지 못했습니다. 지도 중심으로 설정할 수 있습니다.'); return; }
  $('meFind').disabled = true;
  navigator.geolocation.getCurrentPosition(p => { $('meFind').disabled = false; setMe(p.coords.latitude, p.coords.longitude, '내 위치'); },
    () => { $('meFind').disabled = false; toastInfo('내 위치 주변', '위치를 가져오지 못했습니다. 지도 중심으로 설정할 수 있습니다.'); }, {timeout:10000, maximumAge:600000});
};
$('meCenter').onclick = () => {
  let c;
  if (is3d()) c = [-rot[0], -rot[1]];
  else { const t = d3.zoomTransform(svg.node()); c = proj.invert(t.invert([W / 2, H / 2])); }
  if (!c || !isFinite(c[0])) return;
  setMe(clamp(c[1], -85, 85), ((c[0] + 540) % 360) - 180, '지도 중심');
};
$('meR').onchange = e => { if (!PREF.me) return; PREF.me.r = +e.target.value; savePref(); renderMe(); drawMe(); };
$('meOn').onchange = e => { if (!PREF.me){ e.target.checked = false; toastInfo('내 위치 주변', '위치를 설정하면 주변 이벤트를 알려드립니다'); return; } PREF.me.on = e.target.checked; savePref(); };
$('meSum').onclick = e => { const li = e.target.closest('[data-me]'); if (li) select(li.dataset.me, true); };

/* ================= v4: 현장 날씨 (Open-Meteo, 키 불필요) ================= */
// 산불·폭풍·홍수 대응에 필요한 바람·습도·강수를 보여 주고, 위험 신호를 짚어 준다.
const WX = new Map();
const WMO = c => c === 0 ? '맑음' : c <= 2 ? '구름 조금' : c === 3 ? '흐림' : c <= 48 ? '안개' : c <= 57 ? '이슬비' : c <= 67 ? '비' : c <= 77 ? '눈' : c <= 82 ? '소나기' : c <= 86 ? '눈' : '뇌우';
async function loadWx(e){
  const key = e.lat.toFixed(1) + ',' + e.lon.toFixed(1);
  let w = WX.get(key);
  if (!w || Date.now() - w.at > 15 * 60e3){
    try {
      const u = `https://api.open-meteo.com/v1/forecast?latitude=${e.lat.toFixed(3)}&longitude=${e.lon.toFixed(3)}&current=temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,wind_gusts_10m&daily=precipitation_sum,wind_gusts_10m_max&forecast_days=3&timezone=auto&wind_speed_unit=kmh`;
      const r = await fetch(u); if (!r.ok) throw 0; const j = await r.json(); if (!j.current) throw 0;
      w = {at:Date.now(), c:j.current, gmax:Math.max(...(j.daily?.wind_gusts_10m_max || [0]).map(Number).filter(isFinite)), psum:(j.daily?.precipitation_sum || []).reduce((a, b) => a + (+b || 0), 0)};
      WX.set(key, w);
    } catch(_) { w = null; }
  }
  const box = $('wx'); if (!box || st.sel !== e.id) return;
  const head = `<div class="h">${icon('i-wx')}<span>현장 날씨</span><span class="src">Open-Meteo</span></div>`;
  if (!w){ box.innerHTML = head + '<p class="note">날씨 정보를 불러오지 못했습니다</p>'; return; }
  const c = w.c, n = v => isFinite(+v) ? Math.round(+v) : '–', risk = [];
  if (e.cat === 'fire' && c.relative_humidity_2m < 30 && c.wind_gusts_10m >= 30) risk.push(['', '산불 확산 위험 높음']);
  else if (e.cat === 'fire' && (c.relative_humidity_2m < 40 || c.wind_gusts_10m >= 30)) risk.push(['o', '산불 확산 주의']);
  if (w.psum >= 50) risk.push([w.psum >= 100 ? '' : 'o', '추가 강우 주의']);
  if (w.gmax >= 90) risk.push(['', '강풍 위험']); else if (w.gmax >= 60) risk.push(['o', '강풍 주의']);
  box.innerHTML = head + `<div class="g">`
    + `<div><span>${esc(WMO(+c.weather_code))}</span><b>${n(c.temperature_2m)}°C</b></div>`
    + `<div><span>습도</span><b>${n(c.relative_humidity_2m)}%</b></div>`
    + `<div><span>풍속</span><b>${n(c.wind_speed_10m)}</b><small> km/h</small></div>`
    + `<div><span>돌풍</span><b>${n(c.wind_gusts_10m)}</b><small> km/h</small></div>`
    + `</div><div class="g" style="grid-template-columns:1fr 1fr"><div><span>3일 최대 돌풍</span><b>${n(w.gmax)}</b><small> km/h</small></div><div><span>3일 강수 합계</span><b>${n(w.psum)}</b><small> mm</small></div></div>`
    + (risk.length ? `<div class="risk">${risk.map(([k, t]) => `<span class="${k}">${t}</span>`).join('')}</div>` : '');
}

/* ================= 시작 ================= */
applySkin(); renderOvl(); renderWatch(); renderMe(); setSev(st.minSev);
document.querySelectorAll('.top .seg:not(.view) button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.r === st.range));
$('bSpin').setAttribute('aria-pressed', PREF.spin);
updNight();
setInterval(() => { const d = new Date(); $('cU').textContent = d.toISOString().slice(11, 19); $('cK').textContent = d.toLocaleTimeString('en-GB', {timeZone:'Asia/Seoul', hour12:false}); }, 1000);
setInterval(() => { updNight(); redraw(); if (!st.replay) renderList(); }, 60000);
const b0 = $('mapbox'); W = b0.clientWidth; H = b0.clientHeight; svg.attr('viewBox', `0 0 ${W} ${H}`);
const v0 = PREF.view; PREF.view = v0 === '3d' ? '2d' : '3d'; setView(v0);
fetch('countries-110m.json').then(r => { if (!r.ok) throw 0; return r.json(); }).catch(() => fetch('https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-110m.json').then(r => r.json())).then(w => {
  land = topojson.feature(w, w.objects.countries).features;
  gL.selectAll('path').data(land).join('path').attr('class', d => 'land' + (st.ovl.sanc && SANC.has(d.id) ? ' sanc' : '')).attr('d', path)
    .on('mousemove', (ev, d) => showTip(ev, `${esc(d.properties.name)}${st.ovl.sanc && SANC.has(d.id) ? ' · 국제 제재 대상' : ''}`)).on('mouseleave', hideTip);
}).catch(() => {});
let fq = 0; const roM = new ResizeObserver(() => { cancelAnimationFrame(fq); fq = requestAnimationFrame(fit); }); roM.observe(b0);
svg.on('pointerdown.track', () => { st.dragging = true; lastInteract = Date.now(); }).on('pointerup.track pointerleave.track', () => { st.dragging = false; lastInteract = Date.now(); });
(async () => {
  const live = await loadEvents(); $('loading').remove();
  if (live){ setInterval(() => { if (st.live && MODE === 'live' && !st.replay) loadEvents(); }, 3 * 60e3); loadStatus(); setInterval(loadStatus, 60e3); loadHist(); setInterval(loadHist, 30 * 60e3); }
  else { startSim(); loadStatus(); drawHist(); }
  openSharedEvent();
  const news = await loadNews();
  if (news) setInterval(loadNews, 3 * 60e3); else { simNews(); setInterval(() => { if (MODE === 'sim') simNews(); }, 3 * 60e3); }
})();
}
