const DEFAULT_APP_REDIRECT = "/app";
const DEFAULT_SIGN_UP_REDIRECT = "/app/onboarding";

function firstValue(value?: string | string[]) {
  return typeof value === "string" ? value : value?.[0];
}

/** A result must be a path on this site: not another host (`//…`) and no backslash, which a browser could read as a slash. */
function onSite(path: string, fallback: string) {
  return !path.startsWith("/") || path.startsWith("//") || path.includes("\\") ? fallback : path;
}

export function normalizeAuthRedirectUrl(
  value?: string | string[],
  fallback = DEFAULT_APP_REDIRECT,
) {
  const redirectUrl = firstValue(value);

  if (!redirectUrl) {
    return fallback;
  }

  try {
    const url = new URL(redirectUrl, "https://flocknerd.com");

    if (
      url.pathname.startsWith("/auth/sign-in") ||
      url.pathname.startsWith("/auth/sign-up")
    ) {
      return fallback;
    }

    return onSite(`${url.pathname}${url.search}${url.hash}`, fallback);
  } catch {
    if (
      redirectUrl.startsWith("/auth/sign-in") ||
      redirectUrl.startsWith("/auth/sign-up")
    ) {
      return fallback;
    }

    return onSite(redirectUrl, fallback);
  }
}

export function getDefaultSignInRedirect(value?: string | string[]) {
  return normalizeAuthRedirectUrl(value, DEFAULT_APP_REDIRECT);
}

export function getDefaultSignUpRedirect() {
  return DEFAULT_SIGN_UP_REDIRECT;
}

