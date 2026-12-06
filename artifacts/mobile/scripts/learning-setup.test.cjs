const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

function load(file, scope = {}) {
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, file), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: false },
  }).outputText;
  vm.runInNewContext(code, { exports, process: { env: {} }, Error, URL, URLSearchParams, FormData, Blob, ...scope });
  return exports;
}
const validation = load("../services/onboarding.ts");
const setup = load("../services/learningSetup.ts", { require: () => validation });
const learner = { id: 33, name: "New Student", profileComplete: false };
test("own material readiness does not require legacy completion or academics", () => {
  assert.equal(setup.learningSetupReady(learner, "own", true, false), true);
  assert.equal(setup.learningSetupReady({ ...learner, name: "आरव कुमार" }, "own", true, false), true);
  assert.equal(setup.learningSetupReady(learner, "curated", true, false), false);
  assert.equal(setup.learningSetupReady({ ...learner, boardId: 2, classId: 3 }, "curated", true, false), true);
  assert.equal(setup.learningSetupReady({ ...learner, profileComplete: true, boardId: 2 }, "curated", true, false), false);
});
test("source choice and authoritative agreement status always gate readiness", () => {
  for (const mode of ["own", "curated"]) {
    const user = { ...learner, boardId: 2, classId: 3 };
    assert.equal(setup.learningSetupReady(user, mode, false, false), false);
    assert.equal(setup.learningSetupReady(user, mode, true, true), false);
    assert.equal(setup.learningSetupReady(user, mode, true, false, true), false);
  }
  assert.equal(setup.learningSetupReady({ ...learner, name: "--" }, "own", true, false), false);
});
test("preferences are isolated by account and initial choice follows the handoff", () => {
  assert.notEqual(setup.sourcePreferenceKey(1), setup.sourcePreferenceKey(2));
  assert.equal(setup.initialLearningSource({ ...learner, name: "" }, null).sourceChosen, false);
  assert.equal(setup.initialLearningSource(learner, "own").sourceChosen, true);
  assert.equal(setup.initialLearningSource({ ...learner, classId: 3 }, null).mode, "curated");
  assert.equal(setup.initialLearningSource({ ...learner, orgId: 6, name: "" }, null).sourceChosen, true);
});

test("shared setup endpoints preserve the existing account and documented payloads", async () => {
  const calls = [];
  const fixture = {
    "/api/onboarding/status": { requires_terms: true, terms_version: "server-terms", privacy_notice_version: "server-privacy" },
    "/api/onboarding/catalogue?state_id=1&board_id=2": { states: [], boards: [], classes: [{ id: 3, name: "Class", ready_count: 1 }] },
  };
  const api = load("../services/api.ts", {
    require: () => ({ Platform: { OS: "ios" } }),
    fetch: async (url, options) => {
      const key = new URL(url).pathname + new URL(url).search;
      calls.push({ key, body: options.body ? JSON.parse(options.body) : null, headers: options.headers });
      return { ok: true, status: 200, text: async () => JSON.stringify(fixture[key] ?? { success: true }) };
    },
  }).default;
  const status = await api.onboarding.getStatus("fixture");
  assert.equal(status.terms_version, "server-terms");
  assert.equal((await api.onboarding.getCatalogue(1, 2)).classes[0].id, 3);
  await api.onboarding.sendEmailCode("fixture", "fixture@example.com");
  await api.onboarding.verifyEmail("fixture", "fixture@example.com", "012345");
  await api.auth.saveProfile("fixture", { full_name: "New Student", learning_terms: {
    accepted: true, terms_version: status.terms_version, privacy_notice_version: status.privacy_notice_version,
  } });
  assert.equal(calls[2].key, "/api/auth/email/send-for-profile");
  assert.equal(calls[3].key, "/api/auth/email/verify-for-profile");
  assert.equal(calls[3].body.otp, "012345");
  assert.deepEqual(Object.keys(calls[4].body).sort(), ["full_name", "learning_terms"]);
  assert.equal(calls[4].body.learning_terms.accepted, true);
  assert.equal(calls[4].headers.Authorization, "Bearer fixture");
});

test("status errors and malformed catalogues fail closed, not as accepted terms or empty success", async () => {
  const api = load("../services/api.ts", {
    require: () => ({ Platform: { OS: "ios" } }),
    fetch: async () => ({ ok: true, status: 200, text: async () => JSON.stringify({}) }),
  }).default;
  await assert.rejects(api.onboarding.getStatus("fixture"), /could not load/);
  await assert.rejects(api.onboarding.getCatalogue(), /could not load/);
});

test("OTP challenges honor server expiry and keep contact out of persistent storage", () => {
  class ApiError extends Error { constructor(statusCode, data) { super(); this.statusCode = statusCode; this.data = data; } }
  let time = 100000;
  class Clock extends Date { static now() { return time; } }
  const otp = load("../services/otpChallenge.ts", { Date: Clock, require: () => ({ ApiError }) });
  const challenge = otp.rememberChallenge("phone", "+919876543210", { sent: true, retry_after: 600, otp_expires_in: 600 });
  assert.equal(challenge.retryAt, 700000);
  assert.ok(otp.resumeChallenge("phone", "+919876543210"));
  time = 700001;
  assert.equal(otp.resumeChallenge("phone", "+919876543210"), null);
  assert.equal(otp.recoverPendingChallenge("email", "fixture@example.com", new ApiError(429, { retry_after: 60 })), null);
  const resumed = otp.recoverPendingChallenge("email", "fixture@example.com", new ApiError(429, {
    otp_pending: true, otp_expires_in: 300, retry_after: 300, otp_identifier: "fixture@example.com",
  }));
  assert.equal(resumed.value, "fixture@example.com");
  assert.equal(resumed.retryAt, time + 300000);
  otp.forgetChallenge();
  assert.equal(otp.getActiveChallenge(), null);
});
