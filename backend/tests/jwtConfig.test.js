import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import jwt from "jsonwebtoken";
import { getJwtSecret, signAccessToken, verifyAccessToken } from "../src/config/jwt.js";

const secret = "t2-test-secret-with-at-least-32-bytes";
const originalSecret = process.env.JWT_SECRET;

after(() => {
  if (originalSecret === undefined) {
    delete process.env.JWT_SECRET;
  } else {
    process.env.JWT_SECRET = originalSecret;
  }
});

test("JWT configuration requires an explicitly configured secret of at least 32 bytes", () => {
  delete process.env.JWT_SECRET;
  assert.throws(() => getJwtSecret(), /JWT_SECRET/);
  assert.throws(() => getJwtSecret(""), /JWT_SECRET/);
  assert.throws(() => getJwtSecret("x".repeat(31)), /JWT_SECRET/);
  assert.equal(getJwtSecret("x".repeat(32)), "x".repeat(32));
});

test("access tokens carry subject and session version and reject invalid claims", () => {
  process.env.JWT_SECRET = secret;
  const token = signAccessToken({ id: "user-123", session_version: 4 });
  const decoded = verifyAccessToken(token);

  assert.equal(decoded.sub, "user-123");
  assert.equal(decoded.sessionVersion, 4);
  assert.equal(decoded.role, undefined);

  const wrongSecretToken = jwt.sign(
    { sub: "user-123", sessionVersion: 4 },
    "another-secret-with-at-least-32-bytes",
    { algorithm: "HS256" }
  );
  assert.throws(() => verifyAccessToken(wrongSecretToken));

  const invalidClaimsToken = jwt.sign("not-an-object", secret, { algorithm: "HS256" });
  assert.throws(() => verifyAccessToken(invalidClaimsToken), /Invalid access token claims/);
});

test("backend startup fails when JWT_SECRET is too short", () => {
  const backendDirectory = fileURLToPath(new URL("..", import.meta.url));
  const result = spawnSync(process.execPath, ["server.js"], {
    cwd: backendDirectory,
    env: {
      ...process.env,
      JWT_SECRET: "short",
      SUPABASE_URL: "https://example.supabase.co",
      SUPABASE_SERVICE_ROLE_KEY: `header.${Buffer.from(JSON.stringify({ role: "service_role" })).toString("base64url")}.signature`,
    },
    encoding: "utf8",
    timeout: 10_000,
  });

  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /JWT_SECRET must be explicitly configured/);
  assert.doesNotMatch(`${result.stdout}${result.stderr}`, /short/);
});
