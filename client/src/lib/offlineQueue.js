/*
 * Reports saved on the device while offline (US-R5, FR3). Uses IndexedDB so voice notes
 * (Blobs) survive a reload. Each report keeps its device reference, so the server stores it once.
 */
const DB_NAME = 'gelabor';
const STORE = 'outbox';

function open() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB unavailable'));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'deviceRef' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const result = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(result && 'result' in result ? result.result : undefined);
    t.onerror = () => reject(t.error);
  });
}

export const saveOffline = (draft) => tx('readwrite', (s) => s.put({ ...draft, savedAt: Date.now() }));
export const listOffline = () => tx('readonly', (s) => s.getAll()).catch(() => []);
export const removeOffline = (deviceRef) => tx('readwrite', (s) => s.delete(deviceRef));

/** Builds the multipart body for POST /api/reports. */
export function draftToForm(d) {
  const form = new FormData();
  form.set('deviceRef', d.deviceRef);
  form.set('severity', d.severity);
  if (d.payam) form.set('payam', d.payam);
  if (d.placeText) form.set('placeText', d.placeText);
  if (d.description) form.set('description', d.description);
  if (d.gps) {
    form.set('lat', String(d.gps.lat));
    form.set('lng', String(d.gps.lng));
    form.set('accuracy', String(d.gps.accuracy));
  }
  if (d.audio) {
    const ext = (d.audio.type || '').includes('mp4') ? 'm4a' : (d.audio.type || '').includes('ogg') ? 'ogg' : 'webm';
    form.set('audio', d.audio, `voice-note.${ext}`);
    form.set('audioSeconds', String(Math.round(d.audioSeconds || 0)));
  }
  if (d.photo) form.set('photo', d.photo, d.photo.name || 'photo.jpg');
  return form;
}
