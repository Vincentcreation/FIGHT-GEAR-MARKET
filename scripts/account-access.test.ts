import assert from "node:assert/strict";
import test from "node:test";
import {
  AccountAccessError,
  accountErrorMessage,
  normalizeDisplayName,
  readDisplayName,
  recoveryCallbackHasError,
  recoveryMarkerIsValid,
  RECOVERY_WINDOW_MS,
  validateNewPassword,
  signupRedirect,
} from "../src/lib/account-access";
import {
  createAccount,
  resendAccountConfirmation,
  requestAccountReset,
  saveAccountDisplayName,
  updateAccountPassword,
} from "../src/lib/supabase/account-access";

const password = "a test-only unique passphrase";
function clientDouble(
  options: {
    userId?: string;
    userError?: boolean;
    writeError?: unknown;
    beforeRead?: () => void;
  } = {},
) {
  const writes: unknown[] = [];
  const resets: unknown[] = [];
  let reads = 0;
  const client = {
    auth: {
      getUser: async () => {
        reads++;
        options.beforeRead?.();
        return {
          data: {
            user: options.userError
              ? null
              : { id: options.userId ?? "buyer-a" },
          },
          error: options.userError ? new Error("Expired") : null,
        };
      },
      updateUser: async (attributes: unknown) => {
        writes.push(attributes);
        return {
          data: { user: { id: options.userId ?? "buyer-a" } },
          error: options.writeError ?? null,
        };
      },
      resetPasswordForEmail: async (...args: unknown[]) => {
        resets.push(args);
        return { data: {}, error: options.writeError ?? null };
      },
    },
  } as unknown as Parameters<typeof saveAccountDisplayName>[0];
  return { client, writes, resets, reads: () => reads };
}

