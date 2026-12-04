// GET /api/status  → 수집기 상태 (마지막 수집, 소스 상태, 저장소, 설정)
import { load, storageKind } from '../lib/store.js';
import { json } from '../lib/util.js';
import { EVENTS_FRESH, MIN_GAP } from '../lib/collector.js';

export async function GET() {
  try {
    const status = await load('status');
    return json({
      status, storage: storageKind(),
      config: {
        acled: !!(process.env.ACLED_EMAIL && process.env.ACLED_PASSWORD),
        gdacsMax: Number(process.env.GDACS_MAX) || 200,
        freshMinutes: EVENTS_FRESH / 60e3, minGapMinutes: MIN_GAP / 60e3,
        schedules: ['GitHub Actions 10분마다', 'Vercel Cron 매일 00:05 UTC', '페이지 방문 시 10분 지난 경우'],
      },
    }, 30);
  } catch (e) {
    return json({ error: String(e?.message || e) }, 0, 500);
  }
}
