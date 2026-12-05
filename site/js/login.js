/* MADD-Q · pantalla de acceso.
   La app vive cifrada (AES-256-GCM) en app.enc. La llave la entrega el servidor de acceso sólo si el usuario
   y la contraseña son válidos; el repositorio no contiene la llave, ni contraseñas, ni hashes. */
(function () {
  'use strict';
  const API = window.MADDQ_API || 'https://madd-q-acceso.rmv-201258.workers.dev';
  const $ = (s) => document.querySelector(s);
  const msg = (t, c) => { const m = $('#msg'); m.textContent = t || ''; m.className = 'msg ' + (c || ''); };
  const b64d = (s) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const b64e = (u) => btoa(String.fromCharCode(...new Uint8Array(u)));
  const enc = new TextEncoder();

  /* ---------- Service worker (sin red) ---------- */
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});

  /* ---------- Cripto ---------- */
  async function decryptApp(rawKeyB64) {
    const r = await fetch('app.enc', { cache: 'no-cache' });
    if (!r.ok) throw new Error('app.enc');
    const o = await r.json();
    const key = await crypto.subtle.importKey('raw', b64d(rawKeyB64), 'AES-GCM', false, ['decrypt']);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64d(o.iv) }, key, b64d(o.ct));
    return new TextDecoder().decode(pt);
  }
  async function wrapKey(secret, rawKeyB64) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const km = await crypto.subtle.importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveKey']);
    const k = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 250000 }, km, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, enc.encode(rawKeyB64));
    return { s: b64e(salt), iv: b64e(iv), ct: b64e(ct) };
  }
  async function unwrapKey(secret, w) {
    const km = await crypto.subtle.importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveKey']);
    const k = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: b64d(w.s), iterations: 250000 }, km, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64d(w.iv) }, k, b64d(w.ct)));
  }

  /* ---------- Abrir la app ---------- */
  async function launch(keyB64, sess) {
    const html = await decryptApp(keyB64);
    try { sessionStorage.setItem('maddq_s', JSON.stringify({ key: keyB64, role: sess.role, user: sess.user, token: sess.token || '' })); } catch {}
    window.__MADDQ = { api: API, role: sess.role, user: sess.user, token: sess.token || '' };
    if (window.MADDQ_NODES) window.MADDQ_NODES.stop();
    document.open(); document.write(html); document.close();
  }

  /* ---------- Tabs ---------- */
  function tab(reg) {
    $('#f-in').hidden = reg; $('#f-reg').hidden = !reg;
    $('#tab-in').classList.toggle('on', !reg); $('#tab-reg').classList.toggle('on', reg);
    $('#tab-in').setAttribute('aria-selected', String(!reg)); $('#tab-reg').setAttribute('aria-selected', String(reg));
    msg('');
  }
  $('#tab-in').onclick = () => tab(false); $('#tab-reg').onclick = () => tab(true);
  document.querySelectorAll('[data-eye]').forEach(b => b.onclick = () => { const i = document.getElementById(b.dataset.eye); i.type = i.type === 'password' ? 'text' : 'password'; });

  async function post(path, body) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 15000);
    try {
      const r = await fetch(API + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal });
      let j = {}; try { j = await r.json(); } catch {}
      return { status: r.status, j };
    } finally { clearTimeout(t); }
  }

  /* ---------- Entrar ---------- */
  $('#f-in').addEventListener('submit', async (e) => {
    e.preventDefault();
    const user = $('#in-user').value.trim().toLowerCase(), pass = $('#in-pass').value;
    if (!pass) return msg('Escriba la contraseña.', 'bad');
    const btn = $('#btn-in'); btn.disabled = true; msg('Verificando…', 'info');
    const secret = user + '\u0000' + pass;
    try {
      let res = null;
      if (navigator.onLine !== false) { try { res = await post('/login', { user, password: pass }); } catch { res = null; } }
      if (res) {
        if (res.status === 200) {
          const { key, role, user: u, token } = res.j;
          try { localStorage.setItem('maddq_off', JSON.stringify({ u: user, w: await wrapKey(secret, key) })); } catch {}
          return await launch(key, { role, user: u, token });
        }
        if (res.status === 401) return msg('Usuario o contraseña incorrectos.', 'bad');
        if (res.status === 403 && res.j.error === 'pendiente') return msg('Su registro está pendiente de aprobación.', 'info');
        if (res.status === 403 && res.j.error === 'rechazado') return msg('Su registro no fue aprobado.', 'bad');
        if (res.status === 429) return msg('Demasiados intentos. Espere unos minutos.', 'bad');
        // otro error del servidor: intentar sin red
      }
      // Sin red o servidor no disponible: desbloqueo local con las mismas credenciales de la última entrada
      let off = null; try { off = JSON.parse(localStorage.getItem('maddq_off') || 'null'); } catch {}
      if (!off || off.u !== user) return msg('No hay conexión y este equipo aún no tiene acceso sin red para ese usuario. Entre una vez con internet.', 'bad');
      let key; try { key = await unwrapKey(secret, off.w); } catch { return msg('Usuario o contraseña incorrectos.', 'bad'); }
      await launch(key, { role: user === '' ? 'master' : 'user', user });
    } catch (err) {
      console.warn(err); msg('No se pudo abrir la aplicación. Intente de nuevo.', 'bad');
    } finally { btn.disabled = false; }
  });

  /* ---------- Registrarse ---------- */
  const ERR = { usuario: 'Usuario no válido o reservado (3–24: letras, números, punto, guion).', password: 'La contraseña debe tener de 8 a 72 caracteres.', nombre: 'Escriba su nombre.', existe: 'Ese usuario ya existe. Elija otro.', demasiados: 'Demasiados intentos. Intente más tarde.', lleno: 'El registro está lleno por ahora.' };
  $('#f-reg').addEventListener('submit', async (e) => {
    e.preventDefault();
    const nombre = $('#rg-nombre').value.trim(), user = $('#rg-user').value.trim().toLowerCase(), tel = $('#rg-tel').value.trim(), p1 = $('#rg-pass').value, p2 = $('#rg-pass2').value;
    if (nombre.length < 2) return msg(ERR.nombre, 'bad');
    if (!/^[a-z0-9._-]{3,24}$/.test(user)) return msg(ERR.usuario, 'bad');
    if (p1.length < 8) return msg(ERR.password, 'bad');
    if (p1 !== p2) return msg('Las contraseñas no coinciden.', 'bad');
    const btn = $('#btn-reg'); btn.disabled = true; msg('Enviando solicitud…', 'info');
    try {
      if (navigator.onLine === false) return msg('Necesita internet para registrarse.', 'bad');
      const { status, j } = await post('/register', { nombre, user, telefono: tel, password: p1, web: $('#rg-web').value });
      if (status === 201 || status === 200) {
        $('#f-reg').reset(); msg('Solicitud enviada. Cuando el administrador la apruebe, entre con su usuario y contraseña.', 'ok');
        $('#in-user').value = user;
      } else msg(ERR[j.error] || 'No se pudo enviar la solicitud.', 'bad');
    } catch { msg('No se pudo conectar con el servidor. Revise su internet.', 'bad'); }
    finally { btn.disabled = false; }
  });

  /* ---------- Sesión de la pestaña (recarga sin pedir otra vez) ---------- */
  (async function resume() {
    let s = null; try { s = JSON.parse(sessionStorage.getItem('maddq_s') || 'null'); } catch {}
    if (!s || !s.key) return;
    try { await launch(s.key, s); } catch { try { sessionStorage.removeItem('maddq_s'); } catch {} }
  })();
})();
