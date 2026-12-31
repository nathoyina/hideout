import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(__dirname, "../src");
const files = readdirSync(SRC, { recursive: true, encoding: "utf8" });
const read = (file: string) => readFileSync(join(SRC, file), "utf8");
const tokens = read("design/tokens.css");

function token(name: string): string {
  const match = tokens.match(new RegExp(`--${name}: ([^;]+);`));
  if (!match) throw new Error(`No token --${name}`);
  return match[1];
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

describe("design system", () => {
  it("keeps spacing and button heights on the 4px grid", () => {
    const sizes = [...tokens.matchAll(/--(?:space|control)-[\w]+: (\d+)px;/g)].map((m) => Number(m[1]));
    expect(sizes.length).toBeGreaterThan(8);
    expect(sizes.filter((px) => px % 4 !== 0)).toEqual([]);
  });

  it("takes every margin, padding and gap from a token", () => {
    const loose: string[] = [];
    for (const file of files.filter((f) => f.endsWith(".css"))) {
      for (const [, property, value] of read(file).matchAll(/(?:^|[\s{;])((?:margin|padding|(?:row-|column-)?gap)[\w-]*):\s*([^;}]+)/g)) {
        const rest = value.replace(/var\(--(?:space|gap|inset)-[\w-]+\)/g, "");
        if (/[1-9]|0\./.test(rest)) loose.push(`${file} ${property}: ${value}`);
      }
    }
    expect(loose).toEqual([]);
  });

  it("only uses tokens that exist", () => {
    const missing: string[] = [];
    for (const file of files.filter((f) => /\.(css|tsx)$/.test(f))) {
      for (const [, name] of read(file).matchAll(/var\(--([\w-]+)\)/g)) {
        if (!tokens.includes(`--${name}:`)) missing.push(`${file} --${name}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("builds every button from the shared components", () => {
    const raw = files.filter((f) => f.endsWith(".tsx") && !f.startsWith("design/") && /<button\b/.test(read(f)));
    expect(raw).toEqual([]);
  });

  it("keeps text readable on every surface", () => {
    for (const surface of ["color-bg", "color-surface", "color-surface-raised"]) {
      for (const text of ["color-text", "color-text-muted", "color-accent", "color-danger"]) {
        expect(contrast(token(text), token(surface)), `${text} on ${surface}`).toBeGreaterThan(4.5);
      }
    }
    expect(contrast(token("color-on-accent"), token("color-accent"))).toBeGreaterThan(4.5);
  });
});
