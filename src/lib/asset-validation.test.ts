import assert from "node:assert/strict";
import { test } from "node:test";
import { validIdentifier } from "./asset-validation";

test("asset identifiers are validated by type without network access", () => {
  assert.equal(validIdentifier("Domain", "example.com"), true);
  assert.equal(validIdentifier("Domain", "https://example.com"), false);
  assert.equal(validIdentifier("IP Address", "192.0.2.4"), true);
  assert.equal(validIdentifier("IP Address", "999.1.1.1"), false);
  assert.equal(validIdentifier("Network", "10.0.0.0/24"), true);
  assert.equal(validIdentifier("Network", "10.0.0.0/33"), false);
  assert.equal(validIdentifier("API", "https://api.example.com"), true);
  assert.equal(validIdentifier("API", "http://api.example.com"), false);
});
