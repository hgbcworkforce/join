import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import bcrypt from "bcryptjs";
import express from "express";
import jwt from "jsonwebtoken";
import app from "../src/app.js";
import { supabase } from "../src/config/supabase.js";

const secret = "t1-test-signing-secret";
const teamMemberId = "11111111-1111-4111-8111-111111111111";
const disabledMemberId = "22222222-2222-4222-8222-222222222222";
const pastorId = "33333333-3333-4333-8333-333333333333";
const adminId = "44444444-4444-4444-8444-444444444444";
const assignedSubmissionId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const unassignedSubmissionId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const store = {
  users: [
    { id: teamMemberId, full_name: "Team Member", email: "team@example.org", role: "team_member", is_active: true, created_at: "2026-01-01T00:00:00.000Z" },
    { id: disabledMemberId, full_name: "Disabled Member", email: "disabled@example.org", role: "team_member", is_active: false, created_at: "2026-01-01T00:00:00.000Z" },
    { id: pastorId, full_name: "Pastor", email: "pastor@example.org", role: "pastor", is_active: true, created_at: "2026-01-01T00:00:00.000Z" },
    { id: adminId, full_name: "Administrator", email: "admin@example.org", role: "admin", is_active: true, created_at: "2026-01-01T00:00:00.000Z" },
  ],
  first_timers: [
    { id: assignedSubmissionId, full_name: "Assigned Guest", email: "assigned@example.org", phone_number: "123", gender: "male", status: "student", assigned_to: teamMemberId, follow_up_status: "pending", created_at: "2026-01-03T00:00:00.000Z" },
    { id: unassignedSubmissionId, full_name: "Other Guest", email: "other@example.org", phone_number: "456", gender: "female", status: "professional", assigned_to: null, follow_up_status: "contacted", created_at: "2026-01-02T00:00:00.000Z" },
  ],
};

const matches = (row, filters) => filters.every(({ field, operator, value }) => {
  if (operator === "eq") return row[field] === value;
  if (operator === "neq") return row[field] !== value;
  if (operator === "gte") return row[field] >= value;
  return true;
});

const makeQuery = (table) => {
  let action = "select";
  let values;
  let filters = [];
  let first = 0;
  let last = Number.POSITIVE_INFINITY;
  let head = false;

  const query = {
    select(_columns, options = {}) {
      head = options.head === true;
      return this;
    },
    eq(field, value) {
      filters.push({ field, operator: "eq", value });
      return this;
    },
    neq(field, value) {
      filters.push({ field, operator: "neq", value });
      return this;
    },
    gte(field, value) {
      filters.push({ field, operator: "gte", value });
      return this;
    },
    or() {
      return this;
    },
    order() {
      return this;
    },
    range(start, end) {
      first = start;
      last = end;
      return this;
    },
    update(updateValues) {
      action = "update";
      values = updateValues;
      return this;
    },
    insert(insertValues) {
      action = "insert";
      values = insertValues;
      return this;
    },
    delete() {
      action = "delete";
      return this;
    },
    maybeSingle() {
      return Promise.resolve(this.execute(true));
    },
    single() {
      return Promise.resolve(this.execute(true));
    },
    execute(single = false) {
      const rows = store[table] || [];

      if (action === "insert") {
        const inserted = values.map((value, index) => ({
          id: value.id || `test-insert-${store[table].length + index}`,
          created_at: value.created_at || new Date().toISOString(),
          is_active: value.is_active ?? true,
          assigned_to: value.assigned_to ?? null,
          ...value,
        }));
        store[table].push(...inserted);
        return { data: single ? inserted[0] : inserted, error: null, count: inserted.length };
      }

      const selected = rows.filter((row) => matches(row, filters));
      if (action === "update") {
        selected.forEach((row) => Object.assign(row, values));
        return { data: single ? selected[0] || null : selected, error: null, count: selected.length };
      }
      if (action === "delete") {
        store[table] = rows.filter((row) => !selected.includes(row));
        return { data: null, error: null, count: selected.length };
      }

      if (head) {
        return { data: null, error: null, count: selected.length };
      }
      const paged = selected.slice(first, last + 1);
      return { data: single ? paged[0] || null : paged, error: null, count: selected.length };
    },
    then(resolve, reject) {
      return Promise.resolve(this.execute()).then(resolve, reject);
    },
  };

  return query;
};

let server;
let baseUrl;
let originalFrom;
let originalSecret;

before(async () => {
  originalSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = secret;
  originalFrom = supabase.from;
  supabase.from = (table) => makeQuery(table);

  server = express();
  server.use(app);
  await new Promise((resolve) => {
    const listener = server.listen(0, "127.0.0.1", resolve);
    server = listener;
  });
  baseUrl = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
  supabase.from = originalFrom;
  if (originalSecret === undefined) {
    delete process.env.JWT_SECRET;
  } else {
    process.env.JWT_SECRET = originalSecret;
  }
});

const tokenFor = (id, role = "team_member") => jwt.sign({ id, role }, secret, { expiresIn: "5m" });

const request = (path, { id, role, method = "GET", body } = {}) => fetch(`${baseUrl}${path}`, {
  method,
  headers: {
    ...(id ? { Authorization: `Bearer ${tokenFor(id, role)}` } : {}),
    ...(body ? { "Content-Type": "application/json" } : {}),
  },
  ...(body ? { body: JSON.stringify(body) } : {}),
});

