"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { ApiError, apiPost } from "@/infrastructure/api";
import { SESSION_COOKIE } from "@/infrastructure/auth";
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
  redirect("/queue");
}

export async function logoutAction() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  redirect("/login");
}
