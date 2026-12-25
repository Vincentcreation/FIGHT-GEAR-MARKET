import type { SupabaseClient } from "@supabase/supabase-js";
import {
  AccountAccessError,
  accountRedirect,
  normalizeAccountEmail,
  normalizeDisplayName,
  PASSWORD_RESET_PATH,
  signupRedirect,
  validateNewPassword,
  type SignupDestination,
} from "../account-access";

type AccountClient = {
  auth: Pick<
    SupabaseClient["auth"],
    "getUser" | "updateUser" | "resetPasswordForEmail"
  >;
};

type SignupClient = {
  auth: Pick<SupabaseClient["auth"], "signUp" | "resend">;
};

export async function createAccount(
  client: SignupClient,
  email: string,
  password: string,
  origin: string,
  destination: SignupDestination,
): Promise<"signed_in" | "confirmation_required"> {
  const address = normalizeAccountEmail(email);
  validateNewPassword(password, password);
  const { data, error } = await client.auth.signUp({
    email: address,
    password,
    options: { emailRedirectTo: signupRedirect(origin, destination) },
  });
  if (error) throw error;
  // The provider may obfuscate existing users. Never infer account existence
  // or grant supplier access from the signup response or user metadata.
  return data.session ? "signed_in" : "confirmation_required";
}

export async function resendAccountConfirmation(
  client: SignupClient,
  email: string,
  origin: string,
  destination: SignupDestination,
) {
  const address = normalizeAccountEmail(email);
  const { error } = await client.auth.resend({
    type: "signup",
    email: address,
    options: { emailRedirectTo: signupRedirect(origin, destination) },
  });
  if (error) throw error;
}

export async function requestAccountReset(
  client: AccountClient,
  email: string,
  origin: string,
) {
  const address = normalizeAccountEmail(email);
  const { error } = await client.auth.resetPasswordForEmail(address, {
    redirectTo: accountRedirect(origin, PASSWORD_RESET_PATH),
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
