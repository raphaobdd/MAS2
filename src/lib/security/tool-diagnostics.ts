import { existsSync } from "node:fs";
import path from "node:path";
import { registry, type ToolId } from "./registry";
import { zapRuntimeStatus } from "./zap-runtime";

export function toolRequirements(id: ToolId) {
  if (id === "web.passive_analysis")
    return [
      "Official OWASP ZAP 2.17.1 or compatible with Import/Export HAR add-on",
      "Portable Temurin JRE 21 and ZAP 2.17.1 with Import/Export 0.22.0",
      "WSL2 network namespace with loopback-only administrative API and no outbound route",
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
    return "One captured HEAD response only; passive alerts are observations and do not prove exploitation.";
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
  const runtime = zapRuntimeStatus();
  const softwarePresent = zapSoftwarePresent();
  return {
    softwarePresent,
    javaMajor: runtime.operational ? 21 : null,
    zapVersion: runtime.operational ? "2.17.1" : null,
    isolationVerified: runtime.isolation,
    operational: runtime.operational,
    detail: runtime.detail,
  };
}

export function zapSoftwarePresent() {
  if (
    existsSync(
      path.resolve(
        process.cwd(),
        ".local/runtime-tools/zap/ZAP_2.17.1/zap-2.17.1.jar",
      ),
    )
  )
    return true;
  const roots = [
    process.env.MAS2_ZAP_HOME,
    "C:\\Program Files\\ZAP\\Zed Attack Proxy",
    "C:\\Program Files\\OWASP\\Zed Attack Proxy",
  ].filter((item): item is string => Boolean(item));
  return roots.some((root) => existsSync(path.join(root, "zap.bat")));
}
