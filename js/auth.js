/* Acceso con usuario y contraseña (Supabase Auth) · EDITABLESGRAFICOS
   La app de mejora (js/app.js) se carga recién cuando el usuario ingresó. */
{
const $ = s => document.querySelector(s);
const CFG = window.EG_CONFIG || {};
const DOM = CFG.dominioUsuarios || 'editablesgraficos.app';
const form = $('#loginForm'), err = $('#loginErr'), btn = $('#loginBtn');

function showErr(t, ok) { err.textContent = t; err.className = ok ? 'ok' : ''; }
function toEmail(u) { u = u.trim().toLowerCase(); return u.includes('@') ? u : `${u}@${DOM}`; }
function errorText(e) {
  const m = ((e && (e.code || e.message)) || '') + '', st = e && e.status;
  if (/invalid.*credentials|invalid_credentials/i.test(m)) return 'Usuario o contraseña incorrectos.';
  if (/banned/i.test(m)) return 'Tu usuario está bloqueado. Contacta a EDITABLESGRAFICOS.';
  if (/not.*confirmed/i.test(m)) return 'Tu usuario todavía no está confirmado. Pide a EDITABLESGRAFICOS que lo active.';
  if (st === 429 || /rate limit|too many/i.test(m)) return 'Demasiados intentos. Espera unos minutos y vuelve a probar.';
  if (/failed to fetch|network|load failed/i.test(m)) return 'Sin conexión a internet (o el proyecto de Supabase está pausado). Revisa y vuelve a intentar.';
  if (/password.*(short|least|weak)/i.test(m)) return 'La contraseña debe tener al menos 6 caracteres.';
  if (/invalid api key|no api key|apikey/i.test(m)) return 'La app no está bien configurada (clave de Supabase). Revisa el README.';
  return 'No se pudo ingresar' + (m ? ' (' + m + ')' : '') + '.';
}

/* «Recordarme»: la sesión se guarda en localStorage (permanece) o en sessionStorage (se borra al cerrar el navegador). */
const ls = (() => { try { localStorage.setItem('_t', '1'); localStorage.removeItem('_t'); return localStorage; } catch (e) { return null; } })();
const ss = (() => { try { return sessionStorage; } catch (e) { return null; } })();
const remember = () => !ls || ls.getItem('eg_recordar') !== '0';
const storage = {
  getItem: k => (ls && ls.getItem(k)) ?? (ss && ss.getItem(k)) ?? null,
  setItem: (k, v) => { const a = remember() ? ls : ss, b = remember() ? ss : ls; a && a.setItem(k, v); b && b.removeItem(k); },
  removeItem: k => { ls && ls.removeItem(k); ss && ss.removeItem(k); }
};

const configured = CFG.supabase && CFG.supabase.url && CFG.supabase.anonKey && !/PEGA_AQUI|TU-PROYECTO/.test(CFG.supabase.url + CFG.supabase.anonKey);
if (!configured) {
  showErr('Falta configurar Supabase en js/config.js. Sigue los pasos del README.');
  btn.disabled = true;
  document.body.classList.remove('auth-wait');
} else {
  const sb = window.supabase.createClient(CFG.supabase.url, CFG.supabase.anonKey, { auth: { storage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  let appLoaded = false, recovering = false;

  function render(session) {
    const user = session && session.user;
    document.body.classList.remove('auth-wait');
    document.body.classList.toggle('auth-ok', !!user && !recovering);
    if (user && !recovering) {
      const e = user.email || '';
      $('#userName').textContent = e.endsWith('@' + DOM) ? e.slice(0, -DOM.length - 1) : e;
      if (!appLoaded) { appLoaded = true; const s = document.createElement('script'); s.src = 'js/app.js?v=20261216'; document.body.append(s); }
    } else if (!user) {
      $('#loginPass').value = ''; btn.disabled = false; btn.textContent = 'Ingresar';
      setTimeout(() => $('#loginUser').focus(), 0);
    }
  }
  sb.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') { // llegó desde el enlace del email: pedir contraseña nueva
      recovering = true; form.hidden = true; $('#resetForm').hidden = false; document.body.classList.remove('auth-ok', 'auth-wait');
      setTimeout(() => $('#newPass').focus(), 0); return;
    }
    setTimeout(() => render(session), 0);
  });
  sb.auth.getSession().then(({ data }) => render(data.session));

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const user = $('#loginUser').value, pass = $('#loginPass').value;
    if (!user.trim() || !pass) { showErr('Escribe tu usuario y tu contraseña.'); return; }
    ls && ls.setItem('eg_recordar', $('#loginRemember').checked ? '1' : '0');
    btn.disabled = true; btn.textContent = 'Ingresando…'; showErr('');
    try {
      const { error } = await sb.auth.signInWithPassword({ email: toEmail(user), password: pass });
      if (error) throw error;
    } catch (x) { showErr(errorText(x)); btn.disabled = false; btn.textContent = 'Ingresar'; }
  });

  $('#loginForgot').addEventListener('click', async () => {
    const u = $('#loginUser').value.trim();
    if (!u.includes('@')) { showErr('Para recuperar la contraseña escribe tu email completo. Si usas un nombre de usuario, pide una contraseña nueva a EDITABLESGRAFICOS.'); return; }
    const { error } = await sb.auth.resetPasswordForEmail(u, { redirectTo: location.origin + location.pathname });
    if (error) showErr(errorText(error)); else showErr('Si el email está registrado, te llegará un enlace para crear una contraseña nueva.', true);
  });

  $('#resetForm').addEventListener('submit', async e => {
    e.preventDefault();
    const p1 = $('#newPass').value, p2 = $('#newPass2').value, m = $('#resetErr');
    if (p1.length < 6) { m.textContent = 'La contraseña debe tener al menos 6 caracteres.'; return; }
    if (p1 !== p2) { m.textContent = 'Las contraseñas no coinciden.'; return; }
    const { error } = await sb.auth.updateUser({ password: p1 });
    if (error) { m.textContent = errorText(error); return; }
    recovering = false; $('#resetForm').hidden = true; form.hidden = false;
    history.replaceState(null, '', location.pathname);
    const { data } = await sb.auth.getSession(); render(data.session);
  });

  $('#logout').addEventListener('click', async () => {
    try { await sb.auth.signOut({ scope: 'local' }); } catch (e) {}
    storage.removeItem(sb.auth.storageKey || ''); location.reload();
  });
}

$('#loginShow').addEventListener('click', () => {
  const p = $('#loginPass'), show = p.type === 'password';
  p.type = show ? 'text' : 'password'; $('#loginShow').textContent = show ? 'Ocultar' : 'Mostrar';
  $('#loginShow').setAttribute('aria-pressed', show);
});
}