test("profile names support international names and normalize spacing", () => {
  assert.equal(
    normalizeDisplayName("  Vincent   Lapierre  "),
    "Vincent Lapierre",
  );
  assert.equal(normalizeDisplayName("นักสู้ Québec"), "นักสู้ Québec");
});
test("empty, long and control-bearing profile names are rejected", () => {
  for (const name of [" ", "a".repeat(81), "Name\nOther", "Name\u0000"])
    assert.throws(() => normalizeDisplayName(name), AccountAccessError);
});
test("untrusted profile metadata falls back to an empty display name", () => {
  for (const value of [null, 3, {}, ["Admin"], "a".repeat(81)])
    assert.equal(readDisplayName(value), "");
});
test("passwords require matching 12–128 character values without trimming", () => {
  assert.throws(() => validateNewPassword("short", "short"));
  assert.throws(
    () => validateNewPassword(password, password + "x"),
    /do not match/,
  );
  assert.throws(() => validateNewPassword("a".repeat(129), "a".repeat(129)));
  validateNewPassword(" " + password, " " + password);
});
test("recovery markers belong to the same user and expire at the exact deadline", () => {
  const now = 123456;
  assert(
    recoveryMarkerIsValid(
      { userId: "a", expiresAt: now + RECOVERY_WINDOW_MS },
      "a",
      now,
    ),
  );
  for (const value of [
    null,
    {},
    { userId: "b", expiresAt: now + 1 },
    { userId: "a", expiresAt: now },
    { userId: "a", expiresAt: now + RECOVERY_WINDOW_MS + 1 },
    { userId: "a", expiresAt: "later" },
    { userId: "a", expiresAt: NaN },
  ])
    assert.equal(recoveryMarkerIsValid(value, "a", now), false);
});
test("callback errors are recognized without exposing their descriptions", () => {
  assert(recoveryCallbackHasError("?error_code=otp_expired", ""));
  assert(
    recoveryCallbackHasError(
      "",
      "#error=access_denied&error_description=private",
    ),
  );
  assert.equal(
    recoveryCallbackHasError("", "#type=recovery&access_token=test-only"),
    false,
  );
});
test("reset requests trim the email and use the fixed recovery route", async () => {
  const fake = clientDouble();
  await requestAccountReset(
    fake.client,
    " buyer@example.test ",
    "https://fgm.example/ignored?next=https://other.test",
  );
  assert.deepEqual(fake.resets, [
    [
      "buyer@example.test",
      { redirectTo: "https://fgm.example/account/update-password" },
    ],
  ]);
  assert.equal(fake.reads(), 0);
  assert.deepEqual(fake.writes, []);
});
test("invalid emails and origins never call the reset API", async () => {
  const fake = clientDouble();
  for (const email of [
    "no-address",
    "a@",
    "a @example.test",
    "a".repeat(255) + "@example.test",
  ])
    await assert.rejects(
      requestAccountReset(fake.client, email, "https://fgm.example"),
    );
  await assert.rejects(
    requestAccountReset(fake.client, "a@example.test", "file:///tmp/"),
  );
  assert.deepEqual(fake.resets, []);
});
test("reset API errors are surfaced through generic messages, never account-existence details", async () => {
  const hidden = {
    code: "user_not_found",
    message: "private@example.test missing",
  };
  const fake = clientDouble({ writeError: hidden });
  await assert.rejects(
    requestAccountReset(
      fake.client,
      "buyer@example.test",
      "https://fgm.example",
    ),
  );
  assert.equal(
    accountErrorMessage(hidden, "reset"),
    "Could not request a reset link. Try again in a moment.",
  );
});
test("profile saves send only display_name, never roles, email or brand permissions", async () => {
  const fake = clientDouble();
  assert.equal(
    await saveAccountDisplayName(
      fake.client,
      "buyer-a",
      "  Fighter A ",
      () => true,
    ),
    "Fighter A",
  );
  assert.deepEqual(fake.writes, [{ data: { display_name: "Fighter A" } }]);
  assert.equal(fake.reads(), 1);
});
test("invalid profile input never starts a network read or write", async () => {
  const fake = clientDouble();
  await assert.rejects(
    saveAccountDisplayName(fake.client, "buyer-a", "", () => true),
  );
  assert.equal(fake.reads(), 0);
  assert.deepEqual(fake.writes, []);
});
test("expired and different-user sessions cannot update a profile", async () => {
  for (const options of [{ userError: true }, { userId: "buyer-b" }]) {
    const fake = clientDouble(options);
    await assert.rejects(
      saveAccountDisplayName(fake.client, "buyer-a", "Fighter", () => true),
      /session changed or expired/,
    );
    assert.deepEqual(fake.writes, []);
  }
});
test("an account switch while user verification is pending prevents profile writes", async () => {
  let current = true;
  const fake = clientDouble({
    beforeRead: () => {
      current = false;
    },
  });
  await assert.rejects(
    saveAccountDisplayName(fake.client, "buyer-a", "Fighter", () => current),
  );
  assert.deepEqual(fake.writes, []);
});
test("a lost profile acknowledgement asks for reload before retrying", async () => {
  const fake = clientDouble({ writeError: new Error("Network") });
  await assert.rejects(
    saveAccountDisplayName(fake.client, "buyer-a", "Fighter", () => true),
  );
  assert.equal(fake.writes.length, 1);
  assert.match(
    accountErrorMessage(new Error("Network"), "profile"),
    /Reload your account/,
  );
});
test("password update validates the authenticated owner and sends only the password", async () => {
  const fake = clientDouble();
  await updateAccountPassword(
    fake.client,
    "buyer-a",
    password,
    password,
    () => true,
  );
  assert.deepEqual(fake.writes, [{ password }]);
  assert.equal(fake.reads(), 1);
});
test("mismatched passwords never call Auth", async () => {
  const fake = clientDouble();
  await assert.rejects(
    updateAccountPassword(
      fake.client,
      "buyer-a",
      password,
      password + "x",
      () => true,
    ),
  );
  assert.equal(fake.reads(), 0);
  assert.deepEqual(fake.writes, []);
});
test("expired recovery or a user switch prevents password writes", async () => {
  const fake = clientDouble();
  await assert.rejects(
    updateAccountPassword(
      fake.client,
      "buyer-a",
      password,
      password,
      () => false,
    ),
  );
  assert.deepEqual(fake.writes, []);
});
test("password errors retain no credentials and distinguish policy/rate-limit messages", () => {
  assert.match(
    accountErrorMessage({ code: "weak_password" }, "password"),
    /stronger password/,
  );
  assert.match(
    accountErrorMessage({ code: "same_password" }, "password"),
    /different password/,
  );
  assert.match(
    accountErrorMessage({ code: "over_email_send_rate_limit" }, "reset"),
    /Wait a few minutes/,
  );
  assert.doesNotMatch(
    accountErrorMessage(new Error(password), "password"),
    new RegExp(password),
  );
});

