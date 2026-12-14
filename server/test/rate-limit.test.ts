import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import test from "node:test";
import express from "express";
import { rateLimit } from "../src/middleware/rate-limit.js";

test("rate limit blocks attempts after the configured allowance", async t => {
  const app = express();
  app.get("/login", rateLimit(2, 60_000), (_req, res) => res.sendStatus(204));
  const server = app.listen(0);
  await once(server, "listening");
  t.after(() => new Promise<void>((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
  }));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Test server did not bind to a TCP port.");
  const url = `http://127.0.0.1:${(address as AddressInfo).port}/login`;

  const responses = await Promise.all([fetch(url), fetch(url), fetch(url)]);
  assert.deepEqual(responses.map(response => response.status), [204, 204, 429]);
  assert.equal(responses[2].headers.get("retry-after"), "60");
});
