import assert from "node:assert/strict";
import { test } from "node:test";
import { isPublicIPv4 } from "./connector-guard";

test("connector blocks local, private, reserved and malformed IPv4 addresses", () => {
  for (const address of [
    "127.0.0.1",
    "10.1.2.3",
    "172.16.0.1",
    "192.168.1.1",
    "169.254.169.254",
    "100.64.1.1",
    "198.18.0.1",
    "192.0.2.1",
    "203.0.113.1",
    "0.0.0.0",
    "255.255.255.255",
    "::1",
    "999.1.1.1",
    "1.1.1.",
  ]) {
    assert.equal(isPublicIPv4(address), false, address);
  }
});

test("connector accepts ordinary public IPv4 addresses", () => {
  for (const address of ["1.1.1.1", "8.8.8.8", "93.184.215.14"])
    assert.equal(isPublicIPv4(address), true, address);
});
