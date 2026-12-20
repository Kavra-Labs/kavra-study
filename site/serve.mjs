// Local preview server for site/dist. Serves /privacy from privacy.html, like Cloudflare does.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname, normalize, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const dist = join(dirname(fileURLToPath(import.meta.url)), "dist");
const port = Number(process.env.PORT || 8788);
const types = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".txt": "text/plain", ".xml": "application/xml", ".js": "text/javascript", ".mp4": "video/mp4", ".webp": "image/webp", ".jpg": "image/jpeg" };

createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  const candidates = path.endsWith("/") ? [join(path, "index.html")] : [path, `${path}.html`];
  for (const c of candidates) {
    try {
      const body = await readFile(join(dist, c));
      res.writeHead(200, { "content-type": types[extname(c)] || "application/octet-stream" });
      return res.end(body);
    } catch {}
  }
  res.writeHead(404, { "content-type": types[".html"] });
  res.end(await readFile(join(dist, "404.html")));
}).listen(port, () => console.log(`Preview on http://localhost:${port}`));
