import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import bcrypt from "bcryptjs";
import express from "express";
import jwt from "jsonwebtoken";
import { USER_ROLE, USER_ROLES } from "../../shared/userRoles.js";
import { signAccessToken } from "../src/config/jwt.js";

const secret = "t2-test-signing-secret-0123456789abcdef";
const originalEnv = {
  JWT_SECRET: process.env.JWT_SECRET,
  SUPABASE_URL: process.env.SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
};
const serviceRoleKey = `header.${Buffer.from(JSON.stringify({ role: "service_role" })).toString("base64url")}.signature`;
process.env.JWT_SECRET = secret;
process.env.SUPABASE_URL = "https://example.supabase.co";
process.env.SUPABASE_SERVICE_ROLE_KEY = serviceRoleKey;
const [{ default: app }, { supabase }] = await Promise.all([
  import("../src/app.js"),
  import("../src/config/supabase.js"),
]);
const teamMemberId = "11111111-1111-4111-8111-111111111111";
const disabledMemberId = "22222222-2222-4222-8222-222222222222";
const pastorId = "33333333-3333-4333-8333-333333333333";
const adminId = "44444444-4444-4444-8444-444444444444";
const assignedSubmissionId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const unassignedSubmissionId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const store = {
  users: [
    { id: teamMemberId, full_name: "Team Member", email: "team@example.org", role: "team_member", is_active: true, session_version: 0, created_at: "2026-01-01T00:00:00.000Z" },
    { id: disabledMemberId, full_name: "Disabled Member", email: "disabled@example.org", role: "team_member", is_active: false, session_version: 0, created_at: "2026-01-01T00:00:00.000Z" },
    { id: pastorId, full_name: "Pastor", email: "pastor@example.org", role: "pastor", is_active: true, session_version: 0, created_at: "2026-01-01T00:00:00.000Z" },
    { id: adminId, full_name: "Administrator", email: "admin@example.org", role: "admin", is_active: true, session_version: 0, created_at: "2026-01-01T00:00:00.000Z" },
  ],
  first_timers: [
    { id: assignedSubmissionId, full_name: "Assigned Guest", email: "assigned@example.org", phone_number: "123", gender: "male", status: "student", assigned_to: teamMemberId, follow_up_status: "pending", created_at: "2026-01-03T00:00:00.000Z" },
    { id: unassignedSubmissionId, full_name: "Other Guest", email: "other@example.org", phone_number: "456", gender: "female", status: "professional", assigned_to: null, follow_up_status: "contacted", created_at: "2026-01-02T00:00:00.000Z" },
  ],
  follow_up_notes: [
    { id: "note-later", first_timer_id: assignedSubmissionId, user_id: pastorId, note: "Shared an invitation.", contact_method: "phone", outcome: "reached", created_at: "2026-03-02T10:00:00.000Z" },
    { id: "note-earlier", first_timer_id: assignedSubmissionId, user_id: teamMemberId, note: "No answer.", contact_method: "whatsapp", outcome: "no_answer", created_at: "2026-03-01T10:00:00.000Z" },
    { id: "note-unassigned", first_timer_id: unassignedSubmissionId, user_id: pastorId, note: "Please visit next Sunday.", contact_method: "in_person", outcome: "callback_requested", created_at: "2026-03-03T10:00:00.000Z" },
  ],
  guest_engagement_events: [],
};

const matches = (row, filters) => filters.every(({ field, operator, value }) => {
  if (operator === "eq") return row[field] === value;
  if (operator === "neq") return row[field] !== value;
  if (operator === "gte") return row[field] >= value;
  if (operator === "lt") return row[field] < value;
  return true;
});

