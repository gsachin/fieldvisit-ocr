export const SESSION_COOKIE = process.env.SESSION_COOKIE ?? "anita_session";
export const SESSION_ABSOLUTE_SECONDS = 8 * 60 * 60;
export const SESSION_IDLE_SECONDS = 30 * 60;

export type SessionCookieOptions = {
  httpOnly: true;
  sameSite: "lax" | "strict";
  secure: boolean;
  path: string;
  maxAge: number;
};

export function sessionCookieOptions(
  maxAgeSeconds = SESSION_ABSOLUTE_SECONDS,
): SessionCookieOptions {
  const secureOverride = process.env.SESSION_COOKIE_SECURE;
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: secureOverride
      ? secureOverride.toLowerCase() === "true"
      : process.env.NODE_ENV === "production",
    path: "/",
    maxAge: Math.max(0, Math.min(maxAgeSeconds, SESSION_ABSOLUTE_SECONDS)),
  };
}
