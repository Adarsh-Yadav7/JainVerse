import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import {
  buildFirebaseRecaptchaHtml,
  fetchFirebaseRecaptchaSiteKey,
  mapFirebasePhoneError,
  sendFirebasePhoneOtp,
  verifyFirebasePhoneOtp,
} from "../apps/mobile/src/features/auth/firebasePhoneAuth.ts";
import {
  verifyFirebaseIdToken,
  type JsonWebKeyWithKid,
} from "../supabase/functions/_shared/firebase-jwt.ts";

const root = resolve(import.meta.dirname, "..");

function toBase64Url(bytes: Uint8Array): string {
  return Buffer.from(bytes)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function encodeJsonSegment(obj: unknown): string {
  return toBase64Url(new TextEncoder().encode(JSON.stringify(obj)));
}

async function createSignedFirebaseJwt(
  claims: Record<string, unknown>,
  options?: { kid?: string; privateKey?: CryptoKey; alg?: string },
) {
  const kid = options?.kid ?? "test-kid-1";
  let signingKey = options?.privateKey;
  let publicJwk: JsonWebKeyWithKid | null = null;

  if (!signingKey) {
    const pair = await crypto.subtle.generateKey(
      {
        name: "RSASSA-PKCS1-v1_5",
        modulusLength: 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: "SHA-256",
      },
      true,
      ["sign", "verify"],
    );
    signingKey = pair.privateKey;
    const exported = (await crypto.subtle.exportKey("jwk", pair.publicKey)) as JsonWebKey;
    publicJwk = { ...exported, kid, alg: "RS256", use: "sig" };
  }

  const headerSeg = encodeJsonSegment({ alg: options?.alg ?? "RS256", kid, typ: "JWT" });
  const payloadSeg = encodeJsonSegment(claims);
  const signingInput = new TextEncoder().encode(`${headerSeg}.${payloadSeg}`);
  const sig = new Uint8Array(
    await crypto.subtle.sign("RSASSA-PKCS1-v1_5", signingKey, signingInput),
  );
  return {
    token: `${headerSeg}.${payloadSeg}.${toBase64Url(sig)}`,
    publicJwk,
  };
}

test("verifyFirebaseIdToken validates RS256 signature and rejects tampered, expired, or wrong-project tokens", async () => {
  const projectId = "jainverse-prod";
  const nowSec = 1_800_000_000;
  const baseClaims = {
    iss: `https://securetoken.google.com/${projectId}`,
    aud: projectId,
    sub: "firebase-uid-123",
    auth_time: nowSec - 10,
    iat: nowSec - 10,
    exp: nowSec + 3600,
    phone_number: "+919876543210",
  };

  const { token, publicJwk } = await createSignedFirebaseJwt(baseClaims);
  assert.ok(publicJwk);

  const verified = await verifyFirebaseIdToken(token, projectId, {
    nowSeconds: nowSec,
    jwks: [publicJwk],
  });
  assert.equal(verified.phone_number, "+919876543210");
  assert.equal(verified.sub, "firebase-uid-123");

  // Tampered payload fails signature verification
  const [h, , s] = token.split(".");
  const tamperedPayload = encodeJsonSegment({ ...baseClaims, phone_number: "+919999999999" });
  await assert.rejects(
    verifyFirebaseIdToken(`${h}.${tamperedPayload}.${s}`, projectId, {
      nowSeconds: nowSec,
      jwks: [publicJwk],
    }),
    /signature/i,
  );

  // Wrong audience fails
  const wrongAud = await createSignedFirebaseJwt({ ...baseClaims, aud: "other-project" });
  await assert.rejects(
    verifyFirebaseIdToken(wrongAud.token, projectId, {
      nowSeconds: nowSec,
      jwks: wrongAud.publicJwk ? [wrongAud.publicJwk] : [],
    }),
    /audience/i,
  );

  // Expired token fails
  const expired = await createSignedFirebaseJwt({ ...baseClaims, exp: nowSec - 5 });
  await assert.rejects(
    verifyFirebaseIdToken(expired.token, projectId, {
      nowSeconds: nowSec,
      jwks: expired.publicJwk ? [expired.publicJwk] : [],
    }),
    /expired/i,
  );
});

test("firebasePhoneAuth helpers handle reCAPTCHA params, OTP dispatch, OTP verification, and friendly errors", async () => {
  const calls: { url: string; body?: string }[] = [];
  const fakeFetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, body: init?.body ? String(init.body) : undefined });

    if (url.includes("recaptchaParams")) {
      return new Response(JSON.stringify({ recaptchaSiteKey: "site-key-123" }), { status: 200 });
    }
    if (url.includes("accounts:sendVerificationCode")) {
      return new Response(JSON.stringify({ sessionInfo: "sess-xyz" }), { status: 200 });
    }
    if (url.includes("accounts:signInWithPhoneNumber")) {
      return new Response(
        JSON.stringify({
          idToken: "fb-id-token-abc",
          phoneNumber: "+919876543210",
          localId: "uid-abc",
        }),
        { status: 200 },
      );
    }
    return new Response("{}", { status: 404 });
  }) as typeof fetch;

  const siteKey = await fetchFirebaseRecaptchaSiteKey("api-key-1", fakeFetch);
  assert.equal(siteKey, "site-key-123");

  const sessionInfo = await sendFirebasePhoneOtp(
    { apiKey: "api-key-1", phoneE164: "+919876543210", recaptchaToken: "rc-token" },
    fakeFetch,
  );
  assert.equal(sessionInfo, "sess-xyz");

  const result = await verifyFirebasePhoneOtp(
    { apiKey: "api-key-1", sessionInfo, code: "123456" },
    fakeFetch,
  );
  assert.equal(result.idToken, "fb-id-token-abc");
  assert.equal(result.phoneNumber, "+919876543210");
  assert.equal(calls.length, 3);

  const html = buildFirebaseRecaptchaHtml(siteKey);
  assert.match(html, /"site-key-123"/);
  assert.match(html, /ReactNativeWebView\.postMessage/);

  assert.match(mapFirebasePhoneError("INVALID_CODE"), /incorrect/i);
  assert.match(mapFirebasePhoneError("SESSION_EXPIRED"), /expired/i);
  assert.match(mapFirebasePhoneError("TOO_MANY_ATTEMPTS_TRY_LATER"), /too many/i);
  assert.match(
    mapFirebasePhoneError(
      "OPERATION_NOT_ALLOWED : SMS unable to be sent until this region enabled by the app developer.",
    ),
    /SMS region policy/i,
  );
  assert.match(mapFirebasePhoneError("BILLING_NOT_ENABLED"), /Blaze plan/i);
});

test("firebase-phone-signin enforces traveller-only phone auth while login keeps staff password auth", () => {
  const fnSrc = readFileSync(
    resolve(root, "supabase/functions/firebase-phone-signin/index.ts"),
    "utf8",
  );
  assert.match(fnSrc, /verifyFirebaseIdToken/);
  assert.match(fnSrc, /STAFF_PASSWORD_REQUIRED/);
  assert.match(fnSrc, /ACCOUNT_BLOCKED/);
  assert.match(fnSrc, /PHONE_MISMATCH/);

  const otpSrc = readFileSync(resolve(root, "apps/mobile/app/(auth)/otp.tsx"), "utf8");
  assert.match(otpSrc, /firebase-phone-signin/);
  assert.match(otpSrc, /dev-phone-signin/);
  assert.match(otpSrc, /FirebaseRecaptchaModal/);
  assert.match(otpSrc, /isTestOtpPhone/);

  const loginSrc = readFileSync(resolve(root, "apps/mobile/app/(auth)/login.tsx"), "utf8");
  assert.match(loginSrc, /Organiser \/ Admin Login/);
  assert.match(loginSrc, /signInWithPassword/);
});

