import type { SupabaseClient } from "@supabase/supabase-js";
import {
  AccountAccessError,
  normalizeDisplayName,
  PASSWORD_RESET_PATH,
  validateNewPassword,
} from "../account-access";

type AccountClient = {
  auth: Pick<
    SupabaseClient["auth"],
    "getUser" | "updateUser" | "resetPasswordForEmail"
  >;
};

export async function requestAccountReset(
  client: AccountClient,
  email: string,
  origin: string,
) {
  const address = email.trim();
  if (address.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address))
    throw new AccountAccessError("Enter a valid email address.");
  const redirect = new URL(PASSWORD_RESET_PATH, origin);
  if (!["http:", "https:"].includes(redirect.protocol))
    throw new AccountAccessError("Account recovery is not configured.");
  const { error } = await client.auth.resetPasswordForEmail(address, {
    redirectTo: redirect.href,
  });
  if (error) throw error;
}

async function verifyAccount(
  client: AccountClient,
  expectedId: string,
  stillCurrent: () => boolean,
) {
  const { data, error } = await client.auth.getUser();
  if (error || data.user?.id !== expectedId || !stillCurrent())
    throw new AccountAccessError(
      "Your session changed or expired. Sign in again or request a fresh reset link.",
    );
}

export async function saveAccountDisplayName(
  client: AccountClient,
  expectedId: string,
  value: string,
  stillCurrent: () => boolean,
) {
  const name = normalizeDisplayName(value);
  await verifyAccount(client, expectedId, stillCurrent);
  const { data, error } = await client.auth.updateUser({
    data: { display_name: name },
  });
  if (error) throw error;
  if (data.user?.id !== expectedId || !stillCurrent())
    throw new AccountAccessError(
      "Your account changed. Reopen account settings.",
    );
  return name;
}

export async function updateAccountPassword(
  client: AccountClient,
  expectedId: string,
  password: string,
  confirmation: string,
  stillCurrent: () => boolean,
) {
  validateNewPassword(password, confirmation);
  await verifyAccount(client, expectedId, stillCurrent);
  const { data, error } = await client.auth.updateUser({ password });
  if (error) throw error;
  if (data.user?.id !== expectedId || !stillCurrent())
    throw new AccountAccessError("Your account changed. Reopen your account.");
}
