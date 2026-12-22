import { ArcGISIdentityManager } from '@esri/arcgis-rest-request';
import { CONFIG } from './config';

const KEY = 'ncr.session';
const redirectUri = () => window.location.origin + import.meta.env.BASE_URL;
const options = () => ({
  clientId: CONFIG.clientId,
  portal: CONFIG.portal,
  redirectUri: redirectUri(),
  popup: false,
  pkce: true,
});

export function signIn() {
  void ArcGISIdentityManager.beginOAuth2(options());
}

async function load(): Promise<ArcGISIdentityManager | null> {
  const query = new URLSearchParams(window.location.search);
  if (query.has('code') || query.has('error')) {
    try {
      const session = await ArcGISIdentityManager.completeOAuth2(options());
      save(session);
      return session;
    } finally {
      window.history.replaceState(null, '', redirectUri());
    }
  }
  const stored = localStorage.getItem(KEY);
  if (!stored) return null;
  const session = ArcGISIdentityManager.deserialize(stored);
  const alive =
    session.tokenExpires > new Date() ||
    (session.refreshToken && session.refreshTokenExpires > new Date());
  if (alive) return session;
  localStorage.removeItem(KEY);
  return null;
}

let restoring: Promise<ArcGISIdentityManager | null> | undefined;
/** Код авторизації одноразовий, тому обмін виконується лише раз. */
export const restoreSession = () => (restoring ??= load());

export const save = (session: ArcGISIdentityManager) =>
  localStorage.setItem(KEY, session.serialize());

export async function signOut(session: ArcGISIdentityManager) {
  localStorage.removeItem(KEY);
  try {
    await ArcGISIdentityManager.destroy(session);
  } catch {
    // токен уже недійсний
  }
  window.location.assign(redirectUri());
}
