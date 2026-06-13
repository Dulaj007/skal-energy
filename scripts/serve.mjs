// Serves the finished site from out/, the way GitHub Pages does.
//   npm run build && npm run preview
//   BASE_PATH=/skal-energy PORT=4000 npm run preview
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../out", import.meta.url));
const base = process.env.BASE_PATH ?? "";
const port = Number(process.env.PORT ?? 4000);

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".woff2": "font/woff2",
  ".glb": "model/gltf-binary",
};

/** The file for an address, or null when there is none inside out/. */
function find(path) {
  if (base && path !== base && !path.startsWith(`${base}/`)) return null;
  let wanted;
  try {
    wanted = normalize(join(root, decodeURIComponent(path.slice(base.length))));
  } catch {
    return null;
  }
  if (wanted !== root && !wanted.startsWith(root + sep)) return null;
  if (existsSync(wanted) && statSync(wanted).isDirectory()) wanted = join(wanted, "index.html");
  return existsSync(wanted) ? wanted : null;
}

if (!existsSync(root)) {
  console.error("There is no out/ folder yet. Run npm run build first.");
  process.exit(1);
}

createServer((request, response) => {
  const { pathname } = new URL(request.url ?? "/", "http://localhost");
  const file = find(pathname);
  const send = file ?? join(root, "404.html");
  const forever = pathname.includes("/_next/static/");
  response.writeHead(file ? 200 : 404, {
    "content-type": TYPES[extname(send)] ?? "application/octet-stream",
    "cache-control": forever ? "public, max-age=31536000, immutable" : "no-cache",
  });
  if (request.method === "HEAD") return response.end();
  createReadStream(send).pipe(response);
}).listen(port, () => console.log(`http://localhost:${port}${base}/`));
