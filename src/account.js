import settings from './account-config.js';

export const SUPABASE_SDK_URL = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/dist/umd/supabase.js';
const SDK_INTEGRITY = 'sha384-8iyj9fdzaHyaEbnrpV+/XO7DfQDpyCLUCXjvf8ZUSCdo2V6Tl2aFEkgp+PKsaN+p';
const OAUTH_FIELDS = ['code', 'error', 'error_code', 'error_description', 'access_token', 'refresh_token',
  'expires_at', 'expires_in', 'token_type', 'provider_token', 'provider_refresh_token'];

export function readAccountConfig(settings) {
  const { url, publishableKey } = settings ?? {};
  if (typeof publishableKey !== 'string' || !/^sb_publishable_[\w-]+$/.test(publishableKey)) return null;
  const address = typeof url === 'string' && URL.canParse(url) ? new URL(url) : null;
  if (!address || address.username || address.password || address.search || address.hash || address.pathname !== '/') return null;
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(address.hostname);
  if (!(address.protocol === 'https:' || (loopback && address.protocol === 'http:'))) return null;
  return { url: address.origin, publishableKey };
}

export const ACCOUNT_CONFIG = readAccountConfig(settings);

export function googleRedirectUrl(href) {
  return new URL('./', href).href;
}

export function readGoogleCallback(href) {
  const url = new URL(href);
  const query = url.searchParams;
  const fragment = new URLSearchParams(url.hash.slice(1));
  const authFragment = OAUTH_FIELDS.some(field => fragment.has(field));
  if (!authFragment && !OAUTH_FIELDS.some(field => query.has(field))) return null;
  const unexpected = authFragment || OAUTH_FIELDS.some(field => field !== 'code' && query.has(field));
  const code = unexpected ? null : query.get('code') || null;
  for (const field of OAUTH_FIELDS) query.delete(field);
  if (authFragment) url.hash = '';
  return { code, cleanUrl: url.href };
}

async function loadSupabaseSdk() {
  await new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SUPABASE_SDK_URL;
    script.integrity = SDK_INTEGRITY;
    script.crossOrigin = 'anonymous';
    script.referrerPolicy = 'no-referrer';
    script.addEventListener('load', resolve, { once: true });
    script.addEventListener('error', reject, { once: true });
    document.head.append(script);
  });
  return globalThis.supabase.createClient;
}

export async function mountAccount() {
  const opener = document.getElementById('account-button');
  const dialog = document.getElementById('account-dialog');
  const identity = document.getElementById('account-identity');
  const message = document.getElementById('account-message');
  const signIn = document.getElementById('account-sign-in');
  const signOut = document.getElementById('account-sign-out');
  const available = !!ACCOUNT_CONFIG && window.isSecureContext && !!globalThis.crypto?.subtle;
  const callback = readGoogleCallback(location.href);
  if (callback) history.replaceState(history.state, '', callback.cleanUrl);

  let auth;
  let user = null;
  let busy = available;
  function render() {
    opener.classList.toggle('account-active', !!user);
    opener.setAttribute('aria-label', user ? 'Mi cuenta: sesión iniciada' : 'Cuenta');
    identity.textContent = user ? (user.email ? `Sesión iniciada como ${user.email}` : 'Sesión iniciada con Google.') : 'Estás jugando como invitado.';
    signIn.hidden = !available || !!user;
    signOut.hidden = !user;
    signIn.disabled = busy || !auth;
    signOut.disabled = busy;
  }
  async function perform(action, pending, failure) {
    busy = true;
    render();
    message.textContent = pending;
    try { message.textContent = await action(); }
    catch { message.textContent = failure; }
    finally { busy = false; render(); }
  }

  opener.addEventListener('click', () => dialog.showModal());
  render();
  if (callback) dialog.showModal();
  if (!available) {
    message.textContent = ACCOUNT_CONFIG ? 'El acceso con Google necesita HTTPS o localhost.' : 'El acceso con Google aún no está configurado.';
    return;
  }

  signIn.addEventListener('click', () => perform(async () => {
    const { error } = await auth.signInWithOAuth({ provider: 'google', options: { redirectTo: googleRedirectUrl(location.href) } });
    if (error) throw error;
    return '';
  }, 'Abriendo Google…', 'No se pudo abrir el acceso con Google. Vuelve a intentarlo.'));
  signOut.addEventListener('click', () => {
    const failed = 'No se pudo cerrar la sesión. Vuelve a intentarlo.';
    return perform(async () => {
      const { error } = await auth.signOut({ scope: 'local' });
      if (error && user) return failed;
      if (!user && dialog.open) identity.focus();
      return error ? 'Sesión cerrada aquí, pero no se pudo revocar en el servidor.' : 'Sesión cerrada en este navegador.';
    }, 'Cerrando sesión…', failed);
  });

  message.textContent = 'Comprobando la sesión…';
  try {
    const createClient = await loadSupabaseSdk();
    const { url, publishableKey } = ACCOUNT_CONFIG;
    auth = createClient(url, publishableKey, { auth: {
      flowType: 'pkce',
      detectSessionInUrl: false,
      persistSession: true,
      autoRefreshToken: true,
      storageKey: `la-moncloa-auth-${new URL(url).host}`,
    } }).auth;
    auth.onAuthStateChange((_event, session) => {
      user = session?.user ?? null;
      render();
    });
    message.textContent = '';
    if (callback) {
      const session = callback.code ? await auth.exchangeCodeForSession(callback.code) : null;
      message.textContent = session?.data?.session && !session.error ? 'Has iniciado sesión con Google.'
        : 'No se completó el acceso con Google. Puedes intentarlo de nuevo.';
    }
  } catch {
    message.textContent = auth ? 'No se completó el acceso con Google. Puedes intentarlo de nuevo.'
      : 'No se pudo cargar el acceso con Google. Recarga la página o sigue como invitado.';
  } finally {
    busy = false;
    render();
  }
}
