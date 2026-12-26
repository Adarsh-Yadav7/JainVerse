export type FirebaseOtpVerificationResult = {
  idToken: string;
  phoneNumber: string;
  localId: string;
};

type IdentityToolkitErrorPayload = {
  error?: {
    message?: string;
    errors?: { message?: string }[];
  };
};

const IDENTITY_TOOLKIT_BASE = "https://identitytoolkit.googleapis.com/v1";

/** Translates raw Firebase Identity Toolkit error codes into calm user-facing messages. */
export function mapFirebasePhoneError(rawCode: string | undefined | null): string {
  const normalized = (rawCode ?? "").trim().toUpperCase();
  if (!normalized) return "Could not complete phone verification. Please try again.";

  if (normalized.includes("INVALID_PHONE_NUMBER")) {
    return "Enter a valid mobile number with country code.";
  }
  if (normalized.includes("TOO_MANY_ATTEMPTS_TRY_LATER")) {
    return "Too many verification attempts. Please wait a few minutes before trying again.";
  }
  if (
    normalized.includes("CAPTCHA_CHECK_FAILED") ||
    normalized.includes("MISSING_CLIENT_IDENTIFIER")
  ) {
    return "Security verification failed or expired. Please try verifying again.";
  }
  if (normalized.includes("INVALID_CODE")) {
    return "That verification code is incorrect. Please check and try again.";
  }
  if (normalized.includes("SESSION_EXPIRED") || normalized.includes("INVALID_SESSION_INFO")) {
    return "Your verification code expired. Tap Resend OTP to get a new code.";
  }
  if (normalized.includes("QUOTA_EXCEEDED")) {
    return "SMS verification limit reached temporarily. Please try again later.";
  }
  if (normalized.includes("BILLING_NOT_ENABLED")) {
    return "Firebase SMS requires billing (Blaze plan) or a Firebase test phone number.";
  }
  if (normalized.includes("REGION") || normalized.includes("GEO")) {
    return "SMS is not enabled for India (+91) in Firebase Authentication → Settings → SMS region policy.";
  }
  if (normalized.includes("OPERATION_NOT_ALLOWED")) {
    return "Firebase Phone Authentication is not enabled on this Firebase project.";
  }
  if (normalized.includes("API_KEY_INVALID")) {
    return "Firebase API key configuration is invalid.";
  }
  return "Could not verify the code right now. Please try again.";
}

async function parseToolkitError(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as IdentityToolkitErrorPayload;
    const rawCode = body.error?.message ?? body.error?.errors?.[0]?.message;
    return mapFirebasePhoneError(rawCode);
  } catch {
    return mapFirebasePhoneError(null);
  }
}

/** Fetches the Firebase project's Google reCAPTCHA v2 site key for Phone Auth. */
export async function fetchFirebaseRecaptchaSiteKey(
  apiKey: string,
  fetchFn: typeof fetch = fetch,
): Promise<string> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) throw new Error("Firebase API key is not configured.");

  const res = await fetchFn(
    `${IDENTITY_TOOLKIT_BASE}/recaptchaParams?key=${encodeURIComponent(cleanKey)}`,
  );
  if (!res.ok) {
    throw new Error(await parseToolkitError(res));
  }
  const data = (await res.json()) as { recaptchaSiteKey?: string };
  if (!data.recaptchaSiteKey) {
    throw new Error("Could not load Firebase security check parameters.");
  }
  return data.recaptchaSiteKey;
}

/** Requests an SMS verification code from Firebase using the user's E.164 phone and reCAPTCHA token. */
export async function sendFirebasePhoneOtp(
  params: {
    apiKey: string;
    phoneE164: string;
    recaptchaToken: string;
  },
  fetchFn: typeof fetch = fetch,
): Promise<string> {
  const res = await fetchFn(
    `${IDENTITY_TOOLKIT_BASE}/accounts:sendVerificationCode?key=${encodeURIComponent(params.apiKey.trim())}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        phoneNumber: params.phoneE164,
        recaptchaToken: params.recaptchaToken,
      }),
    },
  );
  if (!res.ok) {
    throw new Error(await parseToolkitError(res));
  }
  const data = (await res.json()) as { sessionInfo?: string };
  if (!data.sessionInfo) {
    throw new Error("Firebase did not return a verification session. Please try again.");
  }
  return data.sessionInfo;
}

/** Confirms the SMS OTP with Firebase and returns the resulting Firebase ID token. */
export async function verifyFirebasePhoneOtp(
  params: {
    apiKey: string;
    sessionInfo: string;
    code: string;
  },
  fetchFn: typeof fetch = fetch,
): Promise<FirebaseOtpVerificationResult> {
  const res = await fetchFn(
    `${IDENTITY_TOOLKIT_BASE}/accounts:signInWithPhoneNumber?key=${encodeURIComponent(params.apiKey.trim())}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sessionInfo: params.sessionInfo,
        code: params.code.trim(),
      }),
    },
  );
  if (!res.ok) {
    throw new Error(await parseToolkitError(res));
  }
  const data = (await res.json()) as {
    idToken?: string;
    phoneNumber?: string;
    localId?: string;
  };
  if (!data.idToken) {
    throw new Error("Firebase did not return an ID token. Please try verifying again.");
  }
  return {
    idToken: data.idToken,
    phoneNumber: data.phoneNumber ?? "",
    localId: data.localId ?? "",
  };
}

/** Builds clean HTML embedding Google reCAPTCHA v2 on Firebase's authorized auth domain. */
export function buildFirebaseRecaptchaHtml(siteKey: string): string {
  const serializedSiteKey = JSON.stringify(siteKey);
  return `<!DOCTYPE html>
<html>
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" />
    <style>
      html, body {
        margin: 0;
        padding: 0;
        width: 100%;
        min-height: 100%;
        background-color: #FFFFFF;
        overflow-x: hidden;
        overflow-y: auto;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      }
      body {
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 16px 8px;
        box-sizing: border-box;
      }
      #recaptcha-container {
        display: flex;
        justify-content: center;
        align-items: center;
        min-height: 84px;
      }
    </style>
    <script>
      function postMsg(payload) {
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage(JSON.stringify(payload));
        }
      }
      function onRecaptchaLoad() {
        try {
          grecaptcha.render("recaptcha-container", {
            sitekey: ${serializedSiteKey},
            size: "normal",
            callback: function(token) {
              postMsg({ type: "verify", token: token });
            },
            "expired-callback": function() {
              postMsg({ type: "expired" });
            },
            "error-callback": function() {
              postMsg({ type: "error", message: "Security verification widget failed to verify." });
            }
          });
          postMsg({ type: "ready" });
        } catch (err) {
          postMsg({ type: "error", message: err && err.message ? err.message : "Could not initialize security check." });
        }
      }
    </script>
    <script src="https://www.google.com/recaptcha/api.js?onload=onRecaptchaLoad&render=explicit" async defer></script>
  </head>
  <body>
    <div id="recaptcha-container"></div>
  </body>
</html>`;
}

