import { spawn, spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(process.cwd(), ".local/runtime-tools");
const java = path.join(root, "java/bin/java");
const zap = path.join(root, "zap/ZAP_2.17.1/zap-2.17.1.jar");
const addon = path.join(root, "zap/ZAP_2.17.1/plugin/exim-beta-0.22.0.zap");
const expectedZapJar =
  "6592d3a4fa08069326f2b3c79949bd8230e64c76b8ddaf3b4cbd9d4c3da8f267";
const expectedAddon =
  "80ce526c6366f053c5428f663cfc6abdab313616475cdcf0b296e33fdb146f57";
let cached: { at: number; value: ReturnType<typeof inspect> } | undefined;

function inspect() {
  if (process.env.MAS2_ZAP_DISABLE === "true")
    return {
      operational: false,
      isolation: false,
      detail: "ZAP disabled by administrator",
    };
  if (process.platform !== "win32")
    return {
      operational: false,
      isolation: false,
      detail: "Windows WSL2 profile required",
    };
  if (![java, zap, addon].every(existsSync))
    return {
      operational: false,
      isolation: false,
      detail: "Portable Java, ZAP, or Import/Export add-on missing",
    };
  const hash = (file: string) =>
    createHash("sha256").update(readFileSync(file)).digest("hex");
  if (hash(zap) !== expectedZapJar || hash(addon) !== expectedAddon)
    return {
      operational: false,
      isolation: false,
      detail: "Portable ZAP package integrity check failed",
    };
  const javaCheck = spawnSync(
    "wsl.exe",
    ["-u", "root", "--", wslPath(java), "-version"],
    {
      timeout: 20_000,
      encoding: "utf8",
      windowsHide: true,
    },
  );
  const javaVersion =
    `${javaCheck.stderr ?? ""} ${javaCheck.stdout ?? ""}`.match(
      /version "(\d+)/,
    )?.[1];
  if (javaCheck.status !== 0 || !javaVersion || Number(javaVersion) < 17)
    return {
      operational: false,
      isolation: false,
      detail: "Portable Java 17 or newer is required",
    };
  const check = spawnSync(
    "wsl.exe",
    ["-u", "root", "--", "unshare", "--net", "--", "ip", "-o", "link", "show"],
    {
      timeout: 20_000,
      encoding: "utf8",
      windowsHide: true,
    },
  );
  if (
    check.status !== 0 ||
    !/^[0-9]+: lo:/.test(check.stdout.trim()) ||
    check.stdout.trim().split(/\r?\n/).length !== 1
  )
    return {
      operational: false,
      isolation: false,
      detail: "WSL2 network namespace isolation unavailable",
    };
  return {
    operational: true,
    isolation: true,
    detail:
      "Portable ZAP 2.17.1 and Java 21 detected; WSL2 namespace has no outbound route",
  };
}

export function zapRuntimeStatus() {
  if (process.env.MAS2_ZAP_DISABLE === "true") return inspect();
  if (!cached || Date.now() - cached.at > 30_000)
    cached = { at: Date.now(), value: inspect() };
  return cached.value;
}

function wslPath(file: string) {
  const resolved = path.resolve(file);
  const match = /^([a-z]):\\(.*)$/i.exec(resolved);
  if (!match || !resolved.startsWith(process.cwd() + path.sep))
    throw new Error("WSL path must be inside the MAS workspace");
  return `/mnt/${match[1].toLowerCase()}/${match[2].replaceAll("\\", "/")}`;
}

export async function runIsolatedZap(har: unknown, signal?: AbortSignal) {
  if (signal?.aborted) throw new Error("ZAP run cancelled");
  if (!inspect().operational)
    throw new Error("Isolated ZAP runtime unavailable");
  const runsRoot = path.join(root, "runs");
  const { mkdir } = await import("node:fs/promises");
  await mkdir(runsRoot, { recursive: true });
  const runDir = await mkdtemp(path.join(runsRoot, "zap-"));
  try {
    const harFile = path.join(runDir, "capture.har");
    await writeFile(harFile, JSON.stringify(har), { flag: "wx" });
    const key = randomBytes(24).toString("hex");
    const script = wslPath(
      path.resolve(process.cwd(), "scripts/zap-isolated.sh"),
    );
    const args = [
      "-u",
      "root",
      "--",
      "unshare",
      "--net",
      "--",
      "timeout",
      "--signal=TERM",
      "--kill-after=5s",
      "100s",
      "bash",
      script,
      wslPath(harFile),
      wslPath(runDir),
      key,
    ];
    if (signal?.aborted) throw new Error("ZAP run cancelled");
    const child = spawn("wsl.exe", args, {
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stderr = "";
    child.stderr.on("data", (chunk: Buffer) => {
      stderr = (stderr + chunk.toString()).slice(-1000);
    });
    child.stdout.resume();
    const cancel = () => {
      void writeFile(path.join(runDir, "cancel"), "1").catch(() => {});
    };
    signal?.addEventListener("abort", cancel, { once: true });
    if (signal?.aborted) cancel();
    const code = await new Promise<number>((resolve, reject) => {
      child.once("error", reject);
      child.once("exit", (value) => resolve(value ?? -1));
    });
    signal?.removeEventListener("abort", cancel);
    if (signal?.aborted) throw new Error("ZAP run cancelled");
    if (code !== 0)
      throw new Error(
        `Isolated ZAP failed (exit ${code}): ${stderr.replaceAll(key, "[redacted]")}`,
      );
    const version = JSON.parse(
      await readFile(path.join(runDir, "version.json"), "utf8"),
    );
    const imported = JSON.parse(
      await readFile(path.join(runDir, "import.json"), "utf8"),
    );
    const alerts = JSON.parse(
      await readFile(path.join(runDir, "alerts.json"), "utf8"),
    );
    const metrics = JSON.parse(
      await readFile(path.join(runDir, "metrics.json"), "utf8"),
    );
    if (
      version.version !== "2.17.1" ||
      imported.Result !== "OK" ||
      !Array.isArray(alerts.alerts)
    )
      throw new Error("ZAP response failed validation");
    return {
      version: version.version as string,
      alerts: alerts.alerts as unknown[],
      metrics: {
        startupMs: Number(metrics.startupMs),
        importMs: Number(metrics.importMs),
        processingMs: Number(metrics.processingMs),
        totalMs: Number(metrics.totalMs),
      },
    };
  } finally {
    await rm(runDir, { recursive: true, force: true });
  }
}
