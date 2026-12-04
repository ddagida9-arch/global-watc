// GET /api/news?lang=xx  → 선택한 화면 언어의 뉴스 + 전 세계 재난 경보 (CDN 2분 캐시)
// lang이 없으면 기본 피드(연합뉴스·BBC·Al Jazeera·UN·GDACS 등)만 돌려준다.
import { getNews, getLocalNews } from '../lib/collector.js';
import { json } from '../lib/util.js';

export async function GET(req) {
  try {
    const lang = req?.url ? new URL(req.url, 'http://x').searchParams.get('lang') : null;
    return json(lang ? await getLocalNews(lang) : await getNews(), 120);
  } catch (e) {
    return json({ error: String(e?.message || e) }, 30, 502);
  }
}
