import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright-core";

const base = process.env.MARS_BASE_URL ?? "http://localhost:3000";
const chrome =
  process.env.MARS_CHROME ??
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const output = resolve("docs/screenshots/mars");
const run = randomBytes(5).toString("hex");
const browser = await chromium.launch({
  executablePath: chrome,
  headless: true,
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
});
const page = await context.newPage();
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));

try {
  await mkdir(output, { recursive: true });
  await page.goto(`${base}/register`);
  await page.locator("#auth-name").fill("MARS Visual Test");
  await page.locator("#auth-email").fill(`mars-visual-${run}@example.test`);
  await page
    .locator("#auth-password")
    .fill(`Mars-${randomBytes(16).toString("hex")}!`);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("**/onboarding", { timeout: 15000 });
  await page.locator("#org-name").fill(`MARS Synthetic ${run}`);
  await page.getByRole("button", { name: "Create organization" }).click();
  await page.waitForURL(base + "/", { timeout: 15000 });
  const asset = await context.request.post(`${base}/api/assets`, {
    headers: { origin: base },
    data: {
      name: "Synthetic Lab API",
      type: "API",
      identifier: `https://lab-${run}.example.test`,
      environment: "Staging",
      criticality: "High",
      tags: ["synthetic"],
    },
  });
  assert.equal(asset.status(), 201, await asset.text());

  const views = [
    ["overview", "/"],
    ["assets", "/assets"],
    ["assessments", "/assessments"],
    ["agents", "/agents"],
    ["findings", "/findings"],
    ["evidence", "/evidence"],
    ["reports", "/reports"],
    ["organizations", "/organizations"],
    ["connectors", "/connectors"],
    ["settings", "/settings"],
  ];
  for (const [name, path] of views) {
    await page.goto(base + path);
    await page.locator("main").first().waitFor();
    await page.waitForLoadState("networkidle");
    if (name === "agents")
      assert.equal(
        await page.locator(".engine-agent").count(),
        4,
        "agent cards",
      );
    await page.screenshot({
      path: resolve(output, `${name}-1440.png`),
      fullPage: true,
    });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    assert.equal(overflow, false, `${name} overflows at 1440px`);
  }
  for (const width of [1920, 1280, 768, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base + "/");
    await page.locator(".metric").first().waitFor();
    await page.screenshot({
      path: resolve(output, `overview-${width}.png`),
      fullPage: true,
    });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    assert.equal(overflow, false, `overview overflows at ${width}px`);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(base + "/");
  await page.locator(".metric").first().waitFor();
  await page.getByRole("button", { name: "Theme" }).click();
  await page.locator("html.light").waitFor();
  await page.screenshot({
    path: resolve(output, "overview-light-1440.png"),
    fullPage: true,
  });
  await page.getByRole("combobox", { name: "Language" }).selectOption("pt-BR");
  await page
    .getByRole("heading", { name: "Segurança além da superfície" })
    .waitFor();
  await page.screenshot({
    path: resolve(output, "overview-pt-1440.png"),
    fullPage: true,
  });
  await page.keyboard.press("Control+k");
  await page.locator(".command-dialog").waitFor();
  await page.keyboard.press("Escape");
  await page.locator(".command-dialog").waitFor({ state: "hidden" });
  await page.keyboard.press("Control+b");
  await page
    .locator('[data-state="collapsed"][data-variant="sidebar"]')
    .waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base + "/login");
  await page.screenshot({
    path: resolve(output, "login-390.png"),
    fullPage: true,
  });
  assert.equal(errors.length, 0, errors.join("\n"));
  console.log(
    `MARS visual: ${views.length} routes, 5 viewport widths, light/dark, PT-BR/EN, keyboard, no horizontal overflow or page errors`,
  );
} finally {
  await browser.close();
}
