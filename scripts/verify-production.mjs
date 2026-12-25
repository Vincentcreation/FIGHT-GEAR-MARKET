import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

// CI/local-test runner for a previously built app. Never points at hosted services.
// In managed Work Mode, use the daemon-owned preview for interactive QA instead.
const connected = process.env.NEXT_PUBLIC_FGM_DATA_MODE === "supabase";
const port = Number(process.env.FGM_TEST_PORT || (connected ? 3001 : 3000));
if (!Number.isInteger(port) || port < 1024 || port > 65535)
  throw new Error("FGM_TEST_PORT must be an integer between 1024 and 65535.");
const base = `http://127.0.0.1:${port}`;
const cli = fileURLToPath(
  new URL("../node_modules/next/dist/bin/next", import.meta.url),
);
const server = spawn(
  process.execPath,
  [cli, "start", "--hostname", "127.0.0.1", "--port", String(port)],
  { stdio: "inherit", env: process.env },
);
let serverFailure;
server.once("error", (error) => {
  serverFailure = error;
});
server.once("exit", (code) => {
  serverFailure = new Error(`Test server exited (${code})`);
});
let activeTest;
function stop() {
  activeTest?.kill("SIGTERM");
  server.kill("SIGTERM");
}
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => {
    stop();
    process.exitCode = 1;
  });

try {
  const deadline = Date.now() + 45_000;
  let ready = false;
  while (Date.now() < deadline) {
    if (serverFailure) throw serverFailure;
    try {
      const response = await fetch(base, { signal: AbortSignal.timeout(3000) });
      if (response.ok) {
        ready = true;
        break;
      }
    } catch {
      /* Wait for this runner's own server to start. */
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  if (!ready) throw new Error("Production test server did not become ready.");
  const scripts = connected
    ? [
        "verify-supplier-catalog.mjs",
        "verify-product-details.mjs",
        "verify-account-access.mjs",
        "verify-connected-portal.mjs",
      ]
    : [
        "verify-browser-storage.mjs",
        "verify-pilot-demo.mjs",
        "verify-supplier-catalog.mjs",
        "verify-product-details.mjs",
        "verify-account-access.mjs",
        "verify-storefront.mjs",
        "verify-purchase-flow.mjs",
        "verify-supplier-flow.mjs",
        "verify-supplier-onboarding.mjs",
        "verify-supplier-import.mjs",
        "verify-delivery-flow.mjs",
        "capture-branding-screens.mjs",
        "verify-logo-fallback.mjs",
      ];
  for (const script of scripts) {
    console.log(`Verifying ${script}`);
    await new Promise((resolve, reject) => {
      activeTest = spawn(
        process.execPath,
        [fileURLToPath(new URL(script, import.meta.url))],
        {
          stdio: "inherit",
          env: { ...process.env, BASE_URL: base },
        },
      );
      activeTest.once("error", reject);
      activeTest.once("exit", (code) =>
        code === 0 ? resolve() : reject(new Error(`${script} exited ${code}`)),
      );
    });
    activeTest = undefined;
  }
  console.log(
    `PRODUCTION VERIFICATION PASSED (${connected ? "connected HTTP double" : "demo"})`,
  );
} finally {
  stop();
}
