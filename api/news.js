// GET /api/news  → 주요 매체 RSS 헤드라인 (3분 캐시)
import { getNews } from '../lib/collector.js';
import { json } from '../lib/util.js';

export async function GET() {
  try {
    return json(await getNews(), 120);
  } catch (e) {
    return json({ error: String(e?.message || e) }, 30, 502);
  }
}
