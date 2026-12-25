import assert from "node:assert/strict";
import { chromium } from "playwright";

// Disposable browser contexts and a loopback HTTP double. No real accounts or email.
const base = process.env.BASE_URL || "http://127.0.0.1:3000";
const connected = process.env.NEXT_PUBLIC_FGM_DATA_MODE === "supabase";
const browser = await chromium.launch({ headless: true });
const pageErrors = [];
let activePage;
const accounts = [
  {
    id: "00000000-0000-4000-8000-000000000071",
    email: "access-buyer@example.test",
    name: "Buyer Fighter",
    role: null,
    password: "original-test-password",
  },
  {
    id: "00000000-0000-4000-8000-000000000072",
    email: "access-supplier@example.test",
    name: "Supplier Fighter",
    role: "supplier",
    password: "original-test-password",
  },
];
const user = (a) => ({
  id: a.id,
  email: a.email,
  aud: "authenticated",
  role: "authenticated",
  app_metadata: { provider: "email" },
  user_metadata: { display_name: a.name },
  created_at: "2026-01-01T00:00:00Z",
});
let fault = "";
const authWrites = [];
const resets = [];
const signups = [];
const confirmations = [];
const requestTrace = [];
let dataWrites = 0;
const sessions = new Map(accounts.map((a) => ["access-test-" + a.id, a]));
async function api(route) {
  const request = route.request();
  const url = new URL(request.url());
  const method = request.method();
  requestTrace.push({ method, path: url.pathname, fault });
  const account = sessions.get(
    request.headers().authorization?.replace("Bearer ", ""),
  );
  const headers = {
    "x-supabase-api-version": "2024-01-01",
    "access-control-allow-origin": "*",
    "access-control-expose-headers": "x-supabase-api-version",
    "access-control-allow-headers":
      "authorization,apikey,content-type,x-client-info,x-supabase-api-version,prefer,accept,cache-control",
    "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
  };
  const reply = (data, status = 200) =>
    route.fulfill({
      status,
      headers,
      contentType: "application/json",
      body: JSON.stringify(data),
    });
  if (method === "OPTIONS") return route.fulfill({ status: 204, headers });
  if (url.pathname === "/auth/v1/signup") {
    assert.equal(method, "POST");
    const body = request.postDataJSON();
    signups.push(body);
    assert.equal(body.password, "test-only-password");
    assert.deepEqual(body.data, {});
    assert.equal(url.searchParams.get("redirect_to"), base + (body.email.startsWith("buyer-") ? "/account" : "/sell"));
    return reply({ id: "00000000-0000-4000-8000-000000000073", email: body.email,
      aud: "authenticated", role: "authenticated", user_metadata: {}, identities: [] });
  }
  if (url.pathname === "/auth/v1/resend") {
    assert.equal(method, "POST");
    const body = request.postDataJSON();
    assert.equal(body.type, "signup");
    assert(!body.data && !body.password, "Resending must not create accounts or assign roles");
    assert.equal(url.searchParams.get("redirect_to"), base + (body.email.startsWith("buyer-") ? "/account" : "/sell"));
    confirmations.push(body.email);
    if (fault === "rate") return reply({ code: "over_email_send_rate_limit", msg: "private-provider-error" }, 429);
    return reply({}); // Same response for known and unknown addresses.
  }
  if (url.pathname === "/auth/v1/recover") {
    assert.equal(method, "POST");
    assert.equal(
      url.searchParams.get("redirect_to"),
      base + "/account/update-password",
    );
    const body = request.postDataJSON();
    assert.deepEqual(Object.keys(body).sort(), [
      "code_challenge",
      "code_challenge_method",
      "email",
      "gotrue_meta_security",
    ]);
    assert.equal(body.code_challenge, null);
    assert.equal(body.code_challenge_method, null);
    assert.deepEqual(body.gotrue_meta_security, {});
    resets.push(body.email);
    if (fault === "rate")
      return reply(
        { code: "over_email_send_rate_limit", msg: "Email rate limit" },
        429,
      );
    return reply({}); // Identical known/unknown account response.
  }
  if (url.pathname === "/auth/v1/token") {
    const body = request.postDataJSON();
    const selected = accounts.find(
      (a) => a.email === body.email && a.password === body.password,
    );
    if (!selected) return reply({ msg: "Invalid credentials" }, 400);
    return reply({
      access_token: "access-test-" + selected.id,
      refresh_token: "test-refresh",
      token_type: "bearer",
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: user(selected),
    });
  }
  if (url.pathname === "/auth/v1/logout")
    return route.fulfill({ status: 204, headers });
  if (url.pathname === "/auth/v1/user") {
    if (!account || fault === "expired")
      return reply({ code: "bad_jwt", msg: "Expired test session" }, 401);
    if (method === "GET") return reply(user(account));
    assert.equal(method, "PUT");
    const body = request.postDataJSON();
    authWrites.push({ id: account.id, body });
    if (body.data) {
      assert.deepEqual(Object.keys(body).sort(), [
        "code_challenge",
        "code_challenge_method",
        "data",
      ]);
      assert.deepEqual(Object.keys(body.data), ["display_name"]);
      account.name = body.data.display_name;
      if (fault === "lost-profile")
        return reply({ msg: "Response lost after commit" }, 400);
    } else {
      assert.deepEqual(Object.keys(body).sort(), [
        "code_challenge",
        "code_challenge_method",
        "password",
      ]);
      if (fault === "weak")
        return reply({ code: "weak_password", msg: "Weak test password" }, 422);
      account.password = body.password;
    }
    return reply(user(account));
  }
  if (url.pathname.startsWith("/rest/v1/")) {
    if (method !== "GET") dataWrites++;
    assert.equal(
      method,
      "GET",
      "Account settings must not write marketplace roles, brands, orders or support",
    );
    if (url.pathname.endsWith("/marketplace_accounts"))
      return reply(
        account?.role
          ? {
              user_id: account.id,
              role: account.role,
              name: "Trusted supplier contact",
              brand_id: "test-brand",
            }
          : null,
      );
    return reply([]);
  }
  throw new Error(
    "Unexpected account test request: " + method + " " + url.pathname,
  );
}
async function pageAt(path, width = 1440) {
  const context = await browser.newContext({
    viewport: { width, height: 950 },
  });
  context.setDefaultTimeout(12000);
  context.setDefaultNavigationTimeout(20000);
  await context.route(
    "http://127.0.0.1:54321/**",
    connected
      ? api
      : () => {
          throw new Error("Demo must not contact Auth");
        },
  );
  const page = await context.newPage();
  activePage = page;
  page.on("pageerror", (e) => pageErrors.push(e.message));
  await page.goto(base + path, { waitUntil: "networkidle" });
  return page;
}
async function fits(page, width) {
  await page.setViewportSize({ width, height: 950 });
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    "Account page must fit viewport " + width,
  );
}
async function login(page, account) {
  await page.goto(base + "/account", { waitUntil: "networkidle" });
  await page.getByLabel("Email", { exact: true }).fill(account.email);
  await page.getByLabel("Password", { exact: true }).fill(account.password);
  await page
    .getByRole("button", { name: "Sign in as buyer", exact: true })
    .click();
  await page.waitForURL("**/requests");
}
async function recovery(page, account) {
  const hash = new URLSearchParams({
    access_token: "access-test-" + account.id,
    refresh_token: "test-refresh",
    token_type: "bearer",
    expires_in: "3600",
    type: "recovery",
  });
  await page.goto(base + "/account/update-password#" + hash.toString(), {
    waitUntil: "networkidle",
  });
  await page.getByLabel("New password", { exact: true }).waitFor();
  assert.equal(
    new URL(page.url()).hash,
    "",
    "Auth callback credentials are removed from the URL",
  );
}
async function fillPasswords(page, first, second = first) {
  await page.getByLabel("New password", { exact: true }).fill(first);
  await page.getByLabel("Confirm new password", { exact: true }).fill(second);
  await page
    .getByRole("button", { name: "Update password", exact: true })
    .click();
}

