import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";

export const keyFile = () =>
  process.env.MAS2_AI_MASTER_KEY_FILE ??
  path.join(process.cwd(), ".local", "ai-master-key.json");

function masterKey(version: number): Buffer {
  const document = JSON.parse(
    readFileSync(/* turbopackIgnore: true */ keyFile(), "utf8"),
  ) as {
    version: number;
    key: string;
  };
  if (document.version !== version)
    throw new Error("AI master key version unavailable");
  const key = Buffer.from(document.key, "base64url");
  if (key.length !== 32) throw new Error("Invalid AI master key");
  return key;
}

export function encryptCredential(
  secret: string,
  organizationId: string,
  provider: string,
) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", masterKey(1), iv);
  cipher.setAAD(Buffer.from(`${organizationId}:${provider}:v1`));
  const encrypted = Buffer.concat([
    cipher.update(secret, "utf8"),
    cipher.final(),
  ]);
  return `v1.${iv.toString("base64url")}.${cipher.getAuthTag().toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptCredential(
  value: string,
  organizationId: string,
  provider: string,
) {
  const [version, ivText, tagText, encryptedText] = value.split(".");
  if (version !== "v1" || !ivText || !tagText || !encryptedText)
    throw new Error("Unsupported credential format");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    masterKey(1),
    Buffer.from(ivText, "base64url"),
  );
  decipher.setAAD(Buffer.from(`${organizationId}:${provider}:v1`));
  decipher.setAuthTag(Buffer.from(tagText, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(encryptedText, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}
