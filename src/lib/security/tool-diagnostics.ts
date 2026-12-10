import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { registry, type ToolId } from "./registry";

export function toolRequirements(id: ToolId) {
  if (id === "web.passive_analysis")
    return [
      "Official OWASP ZAP 2.17.1 or compatible with Import/Export HAR add-on",
      "Java 17 or newer on Windows",
      "Verified isolated runtime with loopback-only administrative API and no outbound network access",
      "Authorized MAS-captured HTTP record; no request replay",
    ];
  if (id === "web.tls_inspection")
    return ["Approved exact HTTPS scope", "Validated TLS certificate chain"];
  if (id === "web.security_headers")
    return ["Prior approved HTTP HEAD evidence"];
  return ["Approved exact URL", "Bounded HEAD request"];
}

export function toolLimitations(id: ToolId) {
  if (id === "web.passive_analysis")
    return "ZAP execution is disabled until a compatible official runtime and outbound network isolation are verified locally.";
  if (id === "web.security_headers")
    return "One HEAD response does not prove browser behavior or exploitation.";
  if (id === "web.tls_inspection")
    return "One TLS handshake does not prove application security.";
  return "One HEAD response; no redirects or response body.";
}

export function diagnoseTool(id: ToolId) {
  if (id !== "web.passive_analysis")
    return {
      softwarePresent: true,
      operational: registry[id].available,
      detail:
        "Built-in tool contract available; actual execution still requires an approved assessment.",
    };
  const java = spawnSync("java", ["-version"], {
    encoding: "utf8",
    timeout: 3000,
    windowsHide: true,
  });
  const javaText = `${java.stderr ?? ""} ${java.stdout ?? ""}`;
  const major = Number(javaText.match(/version\s+"(?:1\.)?(\d+)/)?.[1] ?? 0);
  const softwarePresent = zapSoftwarePresent();
  return {
    softwarePresent,
    javaMajor: major || null,
    operational: false,
    detail: !softwarePresent
      ? "Official ZAP runtime not found; no process was started."
      : major < 17
        ? "Java 17 or newer is required; no process was started."
        : "ZAP installation detected, but outbound network isolation is not verified; execution remains disabled.",
  };
}

export function zapSoftwarePresent() {
  const roots = [
    process.env.MAS2_ZAP_HOME,
    "C:\\Program Files\\ZAP\\Zed Attack Proxy",
    "C:\\Program Files\\OWASP\\Zed Attack Proxy",
  ].filter((item): item is string => Boolean(item));
  return roots.some((root) => existsSync(path.join(root, "zap.bat")));
}
