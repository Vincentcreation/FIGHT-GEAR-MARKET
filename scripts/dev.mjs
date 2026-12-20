import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

// Accept the standard Next CLI and the host/strictPort flags supplied by preview runners.
const input = process.argv.slice(2);
const forwarded = [];
for (const argument of input) {
  if (argument === "--strictPort") continue;
  if (argument === "--host") forwarded.push("--hostname");
  else if (argument.startsWith("--host="))
    forwarded.push("--hostname=" + argument.slice(7));
  else forwarded.push(argument);
}
const cli = fileURLToPath(
  new URL("../node_modules/next/dist/bin/next", import.meta.url),
);
const child = spawn(
  process.execPath,
  [cli, "dev", "--turbopack", ...forwarded],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      NEXT_TURBOPACK_EXPERIMENTAL_USE_SYSTEM_TLS_CERTS:
        process.env.NEXT_TURBOPACK_EXPERIMENTAL_USE_SYSTEM_TLS_CERTS ?? "1",
    },
  },
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => child.kill(signal));
child.once("error", (error) => {
  console.error(error.message);
  process.exitCode = 1;
});
child.once("exit", (code) => {
  process.exitCode = code ?? 0;
});
