import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const requiredColors = [
  "accent", "border", "borderAccent", "borderMuted", "success", "error", "warning", "muted", "dim", "text",
  "thinkingText", "selectedBg", "userMessageBg", "userMessageText", "customMessageBg", "customMessageText",
  "customMessageLabel", "toolPendingBg", "toolSuccessBg", "toolErrorBg", "toolTitle", "toolOutput", "mdHeading",
  "mdLink", "mdLinkUrl", "mdCode", "mdCodeBlock", "mdCodeBlockBorder", "mdQuote", "mdQuoteBorder", "mdHr",
  "mdListBullet", "toolDiffAdded", "toolDiffRemoved", "toolDiffContext", "syntaxComment", "syntaxKeyword",
  "syntaxFunction", "syntaxVariable", "syntaxString", "syntaxNumber", "syntaxType", "syntaxOperator", "syntaxPunctuation",
  "thinkingOff", "thinkingMinimal", "thinkingLow", "thinkingMedium", "thinkingHigh", "thinkingXhigh", "bashMode"
];

const schemaUrl = "https://raw.githubusercontent.com/earendil-works/pi/main/packages/coding-agent/src/modes/interactive/theme/theme-schema.json";
const rootKeys = new Set(["$schema", "name", "vars", "colors", "export"]);
const colorKeys = new Set([...requiredColors, "thinkingMax"]);
const exportKeys = new Set(["pageBg", "cardBg", "infoBg"]);
const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

function rejectUnknown(label, object, allowed) {
  const unknown = Object.keys(object).filter((key) => !allowed.has(key));
  if (unknown.length) throw new Error(`${label}: unknown keys: ${unknown.join(", ")}`);
}

function resolveColor(value, vars, trail = []) {
  if (value === "" || (typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value))) return value;
  if (Number.isInteger(value) && value >= 0 && value <= 255) return value;
  if (typeof value !== "string") throw new Error(`invalid color value: ${JSON.stringify(value)}`);
  if (!(value in vars)) throw new Error(`unknown color variable: ${value}`);
  if (trail.includes(value)) throw new Error(`circular color variable: ${[...trail, value].join(" -> ")}`);
  return resolveColor(vars[value], vars, [...trail, value]);
}

export async function validateThemes(themesDir = path.resolve("themes")) {
  const files = (await readdir(themesDir)).filter((file) => file.endsWith(".json")).sort();
  if (!files.length) throw new Error("No theme JSON files found");

  const names = new Set();
  for (const file of files) {
    const theme = JSON.parse(await readFile(path.join(themesDir, file), "utf8"));
    if (!isObject(theme)) throw new Error(`${file}: theme must be an object`);
    rejectUnknown(file, theme, rootKeys);
    if (theme.$schema !== schemaUrl) throw new Error(`${file}: use the current Pi theme schema URL`);
    if (typeof theme.name !== "string" || !theme.name.trim() || theme.name.includes("/")) {
      throw new Error(`${file}: name must be non-empty and cannot contain '/'`);
    }
    if (names.has(theme.name)) throw new Error(`${file}: duplicate theme name '${theme.name}'`);
    names.add(theme.name);

    const vars = theme.vars ?? {};
    if (!isObject(vars)) throw new Error(`${file}: vars must be an object`);
    if (!isObject(theme.colors)) throw new Error(`${file}: colors must be an object`);
    rejectUnknown(`${file} colors`, theme.colors, colorKeys);
    const missing = requiredColors.filter((key) => !(key in theme.colors));
    if (missing.length) throw new Error(`${file}: missing colors: ${missing.join(", ")}`);

    for (const [key, value] of Object.entries(vars)) {
      try { resolveColor(value, vars, [key]); } catch (error) { throw new Error(`${file} vars.${key}: ${error.message}`); }
    }
    for (const [key, value] of Object.entries(theme.colors)) {
      try { resolveColor(value, vars); } catch (error) { throw new Error(`${file} colors.${key}: ${error.message}`); }
    }

    if (theme.export !== undefined) {
      if (!isObject(theme.export)) throw new Error(`${file}: export must be an object`);
      rejectUnknown(`${file} export`, theme.export, exportKeys);
      for (const [key, value] of Object.entries(theme.export)) {
        try { resolveColor(value, vars); } catch (error) { throw new Error(`${file} export.${key}: ${error.message}`); }
      }
    }
  }
  return files;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const files = await validateThemes();
  console.log(`Validated ${files.length} theme file(s): ${files.join(", ")}`);
}