function signupDouble(options: { session?: boolean; error?: unknown } = {}) {
  const signups: unknown[] = [];
  const confirmations: unknown[] = [];
  const client = { auth: {
    signUp: async (attributes: unknown) => {
      signups.push(attributes);
      return { data: { session: options.session ? { user: { id: "buyer-a" } } : null }, error: options.error ?? null };
    },
    resend: async (attributes: unknown) => {
      confirmations.push(attributes);
      return { error: options.error ?? null };
    },
  } } as unknown as Parameters<typeof createAccount>[0];
  return { client, signups, confirmations };
}

test("buyer and supplier signup trim email, preserve passwords and assign no roles", async () => {
  const fake = signupDouble();
  for (const destination of ["account", "sell"] as const) {
    assert.equal(await createAccount(fake.client, " fighter@example.test ", " " + password,
      "https://fgm.example/ignored?next=https://other.test", destination), "confirmation_required");
    assert.deepEqual(fake.signups.at(-1), {
      email: "fighter@example.test", password: " " + password,
      options: { emailRedirectTo: "https://fgm.example/" + destination },
    });
  }
  assert.equal(await createAccount(signupDouble({ session: true }).client, "a@example.test",
    password, "https://fgm.example", "account"), "signed_in");
});

test("invalid signup email, password and origin never call Auth", async () => {
  const fake = signupDouble();
  for (const email of ["no-address", "a @example.test", "a".repeat(255) + "@example.test"])
    await assert.rejects(createAccount(fake.client, email, password, "https://fgm.example", "sell"));
  for (const value of ["short", "a".repeat(129)])
    await assert.rejects(createAccount(fake.client, "a@example.test", value, "https://fgm.example", "sell"));
  for (const origin of ["javascript:alert(1)", "ftp://fgm.example", "https://user:secret@fgm.example"])
    await assert.rejects(createAccount(fake.client, "a@example.test", password, origin, "sell"));
  assert.deepEqual(fake.signups, []);
});

test("resending confirmation uses only the existing-signup API and fixed destinations", async () => {
  const fake = signupDouble();
  for (const destination of ["account", "sell"] as const) {
    await resendAccountConfirmation(fake.client, " fighter@example.test ", "https://fgm.example", destination);
    assert.deepEqual(fake.confirmations.at(-1), {
      type: "signup", email: "fighter@example.test",
      options: { emailRedirectTo: "https://fgm.example/" + destination },
    });
  }
  assert.deepEqual(fake.signups, []);
  assert.equal(signupRedirect("https://fgm.example", "https://other.test" as "sell"), "https://fgm.example/sell");
});

test("invalid confirmation requests never call Auth or create an account", async () => {
  const fake = signupDouble();
  await assert.rejects(resendAccountConfirmation(fake.client, "invalid", "https://fgm.example", "account"));
  await assert.rejects(resendAccountConfirmation(fake.client, "a@example.test", "file:///tmp/fgm", "account"));
  assert.deepEqual(fake.confirmations, []);
  assert.deepEqual(fake.signups, []);
});

test("Auth signup and confirmation failures propagate for safe UI handling", async () => {
  const error = { code: "over_email_send_rate_limit", message: "private-mailbox-detail" };
  const fake = signupDouble({ error });
  await assert.rejects(createAccount(fake.client, "a@example.test", password, "https://fgm.example", "sell"), (value) => value === error);
  await assert.rejects(resendAccountConfirmation(fake.client, "a@example.test", "https://fgm.example", "sell"), (value) => value === error);
  for (const action of ["signup", "signin", "confirmation"] as const) {
    assert.match(accountErrorMessage(error, action), /Wait a few minutes/);
    assert.doesNotMatch(accountErrorMessage(error, action), /private-mailbox-detail/);
  }
  assert.equal(accountErrorMessage({ code: "user_not_found" }, "signin"),
    accountErrorMessage({ code: "email_not_confirmed" }, "signin"));
});
