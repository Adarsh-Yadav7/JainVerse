export type FirebaseIdTokenClaims = {
  iss: string;
  aud: string;
  sub: string;
  exp: number;
  iat: number;
  auth_time?: number;
  phone_number?: string;
};

export type VerifyFirebaseTokenOptions = {
  nowSeconds?: number;
  jwks?: JsonWebKeyWithKid[];
};

export type JsonWebKeyWithKid = JsonWebKey & {
  kid?: string;
};

const FIREBASE_JWKS_URL =
  "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";

let cachedJwks: { keys: JsonWebKeyWithKid[]; expiresAtMs: number } | null = null;

function decodeBase64UrlToBytes(input: string): Uint8Array {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  const padding = normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
  const binary = atob(normalized + padding);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function decodeBase64UrlJson<T>(segment: string): T {
  const bytes = decodeBase64UrlToBytes(segment);
  const text = new TextDecoder().decode(bytes);
  return JSON.parse(text) as T;
}

function parseMaxAgeSeconds(cacheControl: string | null): number {
  if (!cacheControl) return 300;
  const match = cacheControl.match(/max-age=(\d+)/i);
  if (!match) return 300;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 300;
}

async function fetchFirebaseJwks(): Promise<JsonWebKeyWithKid[]> {
  const now = Date.now();
  if (cachedJwks && cachedJwks.expiresAtMs > now) {
    return cachedJwks.keys;
  }

  const res = await fetch(FIREBASE_JWKS_URL);
  if (!res.ok) {
    throw new Error("Could not fetch Firebase public signing keys.");
  }
  const body = (await res.json()) as { keys?: JsonWebKeyWithKid[] };
  if (!Array.isArray(body.keys) || body.keys.length === 0) {
    throw new Error("Firebase public signing keys response was empty.");
  }
  const maxAge = parseMaxAgeSeconds(res.headers.get("cache-control"));
  cachedJwks = { keys: body.keys, expiresAtMs: now + maxAge * 1000 };
  return body.keys;
}

/**
 * Cryptographically verifies a Firebase Auth RS256 ID token against Google's
 * SecureToken JWKS and enforces issuer, audience, expiry, and subject claims.
 */
export async function verifyFirebaseIdToken(
  idToken: string,
  expectedProjectId: string,
  options: VerifyFirebaseTokenOptions = {},
): Promise<FirebaseIdTokenClaims> {
  const parts = idToken.split(".");
  if (parts.length !== 3) {
    throw new Error("Malformed Firebase ID token.");
  }

  const [headerSeg, payloadSeg, sigSeg] = parts;
  let header: { alg?: string; kid?: string };
  let claims: Partial<FirebaseIdTokenClaims>;
  try {
    header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerSeg);
    claims = decodeBase64UrlJson<Partial<FirebaseIdTokenClaims>>(payloadSeg);
  } catch {
    throw new Error("Could not decode Firebase ID token.");
  }

  if (header.alg !== "RS256" || !header.kid) {
    throw new Error("Unsupported Firebase token signing header.");
  }

  const nowSec = options.nowSeconds ?? Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${expectedProjectId}`;

  if (claims.aud !== expectedProjectId) {
    throw new Error("Token audience does not match this project.");
  }
  if (claims.iss !== expectedIssuer) {
    throw new Error("Token issuer does not match this project.");
  }
  if (typeof claims.sub !== "string" || !claims.sub.trim() || claims.sub.length > 128) {
    throw new Error("Firebase token subject is invalid.");
  }
  if (typeof claims.exp !== "number" || claims.exp <= nowSec) {
    throw new Error("Firebase verification session has expired. Please request a new code.");
  }
  if (typeof claims.iat !== "number" || claims.iat > nowSec + 300) {
    throw new Error("Firebase token issue time is invalid.");
  }
  if (
    claims.auth_time !== undefined &&
    (typeof claims.auth_time !== "number" || claims.auth_time > nowSec + 300)
  ) {
    throw new Error("Firebase token auth time is invalid.");
  }

  const jwks = options.jwks ?? (await fetchFirebaseJwks());
  const matchingKey = jwks.find((k) => k.kid === header.kid);
  if (!matchingKey) {
    throw new Error("Could not find matching Firebase signing key.");
  }

  const cryptoKey = await crypto.subtle.importKey(
    "jwk",
    matchingKey,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"],
  );

  const signingInput = new TextEncoder().encode(`${headerSeg}.${payloadSeg}`);
  const signature = decodeBase64UrlToBytes(sigSeg);
  const valid = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    cryptoKey,
    signature as unknown as BufferSource,
    signingInput,
  );
  if (!valid) {
    throw new Error("Invalid Firebase ID token signature.");
  }

  return claims as FirebaseIdTokenClaims;
}

