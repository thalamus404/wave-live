/* Entschluesselt die Live-Seite im Browser. Der Schluessel liegt nur auf diesem Geraet (IndexedDB) und wird nie verschickt. */
const WURZEL = new URL('./', self.location.href).href, OFFEN = new Set(['sw.js', 'stand.bin', 'robots.txt']);
const db = () => new Promise((ok, nein) => { const r = indexedDB.open('wave-live', 1); r.onupgradeneeded = () => r.result.createObjectStore('s'); r.onsuccess = () => ok(r.result); r.onerror = () => nein(r.error); });
const lies = async (k) => { const d = await db(); return new Promise((ok, nein) => { const r = d.transaction('s').objectStore('s').get(k); r.onsuccess = () => { ok(r.result); d.close(); }; r.onerror = () => nein(r.error); }); };
async function oeffne(antwort, key) {
  const b = await antwort.arrayBuffer(), klar = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12));
  return new Response(new Blob([klar]).stream().pipeThrough(new DecompressionStream('gzip')));
}
let stand = null;
async function verzeichnis(key, neu) { if (neu || !stand) { const r = await fetch(WURZEL + 'stand.bin', { cache: 'no-store' }); if (!r.ok) throw new Error('stand.bin fehlt'); stand = await (await oeffne(r, key)).json(); } return stand.dateien; }

async function liefere(req, pfad) {
  const seite = req.mode === 'navigate', key = await lies('schluessel').catch(() => null); if (!key) return fetch(req);
  try {
    // Jede Seite und die Frage nach dem Stand holen das neueste Verzeichnis, der Rest gehoert zur offenen Seite
    let d = await verzeichnis(key, seite || pfad === 'live.json'); const name = pfad || 'live.html';
    for (let versuch = 0; versuch < 2; versuch++) {
      if (!d[name]) break; const r = await fetch(WURZEL + 'x/' + d[name][0], { cache: pfad === 'live.json' ? 'no-store' : 'force-cache' });
      if (r.ok) return new Response((await oeffne(r, key)).body, { headers: { 'content-type': d[name][1], 'cache-control': 'no-store' } });
      d = await verzeichnis(key, true);   // zwischendurch neu veroeffentlicht
    }
    return seite ? fetch(req) : new Response('Nicht gefunden', { status: 404 });
  } catch (e) { return seite ? fetch(req) : new Response(String(e), { status: 502 }); }
}
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => { const u = e.request.url.split(/[?#]/)[0]; if (e.request.method !== 'GET' || !u.startsWith(WURZEL)) return; const p = decodeURIComponent(u.slice(WURZEL.length)); if (!OFFEN.has(p) && !p.startsWith('x/')) e.respondWith(liefere(e.request, p)); });
