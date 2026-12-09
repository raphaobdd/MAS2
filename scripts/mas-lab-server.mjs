import { readFileSync } from "node:fs";
import { createServer } from "node:https";

const [certPath, keyPath, portText] = process.argv.slice(2);
if (!certPath || !keyPath || !/^\d{2,5}$/.test(portText ?? ""))
  throw new Error("Lab certificate, key and port are required");
const server = createServer(
  { cert: readFileSync(certPath), key: readFileSync(keyPath) },
  (request, response) => {
    const path = new URL(request.url ?? "/", "https://localhost").pathname;
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("Content-Type", "text/plain; charset=utf-8");
    if (path === "/healthy") {
      response.setHeader("Strict-Transport-Security", "max-age=3600");
      response.setHeader("X-Content-Type-Options", "nosniff");
      response.setHeader("X-Frame-Options", "DENY");
      response.setHeader("Referrer-Policy", "no-referrer");
      response.setHeader("Permissions-Policy", "geolocation=()");
      response.writeHead(200);
      response.end(
        request.method === "HEAD" ? undefined : "Synthetic healthy route",
      );
    } else if (path === "/headers-missing") {
      response.writeHead(200);
      response.end(
        request.method === "HEAD" ? undefined : "Synthetic missing headers",
      );
    } else if (path === "/headers-weak") {
      response.setHeader("X-Content-Type-Options", "invalid");
      response.setHeader("X-Frame-Options", "ALLOWALL");
      response.writeHead(200);
      response.end(
        request.method === "HEAD" ? undefined : "Synthetic weak headers",
      );
    } else {
      response.writeHead(404);
      response.end();
    }
  },
);
server.listen(Number(portText), "127.0.0.1", () => {
  process.stdout.write(`Lab ready on 127.0.0.1:${portText}\n`);
});
process.on("SIGTERM", () => server.close());
