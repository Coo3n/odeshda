// Service layer for the fitting mirror. Mirrors src/services/api.ts in the product codebase:
// one module, one USE_MOCK_API switch, five endpoints plus the two sockets.
(function () {
  const USE_MOCK_API = true;
  const API_BASE = 'http://localhost:8000';
  const WS_GARMENTS = 'ws://localhost:8000/ws/garments';
  const WS_POSE = 'ws://localhost:8000/ws/pose';

  const wait = ms => new Promise(r => setTimeout(r, ms));
  const form = entries => { const f = new FormData(); entries.forEach(([k, v]) => { if (v) f.append(k, v); }); return f; };
  const post = (path, body, json) => fetch(API_BASE + path, {
    method: 'POST', credentials: 'include', body: json ? JSON.stringify(body) : body,
    headers: json ? { 'Content-Type': 'application/json' } : undefined,
  }).then(r => { if (!r.ok) throw new Error(path + ' ' + r.status); return r.json(); });

  function guessCategory(name) {
    const n = (name || '').toLowerCase();
    if (/(pant|trouser|jean|denim|skirt|short|legging|chino)/.test(n)) return 'bottoms';
    if (/(coat|jacket|blazer|parka|trench|cardigan|gilet)/.test(n)) return 'outerwear';
    return 'tops';
  }

  // Mock-only: average the photo's colour (ignoring a white backdrop) so the placeholder mannequin can wear it.
  function sampleColor(url) {
    return new Promise(resolve => {
      const img = new Image();
      img.onerror = () => resolve('#9C958B');
      img.onload = () => {
        try {
          const c = document.createElement('canvas'); c.width = c.height = 24;
          const x = c.getContext('2d'); x.drawImage(img, 0, 0, 24, 24);
          const d = x.getImageData(0, 0, 24, 24).data;
          let r = 0, g = 0, b = 0, n = 0, R = 0, G = 0, B = 0, N = 0;
          for (let i = 0; i < d.length; i += 4) {
            if (d[i + 3] < 128) continue;
            R += d[i]; G += d[i + 1]; B += d[i + 2]; N++;
            if (d[i] > 232 && d[i + 1] > 232 && d[i + 2] > 232) continue;
            r += d[i]; g += d[i + 1]; b += d[i + 2]; n++;
          }
          if (!n) { r = R; g = G; b = B; n = N || 1; }
          resolve('rgb(' + Math.round(r / n) + ',' + Math.round(g / n) + ',' + Math.round(b / n) + ')');
        } catch (e) { resolve('#9C958B'); }
      };
      img.src = url;
    });
  }

  // Auth0 Universal Login: sign-in and sign-up are one hosted flow, so there is no credentials form in the product.
  // Real mode should call auth0.loginWithRedirect() and resolve with the session once the callback lands.
  async function auth() {
    if (USE_MOCK_API) { await wait(900); return { token: 'demo', email: 'you@studio.local' }; }
    return post('/auth/session', {}, true);
  }

  // face: { front, left, right } as File objects
  async function uploadFaceAngles(face) {
    if (USE_MOCK_API) { await wait(2600); return { ok: true }; }
    return post('/avatar/face', form([['front', face.front], ['left', face.left], ['right', face.right]]));
  }

  async function uploadBodyPhoto(file) {
    if (USE_MOCK_API) { await wait(2400); return { avatarUrl: '/avatars/demo.glb' }; }
    return post('/avatar/body', form([['photo', file]]));
  }

  // items: [{ id, file, name, previewUrl }]. onReady(id, garment) fires once per item as the queue drains.
  function batchUploadClothes(items, onReady) {
    if (USE_MOCK_API) {
      const timers = items.map((it, i) => setTimeout(async () => {
        onReady(it.id, { src: it.previewUrl, color: await sampleColor(it.previewUrl), category: guessCategory(it.name) });
      }, 4000 + i * 1100));
      return () => timers.forEach(clearTimeout);
    }
    const ws = new WebSocket(WS_GARMENTS);
    ws.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.type === 'garment_ready') onReady(m.clientId, { src: m.cutoutUrl, meshUrl: m.meshUrl, category: m.category, color: m.color });
    };
    post('/garments/batch', form(items.map(it => ['files', it.file]).concat([['clientIds', items.map(it => it.id).join(',')]])));
    return () => ws.close();
  }

  async function equipGarment(garmentId, on) {
    if (USE_MOCK_API) { await wait(850); return { ok: true }; }
    return post('/avatar/equip', { garmentId, on }, true);
  }

  // Emits pose frames while Live movement is on. The mock is a slow idle sway, not real tracking.
  function subscribeLivePose(onPose) {
    if (USE_MOCK_API) {
      const t0 = performance.now();
      const id = setInterval(() => {
        const t = (performance.now() - t0) / 1000;
        onPose({ lean: 0.05 * Math.sin(t * 0.9), twist: 0.14 * Math.sin(t * 0.5), armL: 0.32 + 0.3 * Math.sin(t * 1.1), armR: 0.24 + 0.24 * Math.sin(t * 0.8 + 1), head: 0.07 * Math.sin(t * 1.3) });
      }, 66);
      return () => clearInterval(id);
    }
    const ws = new WebSocket(WS_POSE);
    ws.onmessage = e => onPose(JSON.parse(e.data));
    return () => ws.close();
  }

  window.SupergeilAPI = { USE_MOCK_API, API_BASE, auth, uploadFaceAngles, uploadBodyPhoto, batchUploadClothes, equipGarment, subscribeLivePose, guessCategory };
})();
