import { lookup } from "node:dns/promises";
import { readFileSync } from "node:fs";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { isIP } from "node:net";
import { checkServerIdentity, connect as tlsConnect } from "node:tls";

export type Destination = { url: URL; address: string; lab: boolean };
function publicIpv4(address: string) {
  const parts = address.split(".").map(Number);
  const [a, b] = parts;
  return (
    parts.length === 4 &&
    parts.every((v) => Number.isInteger(v) && v >= 0 && v <= 255) &&
    a > 0 &&
    a < 224 &&
    a !== 10 &&
    a !== 127 &&
    !(a === 100 && b >= 64 && b <= 127) &&
    !(a === 169 && b === 254) &&
    !(a === 172 && b >= 16 && b <= 31) &&
    !(a === 192 && (b === 0 || b === 88 || b === 168)) &&
    !(a === 198 && (b === 18 || b === 19)) &&
    !(a === 198 && b === 51) &&
    !(a === 203 && b === 0 && parts[2] === 113) &&
    address !== "255.255.255.255"
  );
}
const metadata = new Set([
  "169.254.169.254",
  "100.100.100.200",
  "metadata.google.internal",
]);
export function normalizeScope(raw: string): string {
  const url = new URL(raw);
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.hash ||
    !url.hostname ||
    url.port === "0"
  )
    throw new Error("Invalid scope URL");
  if (metadata.has(url.hostname.toLowerCase()))
    throw new Error("Metadata destination denied");
  return url.href;
}
export async function resolveDestination(
  raw: string,
  exactScope: string,
): Promise<Destination> {
  const normalized = normalizeScope(raw);
  if (normalized !== normalizeScope(exactScope))
    throw new Error("Destination outside exact scope");
  const url = new URL(normalized);
  const lab =
    process.env.SECURITY_LAB_ORIGIN === url.origin &&
    url.hostname === "localhost";
  if (lab) return { url, address: "127.0.0.1", lab };
  if (process.env.SECURITY_EXTERNAL_EXECUTION_APPROVED !== "true")
    throw new Error("External security execution disabled");
  if (isIP(url.hostname) || metadata.has(url.hostname.toLowerCase()))
    throw new Error("IP and metadata destinations denied");
  if (url.port && url.port !== (url.protocol === "https:" ? "443" : "80"))
    throw new Error("Public destination port denied");
  const answers = await lookup(url.hostname, { all: true, verbatim: true });
  if (
    !answers.length ||
    answers.some((a) => a.family !== 4 || !publicIpv4(a.address))
  )
    throw new Error("Internal destination denied");
  return { url, address: answers[0].address, lab };
}
function caFor(destination: Destination): Buffer | undefined {
  if (!destination.lab) return undefined;
  const path = process.env.SECURITY_LAB_CA_FILE;
  if (!path) throw new Error("Lab CA certificate is required");
  return readFileSync(path);
}
export async function head(destination: Destination, signal: AbortSignal) {
  const started = Date.now();
  const url = destination.url;
  const secure = url.protocol === "https:";
  return await new Promise<{
    status: number;
    headers: Record<string, string>;
    durationMs: number;
    redirect: string | null;
  }>((resolve, reject) => {
    const req = (secure ? httpsRequest : httpRequest)(
      url,
      {
        method: "HEAD",
        agent: false,
        signal,
        timeout: 5000,
        maxHeaderSize: 8192,
        lookup: (_hostname, options, callback) => {
          if (options.all)
            callback(null, [{ address: destination.address, family: 4 }]);
          else callback(null, destination.address, 4);
        },
        ...(secure
          ? {
              ca: caFor(destination),
              rejectUnauthorized: true,
              servername: url.hostname,
            }
          : {}),
      },
      (res) => {
        const peer = res.socket.remoteAddress?.replace(/^::ffff:/, "");
        if (peer !== destination.address) {
          req.destroy();
          reject(new Error("Connected address changed"));
          return;
        }
        const allowed = [
          "content-type",
          "content-length",
          "content-security-policy",
          "strict-transport-security",
          "x-content-type-options",
          "x-frame-options",
          "referrer-policy",
          "permissions-policy",
          "location",
        ];
        const headers = Object.fromEntries(
          allowed.flatMap((key) => {
            const value = res.headers[key];
            if (typeof value !== "string") return [];
            if (key === "location") {
              try {
                const redirect = new URL(value, url);
                return [
                  [
                    key,
                    `${redirect.origin}${redirect.pathname}`.slice(0, 1000),
                  ],
                ];
              } catch {
                return [[key, "invalid redirect"]];
              }
            }
            return [[key, value.slice(0, 1000)]];
          }),
        );
        res.destroy();
        resolve({
          status: res.statusCode ?? 0,
          headers,
          durationMs: Date.now() - started,
          redirect:
            res.statusCode && res.statusCode >= 300 && res.statusCode < 400
              ? (headers.location ?? null)
              : null,
        });
      },
    );
    req.on("timeout", () => req.destroy(new Error("Request timed out")));
    req.on("error", reject);
    req.end();
  });
}
export async function inspectTls(
  destination: Destination,
  signal: AbortSignal,
) {
  if (destination.url.protocol !== "https:")
    throw new Error("TLS is not applicable to HTTP");
  const started = Date.now();
  return await new Promise<{
    validTo: string;
    issuer: string;
    hostnameMatches: boolean;
    chainValid: boolean;
    protocol: string | null;
    durationMs: number;
  }>((resolve, reject) => {
    const socket = tlsConnect(
      {
        host: destination.address,
        port: Number(destination.url.port || 443),
        servername: destination.url.hostname,
        ca: caFor(destination),
        rejectUnauthorized: true,
        timeout: 5000,
      },
      () => {
        if (
          socket.remoteAddress?.replace(/^::ffff:/, "") !== destination.address
        ) {
          socket.destroy();
          reject(new Error("Connected address changed"));
          return;
        }
        const cert = socket.getPeerCertificate();
        const hostnameMatches = !checkServerIdentity(
          destination.url.hostname,
          cert,
        );
        const result = {
          validTo: cert.valid_to ?? "",
          issuer: String(cert.issuer?.O ?? "").slice(0, 120),
          hostnameMatches,
          chainValid: socket.authorized,
          protocol: socket.getProtocol(),
          durationMs: Date.now() - started,
        };
        socket.end();
        resolve(result);
      },
    );
    signal.addEventListener(
      "abort",
      () => socket.destroy(new Error("Cancelled")),
      { once: true },
    );
    socket.on("timeout", () => socket.destroy(new Error("TLS timed out")));
    socket.on("error", reject);
  });
}
