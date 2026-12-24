export const PASSWORD_RESET_PATH = "/account/update-password";
export const RECOVERY_WINDOW_MS = 30 * 60 * 1000;
export const RECOVERY_STORAGE_KEY = "fgm-password-recovery";

export type AccountActionResult = { ok: true } | { ok: false; message: string };
export type SignupDestination = "sell" | "account";

export class AccountAccessError extends Error {}

export function normalizeAccountEmail(value: string) {
  const address = value.trim();
  if (address.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address))
    throw new AccountAccessError("Enter a valid email address.");
  return address;
}

export function accountRedirect(origin: string, path: string) {
  const redirect = new URL(path, origin);
  if (
    !["http:", "https:"].includes(redirect.protocol) ||
    redirect.username ||
    redirect.password
  )
    throw new AccountAccessError("Account access is not configured.");
  return redirect.href;
}

export function signupRedirect(origin: string, destination: SignupDestination) {
  return accountRedirect(origin, destination === "account" ? "/account" : "/sell");
}

export function normalizeDisplayName(value: string): string {
  const name = value.trim().replace(/\s+/g, " ");
  if (/[\u0000-\u001f\u007f]/.test(value) || !name || name.length > 80)
    throw new AccountAccessError(
      "Enter a profile name between 1 and 80 characters.",
    );
  return name;
}

export function readDisplayName(value: unknown): string {
  if (typeof value !== "string") return "";
  try {
    return normalizeDisplayName(value);
  } catch {
    return "";
  }
}

export function validateNewPassword(password: string, confirmation: string) {
  if (password.length < 12 || password.length > 128)
    throw new AccountAccessError(
      "Use a password between 12 and 128 characters.",
    );
  if (password !== confirmation)
    throw new AccountAccessError("The passwords do not match.");
}

export function recoveryMarkerIsValid(
  value: unknown,
  userId: string,
  now: number,
) {
  if (!value || typeof value !== "object") return false;
  const marker = value as { userId?: unknown; expiresAt?: unknown };
  return (
    marker.userId === userId &&
    typeof marker.expiresAt === "number" &&
    Number.isFinite(marker.expiresAt) &&
    marker.expiresAt > now &&
    marker.expiresAt <= now + RECOVERY_WINDOW_MS
  );
}

export function recoveryCallbackHasError(search: string, hash: string) {
  return [search.replace(/^\?/, ""), hash.replace(/^#/, "")].some((value) => {
    const params = new URLSearchParams(value);
    return (
      params.has("error") ||
      params.has("error_code") ||
      params.has("error_description")
    );
  });
}

export function accountErrorMessage(
  error: unknown,
  action: "reset" | "profile" | "password" | "signup" | "signin" | "confirmation",
) {
  if (error instanceof AccountAccessError) return error.message;
  const code =
    error && typeof error === "object" && "code" in error ? error.code : "";
  if (
    ["over_request_rate_limit", "over_email_send_rate_limit"].includes(
      String(code),
    )
  )
    return "Too many attempts. Wait a few minutes before trying again.";
  if (action === "reset")
    return "Could not request a reset link. Try again in a moment.";
  if (action === "profile")
    return "The profile change could not be confirmed. Reload your account to check the saved name before trying again.";
  if (action === "confirmation")
    return "Could not request a confirmation email. Try again in a moment.";
  if (action === "signin")
    return "Could not sign in. Check your email and password, confirm your email if needed, and try again.";
  if (code === "weak_password")
    return "This password does not meet the account requirements. Choose a stronger password.";
  if (action === "signup")
    return "Could not create the account. Try signing in or use a different password.";
  if (code === "same_password")
    return "Choose a different password from your current one.";
  return "The password change could not be confirmed. Try signing in with the new password, or request a fresh reset link.";
}
