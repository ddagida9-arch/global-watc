// 저장소: BLOB_READ_WRITE_TOKEN이 있으면 Vercel Blob(영구), 없으면 인스턴스 메모리(임시)
const mem = new Map();
const hasBlob = () => !!process.env.BLOB_READ_WRITE_TOKEN;
export const storageKind = () => (hasBlob() ? 'Vercel Blob' : '메모리(임시)');
const path = name => `gw/${name}.json`;

export async function save(name, data) {
  if (!hasBlob()) { mem.set(name, structuredClone(data)); return; }
  const { put } = await import('@vercel/blob');
  await put(path(name), JSON.stringify(data), {
    access: 'public', addRandomSuffix: false, allowOverwrite: true,
    contentType: 'application/json', cacheControlMaxAge: 60,
  });
}

export async function load(name) {
  if (!hasBlob()) return mem.has(name) ? structuredClone(mem.get(name)) : null;
  const { head } = await import('@vercel/blob');
  let meta;
  try { meta = await head(path(name)); } catch (e) {
    if (e?.name === 'BlobNotFoundError' || /not.?found|does not exist/i.test(e?.message || '')) return null;
    throw e;
  }
  const r = await fetch(`${meta.url}?v=${Date.now()}`, { cache: 'no-store' });
  return r.ok ? r.json() : null;
}
