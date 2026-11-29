import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

const originalEnv = {
  SUPABASE_URL: process.env.SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
};
const makeKey = (role) => `header.${Buffer.from(JSON.stringify({ role })).toString("base64url")}.signature`;

process.env.SUPABASE_URL = "https://example.supabase.co";
process.env.SUPABASE_SERVICE_ROLE_KEY = makeKey("service_role");
const { getSupabaseConfig } = await import("../src/config/supabase.js");

after(() => {
  for (const [name, value] of Object.entries(originalEnv)) {
    if (value === undefined) {
      delete process.env[name];
    } else {
      process.env[name] = value;
    }
  }
});

test("Supabase config requires a valid URL and server-side service-role key", () => {
  assert.throws(() => getSupabaseConfig({ SUPABASE_SERVICE_ROLE_KEY: makeKey("service_role") }), /SUPABASE_URL/);
  assert.throws(() => getSupabaseConfig({
    SUPABASE_URL: "https://not-supabase.example",
    SUPABASE_SERVICE_ROLE_KEY: makeKey("service_role"),
  }), /SUPABASE_URL/);
  assert.throws(() => getSupabaseConfig({
    SUPABASE_URL: "http://example.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: makeKey("service_role"),
  }), /SUPABASE_URL/);
  assert.throws(() => getSupabaseConfig({
    SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "",
  }), /SUPABASE_SERVICE_ROLE_KEY/);
  assert.throws(() => getSupabaseConfig({
    SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: makeKey("anon"),
  }), /anon keys are not accepted/);

  assert.deepEqual(getSupabaseConfig({
    SUPABASE_URL: "https://example.supabase.co/",
    SUPABASE_SERVICE_ROLE_KEY: makeKey("service_role"),
  }), {
    url: "https://example.supabase.co",
    serviceRoleKey: makeKey("service_role"),
  });
});

test("server startup fails safely when Supabase service-role credentials are missing or anon", () => {
  const backendDirectory = fileURLToPath(new URL("..", import.meta.url));
  const baseEnv = {
    ...process.env,
    JWT_SECRET: "test-secret-with-at-least-32-bytes",
    SUPABASE_URL: "https://example.supabase.co",
  };

  for (const [serviceRoleKey, expectedError] of [
    ["", /SUPABASE_SERVICE_ROLE_KEY must contain a server-side service-role key/],
    [makeKey("anon"), /anon keys are not accepted/],
  ]) {
    const result = spawnSync(process.execPath, ["server.js"], {
      cwd: backendDirectory,
      env: { ...baseEnv, SUPABASE_SERVICE_ROLE_KEY: serviceRoleKey },
      encoding: "utf8",
      timeout: 10_000,
    });

    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, expectedError);
    if (serviceRoleKey) {
      assert.equal(`${result.stdout}${result.stderr}`.includes(serviceRoleKey), false);
    }
  }
});
