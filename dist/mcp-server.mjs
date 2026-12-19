import path from "node:path";
import { fileURLToPath } from "node:url";
import { startServer } from "../src/mcp-server.mjs";

const isEntrypoint =
  Boolean(process.argv[1]) &&
  (process.platform === "win32"
    ? path.resolve(process.argv[1]).toLowerCase() ===
      path.resolve(fileURLToPath(import.meta.url)).toLowerCase()
    : path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url)));

if (isEntrypoint) {
  startServer();
}
