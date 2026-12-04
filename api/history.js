// GET /api/history  → 일별 발생 집계 (수집할수록 최대 400일까지 쌓임)
import { load } from '../lib/store.js';
import { json } from '../lib/util.js';

export async function GET() {
  try {
    const h = await load('history');
    const days = h ? Object.entries(h.days).map(([day, v]) => ({ day, ...v })) : [];
    return json({ updated: h?.updated || null, days }, 300);
  } catch (e) {
    return json({ error: String(e?.message || e) }, 0, 500);
  }
}
