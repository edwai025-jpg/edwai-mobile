const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

class ApiError extends Error { constructor(m, s) { super(m); this.statusCode = s; } }

function harness(saveProfile) {
  const values = new Map();
  const calls = [];
  const storage = {
    getItem: async k => values.get(k) ?? null,
    setItem: async (k, v) => { values.set(k, v); },
    removeItem: async k => { values.delete(k); },
  };
  const api = { auth: { saveProfile: async (token, data) => { calls.push(data); return saveProfile(data); } } };
  const modules = { "@react-native-async-storage/async-storage": { default: storage }, "./api": { default: api, ApiError } };
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, "../services/ageConsentStore.ts"), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: false },
  }).outputText;
  vm.runInNewContext(code, { exports, JSON, Date, require: n => modules[n] });
  return { m: exports, values, calls };
}

const consent = { accepted: true, guardian_name: "Ravi Kumar", guardian_contact: "ravi@example.com", relationship: "parent" };

test("only 400 and 422 count as the server refusing the new fields", () => {
  const { m } = harness();
  assert.equal(m.isFieldRejection(new ApiError("x", 422)), true);
  assert.equal(m.isFieldRejection(new ApiError("x", 400)), true);
  assert.equal(m.isFieldRejection(new ApiError("x", 500)), false);
  assert.equal(m.isFieldRejection(new ApiError("x", 401)), false);
  assert.equal(m.isFieldRejection(new Error("network")), false);
});

test("the retry payload drops only the age fields", () => {
  const { m } = harness();
  const out = m.withoutAgeFields({ full_name: "Asha", board_id: 3, age_group: "under_18", guardian_consent: consent });
  assert.deepEqual({ ...out }, { full_name: "Asha", board_id: 3 });
});

test("an answer is remembered per account and read back", async () => {
  const { m } = harness();
  await m.rememberAgeAnswer(7, { age_group: "under_18", guardian_consent: consent });
  assert.equal((await m.readAgeAnswer(7)).age_group, "under_18");
  assert.equal(await m.readAgeAnswer(8), null);
});

test("sync resends the stored consent and clears it once the server keeps age_group", async () => {
  const { m, calls } = harness(() => ({ success: true, user: { id: 7, age_group: "under_18" } }));
  await m.rememberAgeAnswer(7, { age_group: "under_18", guardian_consent: consent });
  await m.syncAgeAnswer(7, null, "tok");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].guardian_consent.guardian_name, "Ravi Kumar");
  assert.equal(await m.readAgeAnswer(7), null);
});

test("sync keeps the stored consent while the server still drops it or fails", async () => {
  const dropped = harness(() => ({ success: true, user: { id: 7 } }));
  await dropped.m.rememberAgeAnswer(7, { age_group: "under_18", guardian_consent: consent });
  await dropped.m.syncAgeAnswer(7, null, "tok");
  assert.notEqual(await dropped.m.readAgeAnswer(7), null);

  const failing = harness(() => { throw new ApiError("bad", 422); });
  await failing.m.rememberAgeAnswer(7, { age_group: "18_plus" });
  await failing.m.syncAgeAnswer(7, null, "tok");
  assert.notEqual(await failing.m.readAgeAnswer(7), null);
});

test("sync sends nothing when the server already has the age group, and clears the copy", async () => {
  const { m, calls } = harness(() => ({}));
  await m.rememberAgeAnswer(7, { age_group: "18_plus" });
  await m.syncAgeAnswer(7, "18_plus", "tok");
  assert.equal(calls.length, 0);
  assert.equal(await m.readAgeAnswer(7), null);
});
