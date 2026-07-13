import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { validateThemes } from "./validate-themes.mjs";

const source = JSON.parse(await readFile(new URL("../themes/nord-dark.json", import.meta.url), "utf8"));

async function fixture(themes) {
  const dir = await mkdtemp(path.join(os.tmpdir(), "pi-nord-"));
  await Promise.all(themes.map((theme, index) => writeFile(path.join(dir, `${index}.json`), JSON.stringify(theme))));
  return dir;
}

async function rejects(change, message, secondTheme) {
  const theme = structuredClone(source);
  change(theme);
  const dir = await fixture(secondTheme ? [theme, secondTheme] : [theme]);
  try {
    await assert.rejects(validateThemes(dir), message);
  } finally {
    await rm(dir, { recursive: true });
  }
}

test("accepts the shipped themes", async () => {
  assert.deepEqual(await validateThemes(fileURLToPath(new URL("../themes", import.meta.url))), ["nord-dark.json", "nord-light.json", "nord.json"]);
});

test("rejects malformed themes", async () => {
  await rejects((theme) => { theme.colors.accent = "#xyzxyz"; }, /unknown color variable/);
  await rejects((theme) => { theme.colors.future = "#ffffff"; }, /unknown keys/);
  await rejects((theme) => { theme.colors.accent = "missing"; }, /unknown color variable/);
  await rejects((theme) => { theme.vars.a = "b"; theme.vars.b = "a"; }, /circular color variable/);
  await rejects((theme) => { theme.name = "light\/dark"; }, /cannot contain/);
  await rejects(() => {}, /duplicate theme name/, structuredClone(source));
});
