import { spawn, spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import {
  appendFileSync,
  closeSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createConnection } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const runtime = path.join(root, ".local", "runtime");
const statePath = path.join(runtime, "state.json");
const labPath = path.join(runtime, "lab.json");
const envPath = path.join(root, ".env.local");
const aiKeyPath = path.join(root, ".local", "ai-master-key.json");
const pgBin = path.join(root, ".local", "postgresql-17", "pgsql", "bin");
const pgData = path.join(root, ".local", "pgdata");
const pgCtl = path.join(
  pgBin,
  process.platform === "win32" ? "pg_ctl.exe" : "pg_ctl",
);
const nextBin = path.join(root, "node_modules", "next", "dist", "bin", "next");
const tsxBin = path.join(root, "node_modules", "tsx", "dist", "cli.mjs");
const drizzleBin = path.join(root, "node_modules", "drizzle-kit", "bin.cjs");
const command = process.argv[2];
mkdirSync(runtime, { recursive: true });

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}
function saveJson(file, value) {
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(value, null, 2));
  // The destination contains only process IDs and paths, never credentials.
  if (process.platform === "win32" && existsSync(file)) rmSync(file);
  renameSync(tmp, file);
}
function envValues() {
  const values = {};
  if (!existsSync(envPath)) return values;
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const match = line.match(/^([A-Z][A-Z0-9_]*)=(.*)$/);
    if (match) values[match[1]] = match[2].replace(/^(['"])(.*)\1$/, "$2");
  }
  return values;
}
function config() {
  const env = envValues();
  if (!env.DATABASE_URL || !env.BETTER_AUTH_SECRET || !env.BETTER_AUTH_URL)
    throw new Error(
      "Configure DATABASE_URL, BETTER_AUTH_SECRET and BETTER_AUTH_URL in .env.local; run mas:setup first.",
    );
  if (
    env.BETTER_AUTH_SECRET.length < 32 ||
    env.BETTER_AUTH_SECRET.includes("replace-with")
  )
    throw new Error(
      "BETTER_AUTH_SECRET must be a random secret of at least 32 characters.",
    );
  const url = new URL(env.DATABASE_URL);
  if (
    !["127.0.0.1", "localhost"].includes(url.hostname) ||
    url.port !== "55432"
  )
    throw new Error(
      "The local manager only supports the existing PostgreSQL on loopback port 55432.",
    );
  if (env.BETTER_AUTH_URL !== "http://localhost:3000")
    throw new Error(
      "Set BETTER_AUTH_URL=http://localhost:3000 for this local profile.",
    );
  return env;
}
function processInfo(pid) {
  if (!Number.isSafeInteger(pid) || pid < 1) return null;
  if (process.platform !== "win32") {
    try {
      return {
        commandLine: readFileSync(`/proc/${pid}/cmdline`, "utf8").replaceAll(
          "\0",
          " ",
        ),
      };
    } catch {
      return null;
    }
  }
  const ps = spawnSync(
    "powershell.exe",
    [
      "-NoProfile",
      "-Command",
      `$p=Get-CimInstance Win32_Process -Filter 'ProcessId = ${pid}'; if ($p) { [pscustomobject]@{commandLine=$p.CommandLine; createdAt=$p.CreationDate.ToUniversalTime().ToString('o')} | ConvertTo-Json -Compress }`,
    ],
    { encoding: "utf8", timeout: 20000 },
  );
  if (ps.status !== 0) return null;
  try {
    return JSON.parse(ps.stdout);
  } catch {
    return null;
  }
}
function managedAlive(entry) {
  if (!entry?.pid || !entry.marker || !entry.startedAt) return false;
  const info = processInfo(entry.pid);
  const delta = Date.parse(entry.startedAt) - Date.parse(info?.createdAt);
  return Boolean(
    info?.commandLine?.toLowerCase().includes(entry.marker.toLowerCase()) &&
      (process.platform !== "win32" ||
        (Number.isFinite(delta) && delta >= -1000 && delta < 5000)),
  );
}
function processAlive(pid) {
  if (!Number.isSafeInteger(pid) || pid < 1) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}
function workerPulse(name, entry, verifyIdentity = false) {
  const beat = readJson(path.join(runtime, `${name}-heartbeat.json`));
  const last = new Date(beat?.at).getTime();
  return {
    online:
      Boolean(entry?.pid && processAlive(entry.pid)) &&
      beat?.pid === entry.pid &&
      Number.isFinite(last) &&
      last >= new Date(entry.startedAt).getTime() &&
      Date.now() - last < 15000 &&
      (!verifyIdentity || managedAlive(entry)),
    lastHeartbeat: beat?.at ?? null,
  };
}
function workerFailure(name, entry) {
  const beat = readJson(path.join(runtime, `${name}-heartbeat.json`));
  const age = beat?.at
    ? Math.round((Date.now() - Date.parse(beat.at)) / 1000)
    : null;
  return `${name}: launcher PID ${entry?.pid ?? "missing"}, launcher alive ${Boolean(entry?.pid && processAlive(entry.pid))}, heartbeat PID ${beat?.pid ?? "missing"}, heartbeat age ${age ?? "missing"}s`;
}
function stopManaged(entry) {
  if (!managedAlive(entry)) return false;
  const result =
    process.platform === "win32"
      ? spawnSync("taskkill.exe", ["/PID", String(entry.pid), "/T", "/F"], {
          encoding: "utf8",
          timeout: 15000,
        })
      : (() => {
          process.kill(entry.pid, "SIGTERM");
          return { status: 0 };
        })();
  if (result.status !== 0)
    throw new Error(`Could not stop managed process ${entry.pid}`);
  return true;
}
function spawnManaged(name, args, env, marker) {
  const logFile = path.join(runtime, `${name}.log`);
  const fd = openSync(logFile, "a");
  appendFileSync(
    fd,
    `\n[${new Date().toISOString()}] Starting ${name}; cwd=${root}; node=${process.execPath}; args=${args.join(" ")}\n`,
  );
  const child = spawn(process.execPath, args, {
    cwd: root,
    env: { ...process.env, ...env },
    detached: true,
    stdio: ["ignore", fd, fd],
    windowsHide: true,
  });
  closeSync(fd);
  if (!child.pid) throw new Error(`Could not start ${name}`);
  child.on("error", (error) => {
    appendFileSync(
      logFile,
      `[${new Date().toISOString()}] Spawn error: ${error.message}\n`,
    );
  });
  child.unref();
  return { pid: child.pid, marker, startedAt: new Date().toISOString() };
}
function spawnWorker(name, script, env) {
  rmSync(path.join(runtime, `${name}-heartbeat.json`), { force: true });
  const workerPath = path.join(root, "scripts", script);
  return spawnManaged(name, ["--import", "tsx", workerPath], env, workerPath);
}
function pgRunning() {
  if (!existsSync(pgCtl) || !existsSync(pgData)) return false;
  const result = spawnSync(pgCtl, ["-D", pgData, "status"], {
    cwd: root,
    encoding: "utf8",
    timeout: 10000,
  });
  return result.status === 0;
}
function localPgMatches() {
  if (!existsSync(path.join(pgData, "postmaster.opts"))) return false;
  const opts = readFileSync(path.join(pgData, "postmaster.opts"), "utf8");
  return opts.includes('"-h" "127.0.0.1"') && opts.includes('"-p" "55432"');
}
function startPg() {
  if (pgRunning()) {
    if (!localPgMatches())
      throw new Error(
        "Running PostgreSQL does not match the local loopback profile.",
      );
    return false;
  }
  if (!existsSync(pgCtl) || !existsSync(pgData))
    throw new Error(
      "Verified portable PostgreSQL is missing. No binaries will be downloaded automatically.",
    );
  const result = spawnSync(
    pgCtl,
    [
      "-D",
      pgData,
      "-l",
      path.join(runtime, "postgres.log"),
      "-o",
      "-h 127.0.0.1 -p 55432",
      "-w",
      "start",
    ],
    { cwd: root, encoding: "utf8", timeout: 30000, windowsHide: true },
  );
  if (result.status !== 0)
    throw new Error(
      `PostgreSQL did not start: ${result.stderr || result.stdout}`,
    );
  return true;
}
function stopPg() {
  if (!pgRunning() || !localPgMatches()) return;
  const result = spawnSync(pgCtl, ["-D", pgData, "-m", "fast", "-w", "stop"], {
    cwd: root,
    encoding: "utf8",
    timeout: 30000,
    windowsHide: true,
  });
  if (result.status !== 0) throw new Error("Could not stop managed PostgreSQL");
}
async function dbReady(env) {
  const postgres = (await import("postgres")).default;
  const client = postgres(env.DATABASE_URL, { max: 1, connect_timeout: 3 });
  try {
    await client`select 1`;
    return true;
  } catch {
    return false;
  } finally {
    await client.end({ timeout: 1 });
  }
}
async function migrationsPending(env) {
  const postgres = (await import("postgres")).default;
  const client = postgres(env.DATABASE_URL, { max: 1, connect_timeout: 3 });
  try {
    const current =
      await client`select count(*)::int as count from drizzle.__drizzle_migrations`;
    const journal = readJson(
      path.join(root, "drizzle", "meta", "_journal.json"),
    );
    return current[0].count < journal.entries.length;
  } catch {
    return true;
  } finally {
    await client.end({ timeout: 1 });
  }
}
async function waitUntil(check, seconds = 20) {
  for (let i = 0; i < seconds * 2; i++) {
    if (await check()) return true;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return false;
}
async function portOccupied(port) {
  return new Promise((resolve) => {
    const socket = createConnection({ host: "127.0.0.1", port });
    socket.setTimeout(1000);
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => resolve(false));
    socket.once("timeout", () => {
      socket.destroy();
      resolve(false);
    });
  });
}
async function appReady() {
  try {
    return (
      await fetch("http://127.0.0.1:3000/api/health/ready", {
        signal: AbortSignal.timeout(3000),
      })
    ).ok;
  } catch {
    return false;
  }
}
async function setup() {
  if (!existsSync(nextBin) || !existsSync(tsxBin) || !existsSync(drizzleBin))
    throw new Error(
      "Dependencies are missing. Run corepack pnpm install from the repository first.",
    );
  if (!existsSync(envPath)) {
    writeFileSync(
      envPath,
      `DATABASE_URL=\nBETTER_AUTH_SECRET=${randomBytes(48).toString("base64url")}\nBETTER_AUTH_URL=http://localhost:3000\nAI_EXTERNAL_EXECUTION_APPROVED=false\nSECURITY_EXTERNAL_EXECUTION_APPROVED=false\nCONNECTOR_EXECUTION_APPROVED=false\n`,
      { flag: "wx", mode: 0o600 },
    );
    throw new Error(
      "Created .env.local with a random secret. Set DATABASE_URL to the existing local PostgreSQL, then rerun setup.",
    );
  }
  const env = envValues();
  if (
    !env.BETTER_AUTH_SECRET ||
    env.BETTER_AUTH_SECRET.includes("replace-with")
  ) {
    const currentText = readFileSync(envPath, "utf8");
    const secretLine = `BETTER_AUTH_SECRET=${randomBytes(48).toString("base64url")}`;
    const updated = /^BETTER_AUTH_SECRET=/m.test(currentText)
      ? currentText.replace(/^BETTER_AUTH_SECRET=.*$/m, secretLine)
      : `${currentText.trimEnd()}\n${secretLine}\n`;
    writeFileSync(envPath, updated, { mode: 0o600 });
  }
  const valid = config();
  if (!existsSync(aiKeyPath)) {
    try {
      writeFileSync(
        aiKeyPath,
        JSON.stringify({
          version: 1,
          key: randomBytes(32).toString("base64url"),
        }),
        { flag: "wx", mode: 0o600 },
      );
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
    }
  }
  const startedPg = startPg();
  try {
    if (!(await dbReady(valid)))
      throw new Error(
        "PostgreSQL is running but the configured database is unavailable.",
      );
    if (await migrationsPending(valid)) {
      console.log(
        "Applying migrations to the verified local PostgreSQL database...",
      );
      const result = spawnSync(process.execPath, [drizzleBin, "migrate"], {
        cwd: root,
        env: { ...process.env, ...valid },
        stdio: "inherit",
        timeout: 120000,
        windowsHide: true,
      });
      if (result.status !== 0)
        throw new Error(
          "Migration failed; no application processes were started.",
        );
    }
    console.log(
      "Setup ready: dependencies, local configuration, PostgreSQL and migrations verified.",
    );
  } finally {
    if (startedPg) stopPg();
  }
}
function workerEnvironment(env) {
  const lab = readJson(labPath);
  return {
    ...env,
    MAS2_LOCAL_PROFILE: "true",
    ...(lab && managedAlive(lab.process)
      ? { SECURITY_LAB_ORIGIN: lab.origin, SECURITY_LAB_CA_FILE: lab.certPath }
      : {}),
  };
}
async function start() {
  const env = { ...config(), MAS2_LOCAL_PROFILE: "true" };
  if (!existsSync(path.join(root, ".next", "BUILD_ID")))
    throw new Error("Production build missing. Run corepack pnpm build first.");
  const existing = readJson(statePath);
  if (["app", "engine", "reports"].some((key) => managedAlive(existing?.[key])))
    throw new Error(
      "Managed MAS processes are still running. Use mas:status or mas:stop before start.",
    );
  if ((await migrationsPending(env).catch(() => false)) && pgRunning())
    throw new Error("Migrations are pending. Run mas:setup before start.");
  const pgManaged = startPg();
  const state = {
    postgresManaged: pgManaged,
    app: null,
    engine: null,
    reports: null,
  };
  try {
    if (!(await dbReady(env)))
      throw new Error("Configured PostgreSQL database is unavailable.");
    if (await migrationsPending(env))
      throw new Error("Migrations are pending. Run mas:setup before start.");
    if (await portOccupied(3000))
      throw new Error("Port 3000 is already occupied by another application.");
    state.app = spawnManaged(
      "app",
      [nextBin, "start", "--hostname", "127.0.0.1", "--port", "3000"],
      env,
      nextBin,
    );
    state.engine = spawnWorker(
      "engine",
      "engine-worker.ts",
      workerEnvironment(env),
    );
    state.reports = spawnWorker("reports", "worker.ts", env);
    saveJson(statePath, state);
    const ready = await waitUntil(appReady, 90);
    if (!ready)
      throw new Error("Application did not become ready; inspect mas:logs.");
    const workersReady = await waitUntil(
      () =>
        workerPulse("engine", state.engine).online &&
        workerPulse("reports", state.reports).online,
      10,
    );
    if (
      !workersReady ||
      !managedAlive(state.engine) ||
      !managedAlive(state.reports)
    )
      throw new Error(
        `Workers did not become ready. ${workerFailure("engine", state.engine)}; ${workerFailure("reports", state.reports)}. Inspect mas:logs engine and mas:logs reports.`,
      );
    if (!(await waitUntil(appReady, 5)))
      throw new Error(
        "Application readiness was lost after worker startup; inspect mas:logs app.",
      );
    console.log("MAS local ready: http://localhost:3000");
    await status();
  } catch (error) {
    let processesRemain = false;
    for (const key of ["reports", "engine", "app"])
      if (
        state[key] &&
        !stopManaged(state[key]) &&
        processAlive(state[key].pid)
      )
        processesRemain = true;
    if (processesRemain) {
      saveJson(statePath, state);
      appendFileSync(
        path.join(runtime, "app.log"),
        `[${new Date().toISOString()}] Startup cleanup retained state for processes whose identity could not be verified. Use mas:status and mas:stop.\n`,
      );
    } else {
      if (pgManaged) stopPg();
      if (existsSync(statePath)) rmSync(statePath);
    }
    throw error;
  }
}
async function stop() {
  const state = readJson(statePath);
  if (!state) return console.log("No MAS processes recorded by this manager.");
  for (const key of ["reports", "engine", "app"]) {
    if (stopManaged(state[key])) console.log(`Stopped ${key}.`);
  }
  if (state.postgresManaged) {
    stopPg();
    console.log("Stopped manager-started PostgreSQL.");
  }
  rmSync(statePath);
}
function localZapStatus() {
  if (
    process.env.MAS2_ZAP_DISABLE === "true" ||
    envValues().MAS2_ZAP_DISABLE === "true"
  )
    return "disabled";
  const tools = path.join(root, ".local", "runtime-tools");
  if (
    !existsSync(path.join(tools, "java", "bin", "java")) ||
    !existsSync(path.join(tools, "zap", "ZAP_2.17.1", "zap-2.17.1.jar")) ||
    !existsSync(
      path.join(tools, "zap", "ZAP_2.17.1", "plugin", "exim-beta-0.22.0.zap"),
    )
  )
    return "unavailable";
  const sha256 = (file) =>
    createHash("sha256").update(readFileSync(file)).digest("hex");
  if (
    sha256(path.join(tools, "zap", "ZAP_2.17.1", "zap-2.17.1.jar")) !==
      "6592d3a4fa08069326f2b3c79949bd8230e64c76b8ddaf3b4cbd9d4c3da8f267" ||
    sha256(
      path.join(tools, "zap", "ZAP_2.17.1", "plugin", "exim-beta-0.22.0.zap"),
    ) !== "80ce526c6366f053c5428f663cfc6abdab313616475cdcf0b296e33fdb146f57"
  )
    return "integrity_failed";
  const check = spawnSync(
    "wsl.exe",
    ["-u", "root", "--", "unshare", "--net", "--", "ip", "-o", "link", "show"],
    {
      encoding: "utf8",
      timeout: 20_000,
      windowsHide: true,
    },
  );
  return check.status === 0 &&
    /^[0-9]+: lo:/.test(check.stdout.trim()) &&
    check.stdout.trim().split(/\r?\n/).length === 1
    ? "available_on_demand"
    : "isolation_unavailable";
}
async function status() {
  const state = readJson(statePath);
  const lab = readJson(labPath);
  const env = envValues();
  const online = Object.fromEntries(
    ["app", "engine", "reports"].map((key) => [
      key,
      managedAlive(state?.[key]) ? "running" : "stopped",
    ]),
  );
  const ready = online.app === "running" && (await waitUntil(appReady, 5));
  let tasks = null;
  if (env.DATABASE_URL && (await dbReady(env))) {
    const postgres = (await import("postgres")).default;
    const client = postgres(env.DATABASE_URL, { max: 1, connect_timeout: 3 });
    try {
      const rows =
        await client`select status, count(*)::int as count from jobs where status in ('queued', 'running') group by status`;
      tasks = {
        pending: rows.find((row) => row.status === "queued")?.count ?? 0,
        running: rows.find((row) => row.status === "running")?.count ?? 0,
      };
    } catch {
      tasks = null;
    } finally {
      await client.end({ timeout: 1 });
    }
  }
  const zap = localZapStatus();
  console.log(
    JSON.stringify(
      {
        mode: env.DATABASE_URL ? "LAB" : "DEMO",
        application: online.app,
        readiness: ready,
        postgres: pgRunning() ? "running" : "stopped",
        postgresOwned: Boolean(state?.postgresManaged),
        engineWorker: workerPulse("engine", state?.engine, true),
        reportWorker: workerPulse("reports", state?.reports, true),
        tasks,
        lab: managedAlive(lab?.process) ? lab.origin : "stopped",
        provider:
          env.AI_EXTERNAL_EXECUTION_APPROVED === "true" && env.OPENAI_API_KEY
            ? "external enabled"
            : "Mock default",
        tools: [
          "web.http_metadata",
          "web.security_headers",
          "web.tls_inspection",
          ...(zap === "available_on_demand" ? ["web.passive_analysis"] : []),
        ],
        zap,
      },
      null,
      2,
    ),
  );
}
function logs() {
  const names = ["app", "engine", "reports", "postgres", "lab"];
  const wanted = process.argv[3] ?? "all";
  if (wanted !== "all" && !names.includes(wanted))
    throw new Error(`Choose all or one of: ${names.join(", ")}`);
  const secrets = Object.entries(envValues())
    .filter(
      ([key, value]) =>
        (key.includes("SECRET") ||
          key.includes("KEY") ||
          key === "DATABASE_URL") &&
        value,
    )
    .map(([, value]) => value);
  for (const name of names.filter(
    (item) => wanted === "all" || item === wanted,
  )) {
    const file = path.join(runtime, `${name}.log`);
    if (!existsSync(file)) continue;
    let content = readFileSync(file, "utf8").slice(-12000);
    for (const secret of secrets)
      content = content.replaceAll(secret, "[REDACTED]");
    content = content
      .replace(/postgres(?:ql)?:\/\/[^\s]+/gi, "[DATABASE_URL]")
      .replace(/sk-[A-Za-z0-9_-]{20,}/g, "[API_KEY]")
      .replace(
        /(password|token|authorization|cookie)(["'\s]*[:=]["'\s]*)([^\s,"'}]+)/gi,
        "$1$2[REDACTED]",
      )
      .replace(
        /(\?[A-Za-z0-9_=&%-]{0,200})(?:token|key|secret)=([^\s&#]+)/gi,
        "$1[REDACTED]",
      );
    console.log(`--- ${name} ---\n${content}`);
  }
}
function opensslPath() {
  const candidates = [
    process.env.MAS2_OPENSSL,
    "C:\\Program Files\\Git\\usr\\bin\\openssl.exe",
    "openssl",
  ];
  for (const candidate of candidates) {
    if (!candidate) continue;
    const result = spawnSync(candidate, ["version"], {
      encoding: "utf8",
      timeout: 5000,
      windowsHide: true,
    });
    if (result.status === 0) return candidate;
  }
  throw new Error(
    "OpenSSL is unavailable. Set MAS2_OPENSSL to an already installed verified binary.",
  );
}
async function labStart() {
  const current = readJson(labPath);
  if (managedAlive(current?.process))
    return console.log(`Lab already running: ${current.origin}`);
  const openssl = opensslPath();
  const temp = mkdtempSync(path.join(tmpdir(), "mas2-lab-"));
  const certPath = path.join(temp, "lab-cert.pem");
  const keyPath = path.join(temp, "lab-key.pem");
  const port = 64134;
  try {
    const result = spawnSync(
      openssl,
      [
        "req",
        "-x509",
        "-newkey",
        "rsa:2048",
        "-nodes",
        "-sha256",
        "-days",
        "2",
        "-subj",
        "/CN=localhost",
        "-addext",
        "subjectAltName=DNS:localhost,IP:127.0.0.1",
        "-keyout",
        keyPath,
        "-out",
        certPath,
      ],
      { encoding: "utf8", timeout: 15000, windowsHide: true },
    );
    if (result.status !== 0)
      throw new Error("Could not create temporary lab certificate.");
    const lab = {
      origin: `https://localhost:${port}`,
      certPath,
      temp,
      process: spawnManaged(
        "lab",
        [
          path.join(root, "scripts", "mas-lab-server.mjs"),
          certPath,
          keyPath,
          String(port),
        ],
        {},
        "mas-lab-server.mjs",
      ),
    };
    saveJson(labPath, lab);
    const ready = await waitUntil(() => labHealthy(lab), 5);
    if (!ready) throw new Error("Lab did not become ready.");
    await restartEngineForLab();
    console.log(`Synthetic lab: ${lab.origin}/headers-missing`);
    console.log(
      `Healthy headers: ${lab.origin}/healthy ; weak headers: ${lab.origin}/headers-weak`,
    );
    console.log(
      "Register the exact URL as a Web Application asset. Create a technical assessment and request human approval; no authorization is granted automatically.",
    );
  } catch (error) {
    const lab = readJson(labPath);
    if (lab?.temp === temp) {
      stopManaged(lab.process);
      rmSync(labPath);
    }
    rmSync(temp, { recursive: true, force: true });
    throw error;
  }
}
async function labHealthy(lab) {
  const https = await import("node:https");
  return new Promise((resolve) => {
    const request = https.get(
      `${lab.origin}/healthy`,
      { ca: readFileSync(lab.certPath), timeout: 2000 },
      (response) => {
        response.resume();
        resolve(response.statusCode === 200);
      },
    );
    request.on("error", () => resolve(false));
    request.on("timeout", () => {
      request.destroy();
      resolve(false);
    });
  });
}
async function restartEngineForLab() {
  const state = readJson(statePath);
  if (!state?.engine) return;
  if (!stopManaged(state.engine))
    throw new Error(
      "Could not verify and stop the managed engine worker for lab change.",
    );
  state.engine = spawnWorker(
    "engine",
    "engine-worker.ts",
    workerEnvironment(config()),
  );
  saveJson(statePath, state);
  if (
    !(await waitUntil(() => workerPulse("engine", state.engine).online, 30)) ||
    !managedAlive(state.engine)
  )
    throw new Error(
      `Engine worker did not become ready after lab change. ${workerFailure("engine", state.engine)}. Inspect mas:logs engine.`,
    );
}
async function labStop() {
  const lab = readJson(labPath);
  if (!lab) return console.log("Lab is already stopped.");
  stopManaged(lab.process);
  const resolved = typeof lab.temp === "string" ? path.resolve(lab.temp) : "";
  if (
    path.dirname(resolved) === path.resolve(tmpdir()) &&
    path.basename(resolved).startsWith("mas2-lab-") &&
    lab.certPath === path.join(resolved, "lab-cert.pem")
  )
    rmSync(resolved, { recursive: true, force: true });
  rmSync(labPath);
  await restartEngineForLab();
  console.log("Lab stopped and temporary certificate removed.");
}
try {
  if (command === "setup") await setup();
  else if (command === "start") await start();
  else if (command === "stop") await stop();
  else if (command === "status") await status();
  else if (command === "logs") logs();
  else if (command === "lab-start") await labStart();
  else if (command === "lab-stop") await labStop();
  else
    throw new Error(
      "Use setup, start, stop, status, logs, lab-start or lab-stop.",
    );
} catch (error) {
  console.error(`MAS local: ${error.message}`);
  process.exitCode = 1;
}
