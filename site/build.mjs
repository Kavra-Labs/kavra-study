// Builds the static site into site/dist.
// Every {{key}} in an HTML or CSS file is replaced with the value from config.json,
// so the product name and addresses live in one place.
import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync, statSync, copyFileSync } from "node:fs";
import { join, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(readFileSync(join(root, "config.json"), "utf8"));
const values = { ...config, year: String(new Date().getUTCFullYear()) };
const out = join(root, "dist");

function fill(text, file) {
  return text.replace(/\{\{(\w+)\}\}/g, (match, key) => {
    if (!(key in values)) throw new Error(`${file}: unknown placeholder ${match}`);
    return values[key];
  });
}

function copyTree(from, to) {
  for (const name of readdirSync(from)) {
    const src = join(from, name);
    const dest = join(to, name);
    if (statSync(src).isDirectory()) {
      mkdirSync(dest, { recursive: true });
      copyTree(src, dest);
    } else if ([".html", ".css", ".txt", ".xml", ".webmanifest"].includes(extname(name)) || name === "consent.js") {
      writeFileSync(dest, fill(readFileSync(src, "utf8"), src));
    } else {
      copyFileSync(src, dest);
    }
  }
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
copyTree(join(root, "public"), out);
copyTree(join(root, "src"), out);

// Fonts are served from our own domain, so visitors' browsers never contact a font CDN.
const fonts = {
  "@fontsource/instrument-serif/files/instrument-serif-latin-400-normal.woff2": "instrument-serif-400.woff2",
  "@fontsource/instrument-serif/files/instrument-serif-latin-400-italic.woff2": "instrument-serif-400-italic.woff2",
  "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2": "inter-variable.woff2",
  "@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2": "jetbrains-mono-400.woff2",
};
mkdirSync(join(out, "fonts"), { recursive: true });
for (const [from, to] of Object.entries(fonts)) {
  copyFileSync(join(root, "..", "node_modules", from), join(out, "fonts", to));
}
// The flight page animates its product section with GSAP, also served from our own domain.
mkdirSync(join(out, "vendor"), { recursive: true });
for (const file of ["gsap.min.js", "ScrollTrigger.min.js"]) {
  copyFileSync(join(root, "..", "node_modules", "gsap", "dist", file), join(out, "vendor", file));
}
console.log(`Built ${config.productName} site into site/dist`);
