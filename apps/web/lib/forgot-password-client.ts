import type { PasswordFormState } from "./password-actions";

export async function requestPasswordReset(_state: PasswordFormState, form: FormData): Promise<PasswordFormState> {
  try {
    const response = await fetch("/api/auth/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ login: form.get("login") }),
      cache: "no-store",
      redirect: "error"
    });
    if (response.ok) return await response.json();
  } catch {
    // A lost response does not imply the email wasn't sent. Never retry a POST automatically.
  }

  return { ok: false, error: "Không thực hiện được lúc này. Vui lòng thử lại sau." };
}
