// GET /api/events  → 최근 30일 재난·분쟁 이벤트 (저장된 스냅샷, 10분보다 오래되면 새로 수집)
import { getEvents } from '../lib/collector.js';
import { json } from '../lib/util.js';
import { storageKind } from '../lib/store.js';

export async function GET() {
  try {
    const data = await getEvents();
    if (!data || data.sources.every(x => !x.ok)) return json({ error: 'all sources failed', sources: data?.sources || [] }, 30, 502);
    return json({ ...data, storage: storageKind(), age: Date.now() - data.updated }, 120);
  } catch (e) {
    return json({ error: String(e?.message || e) }, 30, 502);
  }
}
