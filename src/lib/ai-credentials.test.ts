import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { decryptCredential, encryptCredential } from "./ai-credentials";

test("credential encryption uses authenticated organization and provider binding", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "mas2-ai-crypto-"));
  const file = path.join(dir, "master.json");
  const before = process.env.MAS2_AI_MASTER_KEY_FILE;
  try {
    writeFileSync(
      file,
      JSON.stringify({
        version: 1,
        key: randomBytes(32).toString("base64url"),
      }),
    );
    process.env.MAS2_AI_MASTER_KEY_FILE = file;
    const secret = "synthetic-test-key-123456";
    const encrypted = encryptCredential(secret, "org-a", "openai");
    assert.ok(encrypted.startsWith("v1."));
    assert.ok(!encrypted.includes(secret));
    assert.equal(decryptCredential(encrypted, "org-a", "openai"), secret);
    assert.throws(() => decryptCredential(encrypted, "org-b", "openai"));
    assert.throws(() => decryptCredential(encrypted, "org-a", "google"));
    assert.throws(() => decryptCredential(`${encrypted}x`, "org-a", "openai"));
  } finally {
    if (before === undefined) delete process.env.MAS2_AI_MASTER_KEY_FILE;
    else process.env.MAS2_AI_MASTER_KEY_FILE = before;
    rmSync(dir, { recursive: true, force: true });
  }
});
