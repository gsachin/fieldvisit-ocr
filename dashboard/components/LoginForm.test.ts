// @vitest-environment jsdom
/** Flow 03: password visibility toggle, retained phone, cleared password and focus. */

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ loginAction: vi.fn() }));

vi.mock("@/app/login/actions", () => ({
  loginAction: (...args: unknown[]) => mocks.loginAction(...args),
}));

import { LOGIN_ERROR_COPY } from "@/lib/login";

import { LoginForm } from "./LoginForm";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let container: HTMLDivElement;
let root: Root;

function setInput(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value",
  )?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

beforeEach(async () => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.loginAction.mockReset();
  await act(async () => root.render(createElement(LoginForm)));
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("LoginForm (Flow 03)", () => {
  it("toggles password visibility with an accessible pressed button that does not submit", async () => {
    const password = container.querySelector<HTMLInputElement>("#password")!;
    const toggle = container.querySelector<HTMLButtonElement>(".login-eye")!;
    expect(toggle.type).toBe("button");
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    expect(toggle.getAttribute("aria-label")).toBe("Show password");
    expect(password.type).toBe("password");

    await act(async () => toggle.click());
    expect(password.type).toBe("text");
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    expect(toggle.getAttribute("aria-label")).toBe("Hide password");

    await act(async () => toggle.click());
    expect(password.type).toBe("password");
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    expect(mocks.loginAction).not.toHaveBeenCalled();
  });

  it("retains the phone number, clears the password, focuses password and shows error copy", async () => {
    const phone = container.querySelector<HTMLInputElement>("#phone")!;
    const password = container.querySelector<HTMLInputElement>("#password")!;
    const toggle = container.querySelector<HTMLButtonElement>(".login-eye")!;
    const form = container.querySelector("form")!;

    await act(async () => {
      setInput(phone, "+919812345678");
      setInput(password, "wrong-password");
      toggle.click();
    });
    expect(password.type).toBe("text");

    mocks.loginAction.mockImplementation(
      async (_prev: unknown, formData: FormData) => ({
        error: LOGIN_ERROR_COPY.invalid_credentials,
        phone: String(formData.get("phone") ?? ""),
        attempt: 1,
      }),
    );

    await act(async () => {
      form.requestSubmit();
    });

    expect(mocks.loginAction).toHaveBeenCalledTimes(1);
    const [, submitted] = mocks.loginAction.mock.calls[0];
    expect((submitted as FormData).get("phone")).toBe("+919812345678");
    expect((submitted as FormData).get("password")).toBe("wrong-password");

    expect(phone.value).toBe("+919812345678");
    expect(password.value).toBe("");
    expect(password.type).toBe("password");
    expect(document.activeElement).toBe(password);

    const alert = container.querySelector(".login-error");
    expect(alert?.getAttribute("role")).toBe("alert");
    expect(alert?.textContent).toContain(
      "The phone number or password is incorrect.",
    );
    expect(alert?.textContent).toContain("Check both and try again.");
    expect(container.textContent).toContain(
      "Check that Caps Lock is off and try again.",
    );
    expect(password.getAttribute("aria-invalid")).toBe("true");
    expect(password.getAttribute("aria-describedby")).toContain("login-error");
    expect(password.getAttribute("aria-describedby")).toContain(
      "password-hint",
    );
    expect(phone.getAttribute("aria-invalid")).toBe("true");
    expect(phone.getAttribute("aria-describedby")).toContain("login-error");
  });

  it("retains the phone number on validation errors", async () => {
    const phone = container.querySelector<HTMLInputElement>("#phone")!;
    const form = container.querySelector("form")!;

    await act(async () => {
      setInput(phone, "not a phone");
      setInput(
        container.querySelector<HTMLInputElement>("#password")!,
        "secret",
      );
    });
    mocks.loginAction.mockImplementation(
      async (_prev: unknown, formData: FormData) => ({
        error: {
          kind: "validation",
          title: "Enter a valid phone number.",
          detail: "",
        },
        phone: String(formData.get("phone") ?? ""),
        attempt: 1,
      }),
    );

    await act(async () => {
      form.requestSubmit();
    });

    expect(phone.value).toBe("not a phone");
    expect(container.querySelector(".login-error")?.textContent).toContain(
      "Enter a valid phone number.",
    );
  });
});
