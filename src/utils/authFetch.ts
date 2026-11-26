import { auth } from '../firebase/config';

/**
 * Returns true when a real Firebase Auth user session is currently active.
 */
export function hasFirebaseSession(): boolean {
  return Boolean(auth.currentUser);
}

/**
 * Retrieves the active Firebase ID token if a user is signed in.
 */
export async function getAuthIdToken(): Promise<string> {
  const user = auth.currentUser;
  if (!user) return '';
  try {
    return await user.getIdToken();
  } catch {
    return '';
  }
}

/**
 * Wrapper around fetch() that automatically attaches the active Firebase ID token
 * in the Authorization: Bearer <token> header for protected backend API routes.
 */
export async function authFetch(
  input: RequestInfo | URL,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers);
  const token = await getAuthIdToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  return fetch(input, {
    ...init,
    headers,
  });
}