let metricsRpcParameters = null;
let metricsRpcError = null;
const metricsRpcData = {
  period: {
    startDate: "2026-03-01",
    endDate: "2026-03-31",
    previousStartDate: "2026-01-29",
    previousEndDate: "2026-02-28",
    timezone: "Africa/Lagos",
  },
  current: {
    submissions: 2,
    pendingFollowUps: 1,
    followUpCoverage: { targetHours: 24, onTime: 1, eligible: 1, notYetDue: 1, percent: 100 },
    followUpOutcomes: { attemptedSubmissions: 1, connectedSubmissions: 1 },
    pendingAgeBands: [
      { band: "under_1_day", label: "Under 1 day", count: 1 },
      { band: "1_3_days", label: "1-3 days", count: 0 },
      { band: "4_7_days", label: "4-7 days", count: 0 },
      { band: "over_7_days", label: "Over 7 days", count: 0 },
    ],
    medianResponseMinutes: 60,
    discoverySources: [
      { source: "Friend", count: 1 },
      { source: "Not specified", count: 1 },
    ],
    membershipInterest: [{ response: "interested", count: 2 }],
  },
  previous: { submissions: 1 },
  submissionTrend: {
    interval: "day",
    timezone: "Africa/Lagos",
    total: 2,
    buckets: [
      { startDate: "2026-03-01", endDate: "2026-03-01", count: 1, partial: false },
      { startDate: "2026-03-02", endDate: "2026-03-02", count: 1, partial: false },
    ],
  },
  engagementJourney: {
    timezone: "Africa/Lagos",
    observationWindowDays: 90,
    rateDenominator: "mature_cohort_submissions",
    cohorts: [],
  },
};
const makeQuery = (table) => {
  let action = "select";
  let values;
  let filters = [];
  let first = 0;
  let last = Number.POSITIVE_INFINITY;
  let head = false;
  const orderings = [];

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
    lt(field, value) {
      filters.push({ field, operator: "lt", value });
      return this;
    },
    or() {
      return this;
    },
    order(field, { ascending = true } = {}) {
      orderings.push({ field, ascending });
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
      const withNoteAuthor = (row) => {
        if (table === "follow_up_notes") {
          const author = store.users.find((user) => user.id === row.user_id);
          return {
            ...row,
            user: author ? { id: author.id, full_name: author.full_name } : null,
          };
        }
        if (table === "guest_engagement_events") {
          const actor = store.users.find((user) => user.id === row.recorded_by);
          return {
            ...row,
            actor: actor ? { id: actor.id, full_name: actor.full_name } : null,
          };
        }
        return row;
      };

      if (action === "insert") {
        const inserted = values.map((value, index) => ({
          id: value.id || `test-insert-${store[table].length + index}`,
          created_at: value.created_at || new Date().toISOString(),
          recorded_at: value.recorded_at || new Date().toISOString(),
          is_active: value.is_active ?? true,
          session_version: value.session_version ?? 0,
          assigned_to: value.assigned_to ?? null,
          ...value,
        }));
        store[table].push(...inserted);
        const responseRows = inserted.map(withNoteAuthor);
        return { data: single ? responseRows[0] : responseRows, error: null, count: inserted.length };
      }

      const selected = rows.filter((row) => matches(row, filters));
      if (action === "update") {
        selected.forEach((row) => {
          const invalidatesSessions = ["role", "is_active", "password_hash"]
            .some((field) => Object.hasOwn(values, field) && row[field] !== values[field]);
          Object.assign(row, values);
          if (invalidatesSessions) row.session_version += 1;
        });
        return { data: single ? selected[0] || null : selected, error: null, count: selected.length };
      }
      if (action === "delete") {
        const deleted = selected.map((row) => ({ ...row }));
        store[table] = rows.filter((row) => !selected.includes(row));
        return { data: single ? deleted[0] || null : deleted, error: null, count: selected.length };
      }

      if (head) {
        return { data: null, error: null, count: selected.length };
      }
      const ordered = ["follow_up_notes", "guest_engagement_events"].includes(table)
        ? [...selected].sort((left, right) => {
          for (const { field, ascending } of orderings) {
            const comparison = String(left[field] ?? "").localeCompare(String(right[field] ?? ""));
            if (comparison !== 0) return ascending ? comparison : -comparison;
          }
          return 0;
        })
        : selected;
      const paged = ordered.slice(first, last + 1).map(withNoteAuthor);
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
let originalRpc;

before(async () => {
  originalFrom = supabase.from;
  originalRpc = supabase.rpc;
  supabase.from = (table) => makeQuery(table);
  supabase.rpc = (functionName, parameters) => {
    if (functionName === "mark_first_timer_followed_with_interaction") {
      const submission = store.first_timers.find((row) => (
        row.id === parameters.p_first_timer_id &&
        row.assigned_to === parameters.p_user_id
      ));
      const user = store.users.find((row) => (
        row.id === parameters.p_user_id &&
        row.role === "team_member" &&
        row.is_active
      ));
      if (!submission || !user) return Promise.resolve({ data: null, error: null });

      submission.follow_up_status = parameters.p_follow_up_status;
      submission.updated_at = new Date().toISOString();
      const interaction = {
        id: `status-interaction-${store.follow_up_notes.length}`,
        first_timer_id: submission.id,
        user_id: user.id,
        note: parameters.p_note,
        contact_method: parameters.p_contact_method,
        outcome: parameters.p_outcome,
        created_at: new Date().toISOString(),
      };
      store.follow_up_notes.push(interaction);
      return Promise.resolve({
        data: { submission: { ...submission }, interaction },
        error: null,
      });
    }

    assert.equal(functionName, "get_dashboard_analytics_with_trend");
    metricsRpcParameters = parameters;
    return Promise.resolve({
      data: metricsRpcError ? null : metricsRpcData,
      error: metricsRpcError,
    });
  };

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
  supabase.rpc = originalRpc;
  for (const [name, value] of Object.entries(originalEnv)) {
    if (value === undefined) {
      delete process.env[name];
    } else {
      process.env[name] = value;
    }
  }
});

const tokenFor = (id) => {
  const user = store.users.find((record) => record.id === id);
  return signAccessToken(user);
};

const request = (path, { id, token, method = "GET", body } = {}) => fetch(`${baseUrl}${path}`, {
  method,
  headers: {
    ...(token || id ? { Authorization: `Bearer ${token || tokenFor(id)}` } : {}),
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
        phoneNumber: "08000000000",
        gender: "male",
        dateOfBirth: "2000-01-01",
        residenceAddress: "Somewhere",
        status: "student",
        studentInstitution: "Example University",
        studentFaculty: "Science",
        studentDepartment: "Biology",
        studentLevel: "300",
        howDidYouHear: "friend",
        followUpStatus: "contacted",
        assignedTo: teamMemberId,
      },
    });
    const payload = await response.json();

    assert.equal(response.status, 201);
    assert.equal(payload.data.followUpStatus, "pending");
    assert.equal(payload.data.assignedTo, null);
    assert.equal(payload.data.prayerRequests, null);
  });

  await t.test("intake rejects missing required fields without inserting a submission", async () => {
    const countBefore = store.first_timers.length;
    const response = await request("/first-timers", {
      method: "POST",
      body: { fullName: "Incomplete Guest", phoneNumber: "789" },
    });

    assert.equal(response.status, 400);
    assert.equal(store.first_timers.length, countBefore);
  });

  await t.test("intake rejects incomplete student details without inserting a submission", async () => {
    const countBefore = store.first_timers.length;
    const response = await request("/first-timers", {
      method: "POST",
      body: {
        fullName: "Student Guest",
        email: "student@example.org",
        phoneNumber: "08000000000",
        gender: "female",
        dateOfBirth: "2000-01-01",
        residenceAddress: "Somewhere",
        status: "student",
        studentInstitution: "Example University",
        studentFaculty: "Science",
        studentDepartment: "",
        studentLevel: "300",
        howDidYouHear: "friend",
      },
    });

    assert.equal(response.status, 400);
    assert.equal(store.first_timers.length, countBefore);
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

test("user role definitions match the database and reject unsupported roles", async (t) => {
  const schemaSql = readFileSync(new URL("../schema.sql", import.meta.url), "utf8");
  const databaseRoleDefinition = schemaSql.match(/CREATE TYPE user_role_type AS ENUM \(([^)]+)\)/);

  assert.ok(databaseRoleDefinition, "database schema should define user_role_type");
  const databaseRoles = [...databaseRoleDefinition[1].matchAll(/'([^']+)'/g)]
    .map(([, role]) => role);
  assert.deepEqual(databaseRoles, USER_ROLES);

  await t.test("all supported roles can be created and promoted", async () => {
    const createdUserIds = [];
    try {
      for (const role of USER_ROLES) {
        const createResponse = await request("/users", {
          id: adminId,
          method: "POST",
          body: {
            fullName: `Role Test ${role}`,
            email: `role-test-${role}@example.org`,
            password: "temporary-password",
            role,
          },
        });
        const created = await createResponse.json();

        assert.equal(createResponse.status, 201);
        assert.equal(created.data.role, role);
        createdUserIds.push(created.data.id);
      }

      const targetUserId = createdUserIds[0];
      for (const role of USER_ROLES) {
        const response = await request(`/users/${targetUserId}/role`, {
          id: adminId,
          method: "PATCH",
          body: { role },
        });
        const payload = await response.json();

        assert.equal(response.status, 200);
        assert.equal(payload.data.role, role);
        assert.equal(store.users.find((user) => user.id === targetUserId).role, role);
      }
    } finally {
      for (const id of createdUserIds) {
        const createdUserIndex = store.users.findIndex((user) => user.id === id);
        if (createdUserIndex !== -1) store.users.splice(createdUserIndex, 1);
      }
    }
  });

  await t.test("super_admin is rejected for creation and promotion before persistence", async () => {
    const usersBefore = store.users.length;
    const createResponse = await request("/users", {
      id: adminId,
      method: "POST",
      body: {
        fullName: "Unsupported Role User",
        email: "unsupported-role@example.org",
        password: "temporary-password",
        role: "super_admin",
      },
    });
    assert.equal(createResponse.status, 400);
    assert.equal(store.users.length, usersBefore);

    const targetUser = store.users.find((user) => user.id === teamMemberId);
    const originalRole = targetUser.role;
    const originalSessionVersion = targetUser.session_version;
    const updateResponse = await request(`/users/${teamMemberId}/role`, {
      id: adminId,
      method: "PATCH",
      body: { role: "super_admin" },
    });

    assert.equal(updateResponse.status, 400);
    assert.equal(targetUser.role, originalRole);
    assert.equal(targetUser.session_version, originalSessionVersion);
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
    const submission = store.first_timers.find(({ id }) => id === assignedSubmissionId);
    const originalStatus = submission.follow_up_status;
    const originalNotes = [...store.follow_up_notes];

    try {
      const missingDetailsResponse = await request(`/first-timers/${assignedSubmissionId}`, {
        id: teamMemberId,
        method: "PATCH",
        body: { followUpStatus: "contacted" },
      });
      assert.equal(missingDetailsResponse.status, 400);
      assert.equal(submission.follow_up_status, originalStatus);

      const integratedWithoutDetailsResponse = await request(`/first-timers/${assignedSubmissionId}`, {
        id: teamMemberId,
        method: "PATCH",
        body: { followUpStatus: "integrated" },
      });
      assert.equal(integratedWithoutDetailsResponse.status, 400);
      assert.equal(submission.follow_up_status, originalStatus);

      const invalidDetailsResponse = await request(`/first-timers/${assignedSubmissionId}`, {
        id: teamMemberId,
        method: "PATCH",
        body: {
          followUpStatus: "contacted",
          followUpInteraction: { note: "   ", contactMethod: "phone", outcome: "reached" },
        },
      });
      assert.equal(invalidDetailsResponse.status, 400);
      assert.equal(store.follow_up_notes.length, originalNotes.length);

      const updateResponse = await request(`/first-timers/${assignedSubmissionId}`, {
        id: teamMemberId,
        method: "PATCH",
        body: {
          followUpStatus: "contacted",
          followUpInteraction: {
            note: "Called and invited Amina to the newcomers gathering.",
            contactMethod: "phone",
            outcome: "reached",
          },
        },
      });
      const updatePayload = await updateResponse.json();
      assert.equal(updateResponse.status, 200);
      assert.equal(updatePayload.data.followUpStatus, "contacted");
      assert.equal(updatePayload.interaction.note, "Called and invited Amina to the newcomers gathering.");
      assert.equal(updatePayload.interaction.author.fullName, "Team Member");
      assert.equal(store.follow_up_notes.length, originalNotes.length + 1);
      assert.equal(store.follow_up_notes.at(-1).user_id, teamMemberId);

      const assignmentResponse = await request(`/first-timers/${assignedSubmissionId}`, {
        id: teamMemberId,
        method: "PATCH",
        body: { assignedTo: pastorId },
      });
      assert.equal(assignmentResponse.status, 403);
    } finally {
      submission.follow_up_status = originalStatus;
      store.follow_up_notes.splice(0, store.follow_up_notes.length, ...originalNotes);
    }
  });
});

test("submission date filters use inclusive Africa/Lagos calendar days", async (t) => {
  await t.test("the selected day filters the table and CSV export", async () => {
    const listResponse = await request(
      "/first-timers?dateFrom=2026-01-03&dateTo=2026-01-03",
      { id: adminId }
    );
    const listPayload = await listResponse.json();

    assert.equal(listResponse.status, 200);
    assert.deepEqual(listPayload.data.map(({ id }) => id), [assignedSubmissionId]);
    assert.equal(listPayload.pagination.total, 1);

    const csvResponse = await request(
      "/first-timers/export?dateFrom=2026-01-03&dateTo=2026-01-03",
      { id: adminId }
    );
    const csv = await csvResponse.text();
    assert.equal(csvResponse.status, 200);
    assert.match(csv, /Assigned Guest/);
    assert.doesNotMatch(csv, /Other Guest/);
  });

  await t.test("invalid or reversed date ranges are rejected", async () => {
    const invalidDate = await request(
      "/first-timers?dateFrom=2026-02-30",
      { id: adminId }
    );
    const reversedRange = await request(
      "/first-timers?dateFrom=2026-01-04&dateTo=2026-01-03",
      { id: adminId }
    );

    assert.equal(invalidDate.status, 400);
    assert.equal(reversedRange.status, 400);
  });
});

test("follow-up notes preserve assignment scope, attribution, and chronological persistence", async (t) => {
  await t.test("anonymous users cannot retrieve or create notes", async () => {
    const path = `/first-timers/${assignedSubmissionId}/follow-up-notes`;
    assert.equal((await request(path)).status, 401);
    assert.equal((await request(path, {
      method: "POST",
      body: { note: "A call was made.", contactMethod: "phone", outcome: "reached" },
    })).status, 401);
  });

  await t.test("team members can read and add notes only for assigned submissions", async () => {
    const path = `/first-timers/${assignedSubmissionId}/follow-up-notes`;
    const listResponse = await request(path, { id: teamMemberId });
    const listPayload = await listResponse.json();

    assert.equal(listResponse.status, 200);
    assert.deepEqual(listPayload.data.map(({ id }) => id), ["note-earlier", "note-later"]);
    assert.equal(listPayload.data[0].author.fullName, "Team Member");
    assert.equal(listPayload.data[0].outcome, "no_answer");

    const notesBefore = store.follow_up_notes.length;
    const invalidResponse = await request(path, {
      id: teamMemberId,
      method: "POST",
      body: { note: "   ", contactMethod: "phone", outcome: "reached" },
    });
    assert.equal(invalidResponse.status, 400);
    assert.equal(store.follow_up_notes.length, notesBefore);

    const invalidOutcomeResponse = await request(path, {
      id: teamMemberId,
      method: "POST",
      body: { note: "A valid note.", contactMethod: "phone", outcome: "unknown" },
    });
    assert.equal(invalidOutcomeResponse.status, 400);
    assert.equal(store.follow_up_notes.length, notesBefore);

    const createResponse = await request(path, {
      id: teamMemberId,
      method: "POST",
      body: {
        note: "  Invited them to the newcomers gathering.  ",
        contactMethod: "whatsapp",
        outcome: "callback_requested",
        userId: pastorId,
        createdAt: "2000-01-01T00:00:00.000Z",
      },
    });
    assert.equal(createResponse.status, 400);
    assert.equal(store.follow_up_notes.length, notesBefore);

    const validCreateResponse = await request(path, {
      id: teamMemberId,
      method: "POST",
      body: {
        note: "  Invited them to the newcomers gathering.  ",
        contactMethod: "whatsapp",
        outcome: "callback_requested",
      },
    });
    const created = await validCreateResponse.json();
    const persisted = store.follow_up_notes.find(({ id }) => id === created.data.id);

    assert.equal(validCreateResponse.status, 201);
    assert.equal(created.data.note, "Invited them to the newcomers gathering.");
    assert.equal(created.data.author.fullName, "Team Member");
    assert.equal(persisted.user_id, teamMemberId);
    assert.equal(persisted.outcome, "callback_requested");
    assert.ok(persisted.created_at);

    const unassignedPath = `/first-timers/${unassignedSubmissionId}/follow-up-notes`;
    assert.equal((await request(unassignedPath, { id: teamMemberId })).status, 404);
    assert.equal((await request(unassignedPath, {
      id: teamMemberId,
      method: "POST",
      body: { note: "Unauthorized note.", contactMethod: "phone", outcome: "reached" },
    })).status, 404);

    const refreshedResponse = await request(path, { id: teamMemberId });
    const refreshed = await refreshedResponse.json();
    assert.deepEqual(
      refreshed.data.map(({ note }) => note),
      ["No answer.", "Shared an invitation.", "Invited them to the newcomers gathering."]
    );
  });

  await t.test("pastors and administrators can access notes for unassigned submissions", async () => {
    const path = `/first-timers/${unassignedSubmissionId}/follow-up-notes`;
    const pastorResponse = await request(path, { id: pastorId });
    const pastorPayload = await pastorResponse.json();
    assert.equal(pastorResponse.status, 200);
    assert.equal(pastorPayload.data[0].author.fullName, "Pastor");

    const adminResponse = await request(path, {
      id: adminId,
      method: "POST",
      body: { note: "Follow-up scheduled.", contactMethod: "in_person", outcome: "reached" },
    });
    const adminPayload = await adminResponse.json();
    assert.equal(adminResponse.status, 201);
    assert.equal(adminPayload.data.author.fullName, "Administrator");
  });
});

test("engagement events preserve journey history and enforce recording permissions", async (t) => {
  const assignedPath = `/first-timers/${assignedSubmissionId}/engagement-events`;
  const unassignedPath = `/first-timers/${unassignedSubmissionId}/engagement-events`;

  await t.test("anonymous users cannot read or record engagement events", async () => {
    assert.equal((await request(assignedPath)).status, 401);
    assert.equal((await request(assignedPath, {
      method: "POST",
      body: { eventType: "return_visit", occurredAt: "2026-03-05T12:00:00.000Z" },
    })).status, 401);
  });

  await t.test("assigned team members can record dated events and repeated visits remain auditable", async () => {
    const invalidPayloadResponse = await request(assignedPath, {
      id: teamMemberId,
      method: "POST",
      body: {
        eventType: "return_visit",
        occurredAt: "2026-03-05T12:00:00.000Z",
        recordedBy: pastorId,
      },
    });
    assert.equal(invalidPayloadResponse.status, 400);

    for (const invalidEvent of [
      { eventType: "integrated", occurredAt: "2026-03-05T12:00:00.000Z" },
      { eventType: "return_visit", occurredAt: "2026-01-03T00:00:00.000Z" },
      { eventType: "return_visit", occurredAt: "2026-01-02T12:00:00.000Z" },
      { eventType: "return_visit", occurredAt: new Date(Date.now() + 86_400_000).toISOString() },
    ]) {
      const response = await request(assignedPath, {
        id: teamMemberId,
        method: "POST",
        body: invalidEvent,
      });
      assert.equal(response.status, 400);
    }

    const eventTypesBefore = store.guest_engagement_events.length;
    const firstResponse = await request(assignedPath, {
      id: teamMemberId,
      method: "POST",
      body: { eventType: "return_visit", occurredAt: "2026-03-05T12:00:00.000Z" },
    });
    const firstPayload = await firstResponse.json();
    assert.equal(firstResponse.status, 201);
    assert.equal(firstPayload.data.eventType, "return_visit");
    assert.equal(firstPayload.data.recordedBy.fullName, "Team Member");

    const secondResponse = await request(assignedPath, {
      id: teamMemberId,
      method: "POST",
      body: { eventType: "return_visit", occurredAt: "2026-03-04T12:00:00.000Z" },
    });
    assert.equal(secondResponse.status, 201);
    assert.equal(store.guest_engagement_events.length, eventTypesBefore + 2);
    assert.equal(store.guest_engagement_events.at(-1).recorded_by, teamMemberId);

    const listResponse = await request(assignedPath, { id: teamMemberId });
    const listPayload = await listResponse.json();
    assert.equal(listResponse.status, 200);
    assert.deepEqual(
      listPayload.data.map(({ occurredAt }) => occurredAt),
      ["2026-03-04T12:00:00.000Z", "2026-03-05T12:00:00.000Z"]
    );
  });

  await t.test("team members cannot record formal membership or access unassigned events", async () => {
    const membershipResponse = await request(assignedPath, {
      id: teamMemberId,
      method: "POST",
      body: { eventType: "formal_member", occurredAt: "2026-03-05T12:00:00.000Z" },
    });
    assert.equal(membershipResponse.status, 403);

    assert.equal((await request(unassignedPath, { id: teamMemberId })).status, 404);
    assert.equal((await request(unassignedPath, {
      id: teamMemberId,
      method: "POST",
      body: { eventType: "return_visit", occurredAt: "2026-03-05T12:00:00.000Z" },
    })).status, 404);
  });

  await t.test("pastors can record a skipped-stage membership event for any guest", async () => {
    const response = await request(unassignedPath, {
      id: pastorId,
      method: "POST",
      body: { eventType: "formal_member", occurredAt: "2026-03-05T12:00:00.000Z" },
    });
    const payload = await response.json();

    assert.equal(response.status, 201);
    assert.equal(payload.data.eventType, "formal_member");
    assert.equal(store.guest_engagement_events.at(-1).recorded_by, pastorId);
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

  await t.test("metrics return aggregate-only data for the requested period", async () => {
    let response;
    let payload;
    response = await request("/metrics?startDate=2026-03-01&endDate=2026-03-31", { id: adminId });
    payload = await response.json();

    assert.equal(response.status, 200);
    assert.deepEqual(metricsRpcParameters, {
      p_start_date: "2026-03-01",
      p_end_date: "2026-03-31",
    });
    assert.equal(payload.data.current.submissions, 2);
    assert.equal(payload.data.current.followUpCoverage.percent, 100);
    assert.equal(payload.data.current.followUpCoverage.targetHours, 24);
    assert.equal(payload.data.current.followUpOutcomes.connectedSubmissions, 1);
    assert.equal(
      payload.data.current.pendingAgeBands.reduce((total, band) => total + band.count, 0),
      payload.data.current.pendingFollowUps
    );
    assert.equal(payload.data.period.timezone, "Africa/Lagos");
    assert.deepEqual(Object.keys(payload.data).sort(), [
      "current",
      "engagementJourney",
      "period",
      "previous",
      "submissionTrend",
    ]);
    assert.equal(payload.data.submissionTrend.total, payload.data.current.submissions);
    assert.equal(payload.data.engagementJourney.observationWindowDays, 90);
    assert.doesNotMatch(JSON.stringify(payload.data), /full_name|phone_number|email|residence_address|prayer_requests|note/i);
  });

  await t.test("metrics reject incomplete, invalid, and reversed date ranges", async () => {
    for (const path of [
      "/metrics?startDate=2026-03-01",
      "/metrics?startDate=2026-02-30&endDate=2026-03-01",
      "/metrics?startDate=2026-03-02&endDate=2026-03-01",
    ]) {
      const response = await request(path, { id: adminId });
      assert.equal(response.status, 400, `${path} should be rejected`);
    }
  });

  await t.test("metrics default to the latest 30 reporting dates", async () => {
    const response = await request("/metrics", { id: adminId });

    assert.equal(response.status, 200);
    const { p_start_date: startDate, p_end_date: endDate } = metricsRpcParameters;
    assert.match(startDate, /^\d{4}-\d{2}-\d{2}$/);
    assert.match(endDate, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(
      (Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`)) / 86_400_000,
      29
    );
  });

  await t.test("metrics database failures return an API error", async (t) => {
    t.mock.method(console, "error", () => {});
    metricsRpcError = new Error("Metrics query failed.");
    let response;
    try {
      response = await request("/metrics", { id: adminId });
    } finally {
      metricsRpcError = null;
    }

    assert.equal(response.status, 500);
  });

  await t.test("administrators can export submissions", async () => {
    const response = await request("/first-timers/export", { id: adminId });
    const csv = await response.text();

    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /text\/csv/);
    assert.match(csv, /Full Name/);
    assert.match(csv, /Assigned Guest/);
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
    const originalToken = tokenFor(created.data.id);

    const deactivateResponse = await request(`/users/${created.data.id}/status`, {
      id: adminId,
      method: "PATCH",
      body: { isActive: false },
    });
    assert.equal(deactivateResponse.status, 200);

    const accessResponse = await request("/first-timers", { token: originalToken });
    assert.equal(accessResponse.status, 401);

    const reactivateResponse = await request(`/users/${created.data.id}/status`, {
      id: adminId,
      method: "PATCH",
      body: { isActive: true },
    });
    assert.equal(reactivateResponse.status, 200);

    const oldSessionResponse = await request("/first-timers", { token: originalToken });
    assert.equal(oldSessionResponse.status, 401);

    const activeToken = tokenFor(created.data.id);
    const deleteResponse = await request(`/users/${created.data.id}`, {
      id: adminId,
      method: "DELETE",
    });
    assert.equal(deleteResponse.status, 200);

    const deletedAccountResponse = await request("/first-timers", { token: activeToken });
    assert.equal(deletedAccountResponse.status, 401);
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

test("expired and malformed access tokens are rejected", async () => {
  const expiredToken = jwt.sign(
    { sub: teamMemberId, sessionVersion: store.users.find((user) => user.id === teamMemberId).session_version },
    secret,
    { algorithm: "HS256", expiresIn: -1 }
  );

  const expiredResponse = await request("/auth/me", { token: expiredToken });
  assert.equal(expiredResponse.status, 401);

  const malformedResponse = await request("/auth/me", { token: "not-a-jwt" });
  assert.equal(malformedResponse.status, 401);
});

test("password changes and role changes invalidate prior sessions", async (t) => {
  const user = store.users.find((record) => record.id === teamMemberId);
  user.password_hash = await bcrypt.hash("current-password", 4);

  await t.test("password change invalidates all existing sessions", async () => {
    const oldToken = tokenFor(teamMemberId);
    const response = await request("/auth/change-password", {
      token: oldToken,
      method: "PUT",
      body: { currentPassword: "current-password", newPassword: "next-password" },
    });
    assert.equal(response.status, 200);

    const oldSessionResponse = await request("/auth/me", { token: oldToken });
    assert.equal(oldSessionResponse.status, 401);

    const signinResponse = await request("/auth/signin", {
      method: "POST",
      body: { email: user.email, password: "next-password" },
    });
    const signinPayload = await signinResponse.json();
    assert.equal(signinResponse.status, 200);

    const newSessionResponse = await request("/auth/me", {
      token: signinPayload.data.accessToken,
    });
    assert.equal(newSessionResponse.status, 200);
  });

  await t.test("role change invalidates the old token and new sessions use the new role", async () => {
    const oldToken = tokenFor(teamMemberId);
    const response = await request(`/users/${teamMemberId}/role`, {
      id: adminId,
      method: "PATCH",
      body: { role: "pastor" },
    });
    assert.equal(response.status, 200);

    const oldSessionResponse = await request("/auth/me", { token: oldToken });
    assert.equal(oldSessionResponse.status, 401);

    const signinResponse = await request("/auth/signin", {
      method: "POST",
      body: { email: user.email, password: "next-password" },
    });
    const signinPayload = await signinResponse.json();
    assert.equal(signinResponse.status, 200);

    const metricsResponse = await request("/metrics", {
      token: signinPayload.data.accessToken,
    });
    assert.equal(metricsResponse.status, 200);
  });
});

test("administrators can delete submissions and missing submissions return 404", async () => {
  const response = await request(`/first-timers/${unassignedSubmissionId}`, {
    id: adminId,
    method: "DELETE",
  });

  assert.equal(response.status, 200);

  const missingResponse = await request(`/first-timers/${unassignedSubmissionId}`, {
    id: adminId,
    method: "DELETE",
  });
  assert.equal(missingResponse.status, 404);
});
