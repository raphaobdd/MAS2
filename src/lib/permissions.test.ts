import assert from "node:assert/strict";
import { test } from "node:test";
import { can, canManageRole } from "./permissions";

test("viewer cannot mutate and analyst has scoped permissions", () => {
  for (const permission of [
    "assets.write",
    "assessments.create",
    "findings.write",
    "reports.write",
    "connectors.write",
  ] as const)
    assert.equal(can("VIEWER", permission), false);
  assert.equal(can("ANALYST", "assets.write"), true);
  assert.equal(can("ANALYST", "connectors.write"), false);
  assert.equal(can("ADMIN", "findings.write"), true);
});

test("admin cannot grant or modify owner and admin roles", () => {
  assert.equal(canManageRole("ADMIN", "OWNER", "VIEWER"), false);
  assert.equal(canManageRole("ADMIN", "ADMIN", "ANALYST"), false);
  assert.equal(canManageRole("ADMIN", "VIEWER", "OWNER"), false);
  assert.equal(canManageRole("ADMIN", "VIEWER", "ANALYST"), true);
  assert.equal(canManageRole("OWNER", "ADMIN", "OWNER"), true);
});