test("public signup is closed and intake cannot assign or pre-mark submissions", async (t) => {
  await t.test("signup returns forbidden without creating a user", async () => {
    const countBefore = store.users.length;
    const response = await request("/auth/signup", {
      method: "POST",
      body: { fullName: "Uninvited", email: "new@example.org", password: "password" },
    });

    assert.equal(response.status, 403);
    assert.equal(store.users.length, countBefore);
  });

  await t.test("public intake always starts pending and unassigned", async () => {
    const response = await request("/first-timers", {
      method: "POST",
      body: {
        fullName: "Guest",
        email: "guest@example.org",
        phoneNumber: "789",
        gender: "male",
        residenceAddress: "Somewhere",
        status: "student",
        followUpStatus: "contacted",
        assignedTo: teamMemberId,
      },
    });
    const payload = await response.json();

    assert.equal(response.status, 201);
    assert.equal(payload.data.followUpStatus, "pending");
    assert.equal(payload.data.assignedTo, null);
  });
});

test("anonymous, disabled, and role-restricted requests are rejected", async (t) => {
  await t.test("anonymous dashboard access is rejected", async () => {
    const response = await request("/first-timers");
    assert.equal(response.status, 401);
  });

  await t.test("a disabled account cannot use a valid token", async () => {
    const response = await request("/first-timers", { id: disabledMemberId, role: "admin" });
    assert.equal(response.status, 401);
  });

  await t.test("team members cannot access metrics, exports, or the user directory", async () => {
    for (const path of ["/metrics", "/first-timers/export", "/users"]) {
      const response = await request(path, { id: teamMemberId, role: "admin" });
      assert.equal(response.status, 403, `${path} should be forbidden`);
    }
  });

  await t.test("anonymous users cannot access protected exports, metrics, or accounts", async () => {
    for (const path of ["/metrics", "/first-timers/export", "/users"]) {
      const response = await request(path);
      assert.equal(response.status, 401, `${path} should require authentication`);
    }
  });

  await t.test("pastors cannot perform administrator-only actions", async () => {
    const paths = [
      ["/first-timers/export", "GET"],
      [`/first-timers/${unassignedSubmissionId}`, "DELETE"],
      [`/users/${teamMemberId}/status`, "PATCH"],
      [`/users/${teamMemberId}/role`, "PATCH"],
    ];

    for (const [path, method] of paths) {
      const response = await request(path, {
        id: pastorId,
        role: "admin",
        method,
        body: method === "PATCH" ? { isActive: false, role: "admin" } : undefined,
      });
      assert.equal(response.status, 403, `${method} ${path} should be forbidden`);
    }
  });
});

test("team members are limited to assigned submissions and follow-up status changes", async (t) => {
  await t.test("list and search only return assigned submissions", async () => {
    const response = await request("/first-timers?page=1&limit=10", { id: teamMemberId });
    const payload = await response.json();

    assert.equal(response.status, 200);
    assert.deepEqual(payload.data.map((submission) => submission.id), [assignedSubmissionId]);
    assert.equal(payload.pagination.total, 1);
  });

  await t.test("detail access to an unassigned submission is hidden", async () => {
    const response = await request(`/first-timers/${unassignedSubmissionId}`, { id: teamMemberId });
    assert.equal(response.status, 404);
  });

  await t.test("assigned follow-up status can be updated, but assignment cannot", async () => {
    const updateResponse = await request(`/first-timers/${assignedSubmissionId}`, {
      id: teamMemberId,
      method: "PATCH",
      body: { followUpStatus: "contacted" },
    });
    assert.equal(updateResponse.status, 200);

    const assignmentResponse = await request(`/first-timers/${assignedSubmissionId}`, {
      id: teamMemberId,
      method: "PATCH",
      body: { assignedTo: pastorId },
    });
    assert.equal(assignmentResponse.status, 403);
  });
});

test("pastors have oversight access while administrators retain account and export controls", async (t) => {
  await t.test("pastors can view all submissions, metrics, and the staff directory", async () => {
    for (const path of ["/first-timers", "/metrics", "/users"]) {
      const response = await request(path, { id: pastorId });
      assert.equal(response.status, 200, `${path} should be available to pastors`);
    }

    const assignmentResponse = await request(`/first-timers/${unassignedSubmissionId}`, {
      id: pastorId,
      method: "PATCH",
      body: { assignedTo: teamMemberId },
    });
    assert.equal(assignmentResponse.status, 200);
  });

  await t.test("administrators can export submissions", async () => {
    const response = await request("/first-timers/export", { id: adminId });
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /text\/csv/);
  });

  await t.test("admins can provision accounts and deactivate them immediately", async () => {
    const createResponse = await request("/users", {
      id: adminId,
      method: "POST",
      body: {
        fullName: "New Worker",
        email: "new-worker@example.org",
        password: "temporary-password",
        role: "team_member",
      },
    });
    const created = await createResponse.json();

    assert.equal(createResponse.status, 201);
    assert.equal(created.data.isActive, true);

    const deactivateResponse = await request(`/users/${created.data.id}/status`, {
      id: adminId,
      method: "PATCH",
      body: { isActive: false },
    });
    assert.equal(deactivateResponse.status, 200);

    const accessResponse = await request("/first-timers", { id: created.data.id });
    assert.equal(accessResponse.status, 401);
  });
});

test("inactive accounts cannot sign in", async () => {
  const passwordHash = await bcrypt.hash("valid-password", 4);
  store.users.find((user) => user.id === disabledMemberId).password_hash = passwordHash;

  const response = await request("/auth/signin", {
    method: "POST",
    body: { email: "disabled@example.org", password: "valid-password" },
  });

  assert.equal(response.status, 401);
});
