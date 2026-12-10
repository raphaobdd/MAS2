import { createHash } from "node:crypto";

export function diagnosticFingerprint(
  encryptedKey: string,
  model: string,
  limits: unknown,
) {
  return createHash("sha256")
    .update(JSON.stringify([encryptedKey, model, limits]))
    .digest("hex");
}

export function diagnosticAdmission(
  now: number,
  leaseUntil: Date | null,
  lastStartedAt: Date | null,
): "reserved" | "busy" | "rate_limited" {
  if (leaseUntil && leaseUntil.getTime() > now) return "busy";
  if (lastStartedAt && now - lastStartedAt.getTime() < 60_000)
    return "rate_limited";
  return "reserved";
}
