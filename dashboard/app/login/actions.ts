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
import {
  INITIAL_LOGIN_FORM_STATE,
  LOGIN_ERROR_COPY,
  loginErrorForApi,
  validationLoginError,
  type LoginFormState,
} from "@/lib/login";
import { loginSchema } from "@/domain/schemas";
import type { LoginResponse } from "@/domain/types";

// Flow 03: errors are returned as form state (not query text) so the phone
// number is retained, the password stays cleared, and no URL-spoofable copy
// is echoed. Successful sign-in still sets the session cookie and redirects.
export async function loginAction(
  prevState: LoginFormState = INITIAL_LOGIN_FORM_STATE,
  formData: FormData,
): Promise<LoginFormState> {
  const rawPhone = String(formData.get("phone") ?? "");
  const attempt = (prevState?.attempt ?? 0) + 1;
  const parsed = loginSchema.safeParse({
    phone: rawPhone,
    password: String(formData.get("password") ?? ""),
  });
  if (!parsed.success) {
    const message =
      parsed.error.issues[0]?.message ?? "Enter your phone number and password.";
    return {
      error: validationLoginError(message),
      phone: rawPhone,
      attempt,
    };
  }
  const { phone, password } = parsed.data;

  let data: LoginResponse;
  try {
    data = await apiPost<LoginResponse>("/v1/auth/login", { phone, password });
  } catch (error) {
    return {
      error:
        error instanceof ApiError
          ? loginErrorForApi({ status: error.status, code: error.code })
          : LOGIN_ERROR_COPY.sign_in_failed,
      phone: rawPhone,
      attempt,
    };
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
    redirect("/login?error=oidc_unavailable");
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
  store.delete(OIDC_PKCE_COOKIE);
  store.delete(OIDC_STATE_COOKIE);
  store.delete(OIDC_NONCE_COOKIE);
  redirect("/login?loggedout=1");
}
