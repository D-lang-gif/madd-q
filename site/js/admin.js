/* MADD-Q · registro de solicitudes (público) y administración (protegida en el servidor con contraseña de administrador) */
(function () {
  'use strict';
  const API = window.MADDQ_API || 'https://madd-q-acceso.rmv-201258.workers.dev';
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  try { localStorage.removeItem('maddq_off'); sessionStorage.removeItem('maddq_s'); } catch {}   // restos de la versión con contraseña

  async function post(path, body, headers) {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 15000);
    try {
      const r = await fetch(API + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(headers || {}) }, body: JSON.stringify(body), signal: ctl.signal });
      let j = {}; try { j = await r.json(); } catch {}
      return { status: r.status, j };
    } finally { clearTimeout(t); }
  }

  /* ---------- Registrarse ---------- */
  const ERR = { usuario: 'Usuario no válido o reservado (3–24: letras, números, punto, guion).', password: 'La contraseña debe tener de 8 a 72 caracteres.', nombre: 'Escriba su nombre.', existe: 'Ese usuario ya existe. Elija otro.', demasiados: 'Demasiados intentos. Intente más tarde.', lleno: 'El registro está lleno por ahora.' };
  const rmsg = (t, k) => { const e = $('#reg-msg'); e.textContent = t; e.className = 'hint ' + (k || ''); };
  $('#reg-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nombre = $('#rg-nombre').value.trim(), user = $('#rg-user').value.trim().toLowerCase(), tel = $('#rg-tel').value.trim(), p1 = $('#rg-pass').value, p2 = $('#rg-pass2').value;
    if (nombre.length < 2) return rmsg(ERR.nombre, 'bad');
    if (!/^[a-z0-9._-]{3,24}$/.test(user)) return rmsg(ERR.usuario, 'bad');
    if (p1.length < 8) return rmsg(ERR.password, 'bad');
    if (p1 !== p2) return rmsg('Las contraseñas no coinciden.', 'bad');
    const btn = $('#btn-reg'); btn.disabled = true; rmsg('Enviando solicitud…', 'info');
    try {
      if (navigator.onLine === false) return rmsg('Necesita internet para registrarse.', 'bad');
      const { status, j } = await post('/register', { nombre, user, telefono: tel, password: p1, web: $('#rg-web').value });
      if (status === 201 || status === 200) { $('#reg-form').reset(); rmsg('Solicitud enviada. Queda pendiente hasta que el administrador la apruebe.', 'ok'); }
      else rmsg(ERR[j.error] || 'No se pudo enviar la solicitud.', 'bad');
    } catch { rmsg('No se pudo conectar con el servidor. Revise su internet.', 'bad'); }
    finally { btn.disabled = false; }
  });

  /* ---------- Administración ---------- */
  let token = ''; try { token = sessionStorage.getItem('maddq_a') || ''; } catch {}
  const amsg = (t, k) => { const e = $('#ad-msg'); e.textContent = t; e.className = 'hint ' + (k || ''); };
  function show(on) { $('#admin-login').hidden = on; $('#admin-panel').hidden = !on; }
  function out() { token = ''; try { sessionStorage.removeItem('maddq_a'); } catch {} $('#admin-list').innerHTML = ''; show(false); }
  async function api(path, opt = {}) {
    const r = await fetch(API + path, { ...opt, headers: { 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' } });
    if (r.status === 401) { out(); amsg('La sesión de administrador expiró. Vuelva a entrar.', 'bad'); throw new Error('sesion'); }
    return r.json();
  }
  async function load() {
    const box = $('#admin-list'); box.innerHTML = '<p class="muted">Cargando…</p>';
    try {
      const { users } = await api('/admin/users');
      box.innerHTML = users.length ? users.map(u => `<div class="item"><div><b>${esc(u.nombre)}</b> <span class="tag ${u.status === 'aprobado' ? 'ok' : u.status === 'pendiente' ? 'info' : 'bad'}">${esc(u.status)}</span>
        <div class="meta">usuario: ${esc(u.user)}${u.tel ? ' · ' + esc(u.tel) : ''} · ${esc(new Date(u.creado).toLocaleString('es-MX'))}</div></div>
        <div class="r">${u.status !== 'aprobado' ? `<button class="btn sm gold" data-act="approve" data-u="${esc(u.user)}" type="button">Aprobar</button>` : ''}
        ${u.status !== 'rechazado' ? `<button class="btn sm ghost" data-act="reject" data-u="${esc(u.user)}" type="button">Rechazar</button>` : ''}
        <button class="btn sm danger" data-act="delete" data-u="${esc(u.user)}" type="button" aria-label="Eliminar">✕</button></div></div>`).join('') : '<p class="muted">Todavía no hay registros.</p>';
    } catch (e) { if (e.message !== 'sesion') box.innerHTML = '<p class="muted">No se pudo cargar (¿sin internet?).</p>'; }
  }
  $('#admin-login')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const pass = $('#ad-pass').value; if (!pass) return amsg('Escriba la contraseña.', 'bad');
    const btn = $('#btn-ad'); btn.disabled = true; amsg('Verificando…', 'info');
    try {
      if (navigator.onLine === false) return amsg('Necesita internet.', 'bad');
      const { status, j } = await post('/login', { user: 'admin', password: pass });
      $('#ad-pass').value = '';
      if (status === 200 && j.token) { token = j.token; try { sessionStorage.setItem('maddq_a', token); } catch {} amsg(''); show(true); load(); }
      else amsg(status === 429 ? 'Demasiados intentos. Intente más tarde.' : 'Contraseña incorrecta.', 'bad');
    } catch { amsg('No se pudo conectar con el servidor.', 'bad'); }
    finally { btn.disabled = false; }
  });
  $('#admin-list')?.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    if (b.dataset.act === 'delete' && !confirm('¿Eliminar a ' + b.dataset.u + '?')) return;
    try { await api('/admin/users', { method: 'POST', body: JSON.stringify({ user: b.dataset.u, action: b.dataset.act }) }); load(); } catch {}
  });
  $('#btn-admin-refresh')?.addEventListener('click', load);
  $('#btn-admin-out')?.addEventListener('click', out);
  if (token) { show(true); load(); }
})();
