const { readdir, readFile, stat } = require("node:fs/promises");
const { join } = require("node:path");

/** Lists files in a completed build output directory. */
async function* files(root) {
  for (const entry of await readdir(root, { withFileTypes: true })) {
    const path = join(root, entry.name);
    if (entry.isDirectory()) yield* files(path);
    else if (entry.isFile()) yield path;
  }
}

const privateTrace =
  /(?:^|\/)data\/(?:local\/|runtime\/|mock\/(?:users|roles|account-types)\.json$)/;

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
/** Checks a standalone production build created with the local inventory present. Reports no secrets. */
async function checkBuild() {
  const { accounts } = JSON.parse(await readFile("data/local/manual-login-accounts.json", "utf8"));
  const passwords = accounts.flatMap(({ password }) => (password ? [password] : []));
  if (!passwords.length || !(await stat(".next/standalone")).isDirectory())
    throw new Error("Generate local fixtures and a standalone production build before checking.");
  const routes = JSON.parse(await readFile(".next/app-path-routes-manifest.json", "utf8"));
  if (Object.values(routes).includes("/api/dev/session"))
    throw new Error("Legacy route in the build.");
  let traces = 0;
  let bundles = 0;
  for (const root of [".next/server", ".next/static", ".next/standalone"]) {
    for await (const path of files(root)) {
      const location = path.replaceAll("\\", "/");
      if (privateTrace.test(location))
        throw new Error("A private fixture is present in build output.");
      if (location.includes("/node_modules/")) continue;
      if (path.endsWith(".nft.json")) {
        const trace = JSON.parse(await readFile(path, "utf8"));
        traces++;
        if (trace.files.some((file) => privateTrace.test(file.replaceAll("\\", "/"))))
          throw new Error("A build trace references a private fixture.");
      } else if (/\.(?:js|mjs|json|map|html|rsc)$/.test(path)) {
        const content = await readFile(path);
        bundles++;
        if (passwords.some((password) => content.includes(password)))
          throw new Error("Readable credentials were found in a build artifact.");
      }
    }
  }
  console.log(
    `Production fixture isolation verified across ${traces} traces and ${bundles} build artifacts.`,
  );
}

checkBuild().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
