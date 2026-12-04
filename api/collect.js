// /api/collect  → 자동 수집 실행.
// - 크론: Authorization: Bearer <CRON_SECRET> 이면 간격 제한 없이 수집
// - 그 밖의 호출(화면의 '지금 수집', GitHub Actions 비밀값 없음): 4분 간격 제한
import { runCollect } from '../lib/collector.js';
import { json } from '../lib/util.js';

async function handle(request) {
  const secret = process.env.CRON_SECRET;
  const auth = request.headers.get('authorization') || '';
  const trusted = !!secret && auth === `Bearer ${secret}`;
  const ua = request.headers.get('user-agent') || '';
  const trigger = trusted ? (ua.includes('vercel-cron') ? 'vercel-cron' : 'scheduler') : (request.headers.get('x-gw-trigger') || 'manual').slice(0, 20);
  try {
    const r = await runCollect({ force: trusted, trigger });
    return json({ skipped: r.skipped, status: r.status }, 0);
  } catch (e) {
    return json({ error: String(e?.message || e) }, 0, 500);
  }
}
export const GET = handle;
export const POST = handle;
