import assert from "node:assert/strict";
import { test } from "node:test";
import {
  canTransition,
  planSchema,
  securitySchema,
  validatePlan,
} from "./engine/definitions";
import { mockProvider } from "./engine/providers";
import { hashPlan } from "./engine/store";

test("run transitions require approval and terminal states stay terminal", () => {
  assert.equal(canTransition("DRAFT", "RUNNING"), false);
  assert.equal(canTransition("AWAITING_APPROVAL", "APPROVED"), true);
  assert.equal(canTransition("CANCELLED", "RUNNING"), false);
});
test("plan policy rejects unapproved capabilities and hashes canonical content", async () => {
  const input = {
    objective: "Review supplied evidence",
    assetName: "Synthetic API",
    evidence: [],
  };
  const result = await mockProvider.run(
    "orchestrator",
    "mock-v1",
    input,
    new AbortController().signal,
  );
  const plan = validatePlan(planSchema.parse(result.output));
  assert.throws(() =>
    validatePlan({
      ...plan,
      steps: plan.steps.map((step, index) =>
        index === 1 ? { ...step, capabilities: ["execute_scanner"] } : step,
      ),
    }),
  );
  assert.equal(
    hashPlan({ a: 1, b: { x: 2, y: 3 } }),
    hashPlan({ b: { y: 3, x: 2 }, a: 1 }),
  );
});
test("agent output schemas reject malformed evidence analysis", () => {
  assert.equal(
    securitySchema.safeParse({
      observations: [
        {
          statement: "claim",
          evidenceIds: ["not-a-uuid"],
          hypothesis: "x",
          proposedVerification: "x",
        },
      ],
    }).success,
    false,
  );
});
