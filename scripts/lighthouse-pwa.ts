import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const rootDirectory = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const previewUrl = "http://127.0.0.1:4173/rakinaz/";
const reportPath = join(rootDirectory, ".lighthouseci", "pwa-report.json");
const viteCliPath = join(rootDirectory, "node_modules", "vite", "bin", "vite.js");
const lighthouseCliPath = join(
  rootDirectory,
  "node_modules",
  "lighthouse",
  "cli",
  "index.js",
);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getAuditScore(report: unknown, auditId: string): number {
  if (!isRecord(report) || !isRecord(report.audits)) {
    throw new TypeError("Lighthouse report is missing its audits.");
  }
  const audit = report.audits[auditId];
  if (!isRecord(audit) || typeof audit.score !== "number") {
    throw new TypeError(`Lighthouse report is missing the "${auditId}" audit score.`);
  }
  return audit.score;
}

async function verifyOfflineServiceWorker() {
  const chromeFlags =
    typeof process.getuid === "function" && process.getuid() === 0
      ? ["--no-sandbox", "--disable-dev-shm-usage"]
      : [];
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_BIN ?? "/usr/bin/google-chrome",
    headless: true,
    args: chromeFlags,
  });

  try {
    const page = await browser.newPage();
    await page.goto(previewUrl, { waitUntil: "networkidle0" });
    await page.waitForFunction(
      () => document.body.innerText.includes("Ready for offline use"),
      { timeout: 30_000 },
    );
    await page.reload({ waitUntil: "networkidle0" });
    await page.waitForFunction(
      () => navigator.serviceWorker.controller !== null,
      { timeout: 15_000 },
    );

    const registration = await page.evaluate(async () => {
      const activeRegistration = await navigator.serviceWorker.getRegistration();
      return {
        scope: activeRegistration?.scope,
        active: activeRegistration?.active !== null && activeRegistration?.active !== undefined,
      };
    });
    if (!registration.active || !registration.scope?.endsWith("/rakinaz/")) {
      throw new Error("The service worker is not active for the /rakinaz/ scope.");
    }

    await page.setOfflineMode(true);
    await page.reload({ waitUntil: "domcontentloaded", timeout: 15_000 });
    const heading = await page.$eval("h1", (element) => element.textContent);
    if (heading !== "RakinaZ") {
      throw new Error("The application did not load from precache while offline.");
    }
  } finally {
    await browser.close();
  }
}

async function waitForPreview(preview: ReturnType<typeof spawn>) {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    if (preview.exitCode !== null) {
      throw new Error(`Vite preview exited with code ${preview.exitCode}.`);
    }

    try {
      const response = await fetch(previewUrl);
      if (response.ok) {
        return;
      }
    } catch {
      await delay(250);
      continue;
    }
    await delay(250);
  }

  throw new Error(`Vite preview did not become available at ${previewUrl}.`);
}

async function runLighthousePwaCheck() {
  if (!existsSync(viteCliPath) || !existsSync(lighthouseCliPath)) {
    throw new Error("Vite preview or Lighthouse CLI is not installed.");
  }

  mkdirSync(dirname(reportPath), { recursive: true });
  const preview = spawn(
    process.execPath,
    [viteCliPath, "preview", "--host", "127.0.0.1", "--port", "4173", "--strictPort"],
    { cwd: rootDirectory, stdio: "inherit" },
  );

  try {
    await waitForPreview(preview);
    const chromeFlags =
      typeof process.getuid === "function" && process.getuid() === 0
        ? ["--chrome-flags=--headless=new --no-sandbox --disable-dev-shm-usage --disable-gpu"]
        : [];
    const lighthouse = spawnSync(
      process.execPath,
      [
        lighthouseCliPath,
        previewUrl,
        "--only-categories=accessibility,best-practices",
        "--output=json",
        `--output-path=${reportPath}`,
        ...chromeFlags,
      ],
      { cwd: rootDirectory, stdio: "inherit" },
    );
    if (lighthouse.error) {
      throw lighthouse.error;
    }
    if (lighthouse.status !== 0) {
      throw new Error(`Lighthouse exited with code ${lighthouse.status}.`);
    }

    const report: unknown = JSON.parse(readFileSync(reportPath, "utf8"));
    if (
      !isRecord(report) ||
      !isRecord(report.categories) ||
      !isRecord(report.categories.accessibility)
    ) {
      throw new TypeError("Lighthouse did not produce an accessibility category.");
    }

    if (getAuditScore(report, "color-contrast") < 1) {
      throw new Error('Lighthouse accessibility audit "color-contrast" did not pass.');
    }

    await verifyOfflineServiceWorker();
    console.log("Lighthouse accessibility and PWA offline checks passed.");
  } finally {
    if (preview.exitCode === null) {
      preview.kill("SIGTERM");
    }
  }
}

runLighthousePwaCheck().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Lighthouse PWA check failed: ${message}`);
  process.exitCode = 1;
});
