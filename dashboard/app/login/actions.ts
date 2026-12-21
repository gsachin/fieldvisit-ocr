"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { homeRouteForRoles } from "@/domain/access";
import { ApiError, apiPost } from "@/infrastructure/api";
import { SESSION_COOKIE } from "@/infrastructure/auth";
import {
  IDP_TOKEN_COOKIE,
  OIDC_NONCE_COOKIE,
  OIDC_PKCE_COOKIE,
  OIDC_STATE_COOKIE,
  buildAuthorizeUrl,
  createPkcePair,
  oidcConfig,
  randomToken,
} from "@/infrastructure/oidc";
import { SESSION_ABSOLUTE_SECONDS, sessionCookieOptions } from "@/infrastructure/session-policy";
import { loginSchema } from "@/domain/schemas";
import type { LoginResponse } from "@/domain/types";

export async function loginAction(formData: FormData) {
  const parsed = loginSchema.safeParse({
    phone: String(formData.get("phone") ?? ""),
    password: String(formData.get("password") ?? ""),
  });
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? "Enter your phone number and password.";
    redirect(`/login?error=${encodeURIComponent(message)}`);
  }
  const { phone, password } = parsed.data;

  let data: LoginResponse | null = null;
  try {
    data = await apiPost<LoginResponse>("/v1/auth/login", { phone, password });
  } catch (error) {
    const message =
      error instanceof ApiError && error.status === 401
        ? "The phone number or password is incorrect."
        : error instanceof ApiError
          ? error.message
          : "Sign in failed. Try again.";
    redirect(`/login?error=${encodeURIComponent(message)}`);
  }

  if (!data) {
    redirect("/login?error=Sign%20in%20failed.%20Try%20again.");
  }

  const store = await cookies();
  store.set(
    SESSION_COOKIE,
    data.access_token,
    sessionCookieOptions(Math.min(data.expires_in, SESSION_ABSOLUTE_SECONDS)),
  );
  redirect(homeRouteForRoles(data.user.roles));
}

export async function oidcLoginAction() {
  const config = oidcConfig();
  if (!config) {
    redirect("/login?error=Identity%20provider%20is%20not%20configured.");
  }
  const { verifier, challenge } = createPkcePair();
  const state = randomToken();
  const nonce = randomToken();
  const store = await cookies();
  const options = sessionCookieOptions(600);
  store.set(OIDC_PKCE_COOKIE, verifier, options);
  store.set(OIDC_STATE_COOKIE, state, options);
  store.set(OIDC_NONCE_COOKIE, nonce, options);
  redirect(
    await buildAuthorizeUrl(config.redirectUri, { state, nonce, challenge }),
  );
}

export async function logoutAction() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  store.delete(IDP_TOKEN_COOKIE);
  redirect("/login");
}
