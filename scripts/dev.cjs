const { spawn } = require("node:child_process");

const args = process.argv.slice(2);
if (args.includes("--")) {
  console.error("Pass Next.js development options directly after npm run dev --.");
  process.exitCode = 1;
} else {
  // Set the bind address last so additional Next.js options cannot override loopback.
  const server = spawn(
    process.execPath,
    [require.resolve("next/dist/bin/next"), "dev", ...args, "--hostname", "127.0.0.1"],
    { stdio: "inherit" },
  );

  server.on("error", (error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
  server.on("exit", (code) => {
    process.exitCode = code ?? 1;
  });
}
