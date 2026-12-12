// Protection simple par mot de passe (application mono-utilisateur).
// Compatible avec le runtime de Proxy (Web Crypto uniquement).

export const SESSION_COOKIE = "fina_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 90; // 90 jours

export function authEnabled() {
  return Boolean(process.env.APP_PASSWORD);
}

async function hmac(message: string): Promise<string> {
  const secret = process.env.AUTH_SECRET || process.env.APP_PASSWORD || "dev";
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return btoa(String.fromCharCode(...new Uint8Array(sig)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/** Jeton = expiration.signature (la signature couvre aussi le mot de passe : le changer invalide les sessions). */
export async function createSessionToken(): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + SESSION_MAX_AGE;
  return `${exp}.${await hmac(`${exp}:${process.env.APP_PASSWORD}`)}`;
}

export async function verifySessionToken(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  const [expStr, sig] = token.split(".");
  const exp = Number(expStr);
  if (!exp || !sig || exp < Date.now() / 1000) return false;
  const expected = await hmac(`${exp}:${process.env.APP_PASSWORD}`);
  if (expected.length !== sig.length) return false;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) diff |= sig.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

export async function checkPassword(input: string): Promise<boolean> {
  const real = process.env.APP_PASSWORD ?? "";
  // comparaison à temps constant via HMAC des deux valeurs
  const [a, b] = await Promise.all([hmac("pw:" + input), hmac("pw:" + real)]);
  return a === b && real.length > 0;
}