try {
  if (!connected) {
    const page = await pageAt("/account/settings", 375);
    await page
      .getByRole("heading", { name: "Sign in to your account", exact: true })
      .waitFor();
    await page
      .getByRole("link", { name: "Continue to sign in", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Use buyer demo", exact: true })
      .click();
    await page.waitForURL("**/requests");
    await page.goto(base + "/account/settings", { waitUntil: "networkidle" });
    await page
      .getByLabel("Profile name", { exact: true })
      .fill("  Preview Fighter  ");
    await page
      .getByRole("button", { name: "Save profile", exact: true })
      .click();
    await page
      .getByRole("status")
      .filter({ hasText: "Demo profile saved" })
      .waitFor();
    await fits(page, 375);
    await fits(page, 1440);
    await page.reload({ waitUntil: "networkidle" });
    assert.equal(
      await page.getByLabel("Profile name", { exact: true }).inputValue(),
      "Preview Fighter",
    );
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    assert.equal(
      await page
        .getByRole("textbox", { name: "Profile name", exact: true })
        .count(),
      0,
    );
    await page.goto(base + "/portal", { waitUntil: "networkidle" });
    await page
      .getByRole("button", { name: /Nak Muay Forge supplier/i })
      .click();
    await page.waitForURL("**/supplier");
    await page.goto(base + "/account/settings", { waitUntil: "networkidle" });
    assert.equal(
      await page.getByLabel("Profile name", { exact: true }).inputValue(),
      "",
      "Profile stays with its demo identity",
    );
    assert.equal(
      await page.getByText("Preview Fighter", { exact: true }).count(),
      0,
    );
    for (const path of [
      "/account/forgot-password",
      "/account/update-password",
    ]) {
      await page.goto(base + path, { waitUntil: "networkidle" });
      await page
        .getByRole("heading", {
          name: path.endsWith("forgot-password")
            ? "Password recovery preview"
            : "Demo accounts have no password",
          exact: true,
        })
        .waitFor();
      assert.equal(
        await page
          .locator('input[type="password"],input[type="email"]')
          .count(),
        0,
      );
      await fits(page, 375);
    }
    await page.goto(base + "/account/confirm-email", { waitUntil: "networkidle" });
    await page.getByText("This local demo does not send emails.", { exact: false }).waitFor();
    assert.equal(await page.locator('input[type="email"]').count(), 0);
    await fits(page, 375);
    await fits(page, 1440);
    console.log(
      "ACCOUNT DEMO PASSED — profile persistence, account isolation, sign-out, 375/1440px and no Auth/email calls",
    );
  } else {
    for (const width of [375, 1440]) {
      for (const destination of ["account", "sell"]) {
        const signupPage = await pageAt("/" + destination, width);
        await signupPage.clock.install();
        if (destination === "account") await signupPage.getByRole("button", { name: "New here? Create an account", exact: true }).click();
        const email = `${destination === "account" ? "buyer" : "supplier"}-${width}@example.test`;
        await signupPage.getByLabel("Email", { exact: true }).fill(email);
        await signupPage.getByLabel("Password", { exact: true }).fill("test-only-password");
        await signupPage.getByLabel("Confirm password", { exact: true }).fill("different-test-password");
        const create = signupPage.getByRole("button", { name: destination === "account" ? "Create buyer account" : "Create account", exact: true });
        const before = signups.length;
        await create.click();
        await signupPage.getByText("The passwords do not match.", { exact: true }).waitFor();
        assert.equal(signups.length, before, "Mismatched passwords must not contact Auth");
        await signupPage.getByLabel("Confirm password", { exact: true }).fill("test-only-password");
        await create.click();
        await signupPage.getByRole("heading", { name: "Confirm your email", exact: true }).waitFor();
        assert.equal(signups.length, before + 1);
        assert.equal(await signupPage.locator('input[type="password"]').count(), 0);
        assert.equal(await signupPage.getByLabel("Confirmation email", { exact: true }).inputValue(), email);
        assert.equal(await signupPage.getByTestId("supplier-application-form").count(), 0);
        assert(await signupPage.getByRole("button", { name: /Resend available in/ }).isDisabled());
        await signupPage.clock.fastForward(61_000);
        await signupPage.getByRole("button", { name: "Resend confirmation email", exact: true }).click();
        await signupPage.getByRole("status").filter({ hasText: "If this account needs confirmation" }).waitFor();
        assert.equal(confirmations.at(-1), email);
        assert.equal(signups.length, before + 1, "Resending must not recreate an account");
        assert(await signupPage.getByRole("button", { name: /Resend available in/ }).isDisabled());
        await fits(signupPage, width);
        await signupPage.getByRole("button", { name: "Use a different email to create an account", exact: true }).click();
        assert.equal(await signupPage.getByLabel("Email", { exact: true }).inputValue(), "");
        assert.equal(await signupPage.getByLabel("Password", { exact: true }).inputValue(), "");
        await signupPage.goto(base + "/requests", { waitUntil: "networkidle" });
        await signupPage.getByRole("heading", { name: "Your private requests", exact: true }).waitFor();
        await signupPage.context().close();
      }
    }
    const confirmationPage = await pageAt("/account/confirm-email?for=sell", 375);
    await confirmationPage.getByLabel("Confirmation email", { exact: true }).fill(accounts[1].email);
    await confirmationPage.getByRole("button", { name: "Resend confirmation email", exact: true }).click();
    const confirmationMessage = await confirmationPage.getByRole("status").filter({ hasText: "If this account needs confirmation" }).innerText();
    await confirmationPage.reload({ waitUntil: "networkidle" });
    await confirmationPage.getByLabel("Confirmation email", { exact: true }).fill("unknown@example.test");
    await confirmationPage.getByRole("button", { name: "Resend confirmation email", exact: true }).click();
    assert.equal(await confirmationPage.getByRole("status").filter({ hasText: "If this account needs confirmation" }).innerText(), confirmationMessage);
    fault = "rate";
    await confirmationPage.reload({ waitUntil: "networkidle" });
    await confirmationPage.getByLabel("Confirmation email", { exact: true }).fill("unknown@example.test");
    await confirmationPage.getByRole("button", { name: "Resend confirmation email", exact: true }).click();
    await confirmationPage.getByRole("alert").filter({ hasText: "Too many attempts" }).waitFor();
    assert(!(await confirmationPage.locator("main").innerText()).includes("private-provider-error"));
    fault = "";
    await confirmationPage.context().close();
    for (const destination of ["account", "sell"]) {
      const expired = await pageAt(`/${destination}#error=access_denied&error_code=otp_expired&error_description=private-mailbox-detail`, 375);
      await expired.getByRole("alert").filter({ hasText: "This confirmation link has expired" }).waitFor();
      assert.equal(new URL(expired.url()).hash, "");
      assert(!(await expired.locator("main").innerText()).includes("private-mailbox-detail"));
      await expired.getByRole("link", { name: "Request a confirmation email", exact: true }).click();
      await expired.getByRole("heading", { name: "Confirm your email", exact: true }).waitFor();
      await fits(expired, 375);
      await fits(expired, 1440);
      const confirmedUser = destination === "account" ? accounts[0] : accounts[1];
      const callback = new URLSearchParams({
        access_token: "access-test-" + confirmedUser.id,
        refresh_token: "test-refresh", token_type: "bearer",
        expires_in: "3600", type: "signup",
      });
      await expired.goto(base + "/" + destination + "#" + callback, { waitUntil: "networkidle" });
      assert.equal(new URL(expired.url()).hash, "", "SDK consumes confirmation credentials");
      await expired.goto(base + "/account/settings", { waitUntil: "networkidle" });
      await expired.getByLabel("Profile name", { exact: true }).waitFor();
      assert.equal(await expired.getByLabel("Profile name", { exact: true }).inputValue(), confirmedUser.name);
      await expired.reload({ waitUntil: "networkidle" });
      assert.equal(await expired.getByLabel("Profile name", { exact: true }).inputValue(), confirmedUser.name);
      await expired.context().close();
    }
    const page = await pageAt("/account/forgot-password", 375);
    await page
      .getByLabel("Email address", { exact: true })
      .fill(accounts[0].email);
    await page
      .getByRole("button", { name: "Send reset link", exact: true })
      .click();
    const success = page
      .getByRole("status")
      .filter({ hasText: "If an account uses that email" });
    await success.waitFor();
    const knownMessage = await success.innerText();
    assert.equal(resets.length, 1);
    assert(
      await page.getByRole("button", { name: /Request again in/ }).isDisabled(),
    );
    await fits(page, 375);
    await fits(page, 1440);
    await page.reload({ waitUntil: "networkidle" });
    await page
      .getByLabel("Email address", { exact: true })
      .fill("unknown@example.test");
    await page
      .getByRole("button", { name: "Send reset link", exact: true })
      .click();
    await success.waitFor();
    assert.equal(await success.innerText(), knownMessage);
    fault = "rate";
    await page.reload({ waitUntil: "networkidle" });
    await page
      .getByLabel("Email address", { exact: true })
      .fill(accounts[0].email);
    await page
      .getByRole("button", { name: "Send reset link", exact: true })
      .click();
    await page
      .getByRole("alert")
      .filter({ hasText: "Too many attempts" })
      .waitFor();
    fault = "";
    await page.goto(
      base +
        "/account/update-password#error=access_denied&error_code=otp_expired&error_description=private-test-detail",
      { waitUntil: "networkidle" },
    );
    await page
      .getByRole("heading", { name: "Open a fresh reset link", exact: true })
      .waitFor();
    assert.equal(
      await page.getByLabel("New password", { exact: true }).count(),
      0,
    );
    assert(!page.url().includes("private-test-detail"));
    assert.equal(
      await page.getByText("private-test-detail", { exact: true }).count(),
      0,
    );
    await recovery(page, accounts[0]);
    await page.reload({ waitUntil: "networkidle" });
    await page.getByLabel("New password", { exact: true }).waitFor();
    await fits(page, 375);
    const before = authWrites.length;
    await fillPasswords(
      page,
      "new-test-only-password",
      "different-test-password",
    );
    await page.getByRole("alert").filter({ hasText: "do not match" }).waitFor();
    assert.equal(authWrites.length, before);
    fault = "weak";
    await fillPasswords(page, "new-test-only-password");
    await page
      .getByRole("alert")
      .filter({ hasText: "stronger password" })
      .waitFor();
    assert.equal(
      await page.getByLabel("New password", { exact: true }).inputValue(),
      "",
    );
    fault = "";
    await fillPasswords(page, "new-test-only-password");
    await page
      .getByRole("heading", { name: "Password updated", exact: true })
      .waitFor();
    assert.equal(
      await page.getByLabel("New password", { exact: true }).count(),
      0,
    );
    assert.equal(
      await page.evaluate(() =>
        sessionStorage.getItem("fgm-password-recovery"),
      ),
      null,
    );
    await page
      .getByRole("link", { name: "Continue to account", exact: true })
      .click();
    await page
      .getByLabel("Profile name", { exact: true })
      .fill("Buyer New Name");
    await page
      .getByRole("button", { name: "Save profile", exact: true })
      .click();
    await page
      .getByRole("status")
      .filter({ hasText: "Profile saved." })
      .waitFor();
    await fits(page, 375);
    await fits(page, 1440);
    await page.reload({ waitUntil: "networkidle" });
    assert.equal(
      await page.getByLabel("Profile name", { exact: true }).inputValue(),
      "Buyer New Name",
    );
    assert.equal(
      await page.getByRole("link", { name: /Open .* dashboard/ }).count(),
      0,
      "Profile edit must not grant a role",
    );
    fault = "lost-profile";
    await page
      .getByLabel("Profile name", { exact: true })
      .fill("Recovered Saved Name");
    const writesBeforeLost = authWrites.length;
    await page
      .getByRole("button", { name: "Save profile", exact: true })
      .click();
    await page
      .getByRole("alert")
      .filter({ hasText: "could not be confirmed" })
      .waitFor();
    assert.equal(
      authWrites.length,
      writesBeforeLost + 1,
      "No automatic write replay",
    );
    fault = "";
    await page.reload({ waitUntil: "networkidle" });
    assert.equal(
      await page.getByLabel("Profile name", { exact: true }).inputValue(),
      "Recovered Saved Name",
    );
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await page
      .getByRole("heading", { name: "Sign in to your account", exact: true })
      .waitFor();
    await login(page, accounts[0]); // Newly saved password is actually accepted by Auth double.
    await page.goto(base + "/account/update-password", {
      waitUntil: "networkidle",
    });
    await page
      .getByRole("heading", { name: "Open a fresh reset link", exact: true })
      .waitFor();
    await recovery(page, accounts[0]);
    fault = "expired";
    const writesBeforeExpiry = authWrites.length;
    await fillPasswords(page, "another-test-only-password");
    await page
      .getByRole("alert")
      .filter({ hasText: /session changed or expired|fresh reset link/ })
      .waitFor();
    assert.equal(authWrites.length, writesBeforeExpiry);
    fault = "";
    await page.goto(base + "/account/update-password", {
      waitUntil: "networkidle",
    });
    // Depending on the Auth error, the SDK may already have removed the session.
    const cancel = page.getByRole("button", {
      name: "Cancel and sign out",
      exact: true,
    });
    if (await cancel.count()) await cancel.click();
    else {
      await page.goto(base + "/account/settings", { waitUntil: "networkidle" });
      const signOut = page.getByRole("button", {
        name: "Sign out",
        exact: true,
      });
      if (await signOut.count()) await signOut.click();
    }
    await login(page, accounts[1]);
    await page.goto(base + "/account/settings", { waitUntil: "networkidle" });
    assert.equal(
      await page.getByLabel("Profile name", { exact: true }).inputValue(),
      "Supplier Fighter",
    );
    await page
      .getByLabel("Profile name", { exact: true })
      .fill("Supplier Profile Only");
    await page
      .getByRole("button", { name: "Save profile", exact: true })
      .click();
    await page
      .getByRole("status")
      .filter({ hasText: "Profile saved." })
      .waitFor();
    assert(
      await page
        .getByRole("link", { name: "Open supplier dashboard", exact: true })
        .isVisible(),
    );
    assert.equal(
      await page.getByText("Recovered Saved Name", { exact: true }).count(),
      0,
    );
    assert.equal(accounts[1].role, "supplier");
    await page.goto(base + "/account/update-password", {
      waitUntil: "networkidle",
    });
    await page
      .getByRole("heading", { name: "Open a fresh reset link", exact: true })
      .waitFor();
    await page.evaluate(
      (userId) =>
        sessionStorage.setItem(
          "fgm-password-recovery",
          JSON.stringify({ userId, expiresAt: Date.now() + 60_000 }),
        ),
      accounts[0].id,
    );
    await page.reload({ waitUntil: "networkidle" });
    await page
      .getByRole("heading", { name: "Open a fresh reset link", exact: true })
      .waitFor();
    assert.equal(
      await page.getByLabel("New password", { exact: true }).count(),
      0,
      "Another user's tab marker cannot enable password change",
    );
    await recovery(page, accounts[1]);
    await page.goto(
      base +
        "/account/update-password#error=access_denied&error_code=otp_expired",
      { waitUntil: "networkidle" },
    );
    await page
      .getByRole("heading", { name: "Open a fresh reset link", exact: true })
      .waitFor();
    assert.equal(
      await page.getByLabel("New password", { exact: true }).count(),
      0,
      "An expired incoming link cannot reuse an existing recovery session",
    );
    assert.equal(dataWrites, 0);
    console.log(
      "CONNECTED ACCOUNT ACCESS PASSED — buyer/supplier signup and confirmation resend at 375/1440px, cooldown, expired links, indistinguishable email responses, rate errors, reset requests, recovery callback/reload, password confirmation/policy/expiry, profile persistence and lost-ack recovery, identity isolation and no marketplace writes",
    );
  }
  assert.deepEqual(pageErrors, [], "Account pages must have no runtime errors");
} catch (error) {
  console.error("ACCOUNT ACCESS FAILED", error.stack);
  console.error(
    "Account test request trace:",
    JSON.stringify(requestTrace.slice(-30)),
  );
  if (activePage)
    console.error(
      "Account test page:",
      await activePage
        .locator("main")
        .innerText()
        .catch(() => "Unavailable"),
    );
  process.exitCode = 1;
} finally {
  await browser.close();
}
