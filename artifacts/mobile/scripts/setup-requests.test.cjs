const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "../components/onboarding/DashboardSetup.tsx"), "utf8");
const ast = ts.createSourceFile("DashboardSetup.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const callbacks = {};
function visit(node) {
  if (ts.isVariableDeclaration(node) && ["submitBoardReq", "submitClassReq", "runPartial", "loadMed"].includes(node.name.getText(ast))) {
    const expression = node.initializer;
    callbacks[node.name.getText(ast)] = ts.isCallExpression(expression)
      ? expression.arguments[0].getText(ast) : expression.getText(ast);
  }
  ts.forEachChild(node, visit);
}
visit(ast);
function evaluate(expression, scope) {
  const exports = {};
  const code = ts.transpileModule(`exports.callback = ${expression}`, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(code, { exports, Error, ...scope });
  return exports.callback;
}
function fixture(overrides = {}) {
  const calls = [], changes = [];
  const scope = {
    stateId: 1, boardId: 2, boardReqName: "Requested Board", boardReqClass: "Class 12",
    classReqName: "Requested Class", boards: [{ id: 2, name: "Existing Board" }],
    confirmed: { current: new Set() }, ambiguous: { current: new Set() },
    reqLock: { current: false }, alive: { current: true }, AMBIG: "Ambiguous; use own books or check with support.",
    setBoardReqBusy: () => {}, setClassReqBusy: () => {}, setPartialBusy: () => {},
    setBoardReqMsg: value => changes.push(value), setClassReqMsg: value => changes.push(value),
    setPartial: value => changes.push(value),
    isAmbiguous: () => true,
    errorText: error => error.message,
    requestCurriculum: async payload => { calls.push(["request", JSON.parse(JSON.stringify(payload))]); return { success: true, id: 9 }; },
    props: { validateProfile: () => true, onPartialSave: async payload => { calls.push(["save", payload]); throw new Error("Save failed"); } },
    ...overrides,
  };
  scope.runPartial = evaluate(callbacks.runPartial, scope);
  return { calls, changes, scope };
}
test("confirmed class request survives a failed partial save without another request POST", async () => {
  const h = fixture();
  const request = evaluate(callbacks.submitClassReq, h.scope);
  await request();
  assert.equal(h.calls[0][0], "request");
  assert.equal(h.calls[0][1].board_id, 2);
  assert.equal(h.calls[1][0], "save");
  assert.match(h.changes.at(-1).text, /retry saving/);
  await request();
  assert.equal(h.calls.filter(call => call[0] === "request").length, 1);
  assert.equal(h.calls.filter(call => call[0] === "save").length, 2);
  assert.equal(h.scope.reqLock.current, false);
});
test("missing board request is not a profile save or curriculum completion", async () => {
  const h = fixture();
  await evaluate(callbacks.submitBoardReq, h.scope)();
  assert.deepEqual(h.calls.map(call => call[0]), ["request"]);
  assert.equal(h.calls[0][1].board_id, null);
  assert.equal(h.calls[0][1].class_name_requested, "Class 12");
});
test("ambiguous board/class responses block manual duplicate POSTs in the mounted draft", async () => {
  for (const name of ["submitBoardReq", "submitClassReq"]) {
    let sends = 0;
    const h = fixture({ requestCurriculum: async () => { sends++; throw new Error("Connection lost"); } });
    const send = evaluate(callbacks[name], h.scope);
    await send(); await send();
    assert.equal(sends, 1);
    assert.equal(h.calls.length, 0);
    assert.match(h.changes.at(-1).text, /Ambiguous/);
    assert.equal(h.scope.reqLock.current, false);
  }
});
test("new medium lookup cannot be replaced by an older class response", async () => {
  const pending = new Map(), changes = [];
  const scope = {
    medGen: { current: 0 },
    setMedLoading: () => {}, setMedErr: () => {}, setMedKey: key => changes.push(["scope", key]),
    setMediums: list => changes.push(["list", list]), setMediumId: () => {},
    errorText: error => error.message,
    api: { data: { getMediumsForClass: id => new Promise(resolve => pending.set(id, resolve)) } },
  };
  const load = evaluate(callbacks.loadMed, scope);
  load("1-2-3", 3); load("1-2-5", 5);
  pending.get(5)([{ id: 6, name: "New Medium" }]);
  await new Promise(resolve => setImmediate(resolve));
  const before = changes.length;
  pending.get(3)([{ id: 4, name: "Old Medium" }]);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(changes.length, before);
  assert.equal(changes.at(-1)[1], "1-2-5");
});
