const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

function load(file, modules = {}) {
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, file), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  vm.runInNewContext(code, {
    exports,
    require: name => {
      assert.ok(name in modules, `Unexpected import: ${name}`);
      return modules[name];
    },
  });
  return exports;
}

function nodes(tree) {
  if (!tree || typeof tree !== "object") return [];
  if (Array.isArray(tree)) return Array.from(tree).flatMap(nodes);
  return [tree, ...nodes(tree.props?.children)];
}

function harness({ apple = false, google = true } = {}) {
  const state = [];
  let cursor = 0;
  const calls = [];
  const jsx = (type, props) => ({ type, props });
  const { Colors } = load("../constants/colors.ts");
  const rn = Object.fromEntries([
    "ActivityIndicator", "KeyboardAvoidingView", "Pressable", "ScrollView",
    "Text", "TextInput", "View",
  ].map(name => [name, name]));
  const modules = {
    react: { useEffect: () => {}, useState: initial => {
      const index = cursor++;
      if (!(index in state)) state[index] = initial;
      return [state[index], value => { state[index] = typeof value === "function" ? value(state[index]) : value; }];
    } },
    "react/jsx-runtime": { jsx, jsxs: jsx },
    "react-native": { ...rn, Platform: { OS: "web" }, Alert: {}, StyleSheet: { create: value => value } },
    "@expo/vector-icons": { Feather: "Feather", FontAwesome: "FontAwesome" },
    "expo-image": { Image: "Image" },
    "expo-linking": { openURL: async url => calls.push(["open", url]) },
    "expo-router": { useRouter: () => ({ push: value => calls.push(["push", value]), replace: () => {} }) },
    "react-native-safe-area-context": { useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) },
    "expo-apple-authentication": { AppleAuthenticationButton: "AppleButton", AppleAuthenticationButtonType: { CONTINUE: 1 }, AppleAuthenticationButtonStyle: { BLACK: 1 } },
    "@/components/GoogleAuthWebView": { GoogleAuthWebView: "GoogleAuthWebView" },
    "@/components/RightsFooter": { default: "RightsFooter" },
    "@/constants/storePolicy": { APPLE_SIGNIN_ENABLED: apple, SHOW_GOOGLE_LOGIN: google },
    "@/constants/colors": { Colors },
    "@/constants/shadow": { platformShadow: () => ({}) },
    "@/context/auth": { useAuth: () => ({}) },
    "@/assets/images/eduwai-logo.png": "logo",
    "@/services/api": {
      __esModule: true,
      default: { auth: {
        sendPhoneOtp: async phone => { calls.push(["phone", phone]); return { sent: true }; },
        sendEmailOtp: async email => { calls.push(["email", email]); return { sent: true }; },
      } },
      ApiError: class extends Error {},
    },
    "@/services/otpChallenge": {
      resumeChallenge: () => null,
      rememberChallenge: () => {},
      recoverPendingChallenge: () => null,
      retryDeadline: () => 0,
    },
  };
  const Screen = load("../app/index.tsx", modules).default;
  let tree;
  function render() { cursor = 0; tree = Screen(); }
  render();
  return {
    calls, render,
    all: () => nodes(tree),
    get: id => nodes(tree).find(node => node.props?.testID === id),
  };
}

test("login defaults to phone, exposes email locally, and signup is phone-only", () => {
  const h = harness();
  assert.ok(h.get("login-phone-input"));
  assert.ok(h.get("login-google"));
  h.get("login-alternate-method").props.onPress();
  h.render();
  assert.ok(h.get("login-email-input"));
  h.get("login-mode-signup").props.onPress();
  h.render();
  assert.ok(h.get("login-phone-input"));
  assert.equal(h.get("login-email-input"), undefined);
  assert.equal(h.get("login-alternate-method"), undefined);
  assert.equal(h.get("login-google"), undefined);
  assert.equal(h.calls.length, 0, "presentation switches must not call authentication APIs");
  h.get("login-mode-login").props.onPress();
  h.render();
  assert.ok(h.get("login-phone-input"));
});

test("both modes send the same canonical phone payload without a mode attribute", async () => {
  for (const mode of ["login", "signup"]) {
    const h = harness();
    h.get(`login-mode-${mode}`).props.onPress();
    h.render();
    h.get("login-phone-input").props.onChangeText("9876543210");
    h.render();
    assert.equal(h.get("login-phone-input").props.value, "9876543210");
    await h.get("login-send-otp").props.onPress();
    h.render();
    assert.equal(h.get("login-error"), undefined);
    assert.deepEqual(h.calls[0], ["phone", "+919876543210"]);
    assert.equal(h.calls[1][1], "/otp", "contact must not appear in the navigation URL");
  }
});

test("email still sends through the existing email OTP method", async () => {
  const h = harness();
  h.get("login-alternate-method").props.onPress();
  h.render();
  h.get("login-email-input").props.onChangeText("student@example.com");
  h.render();
  await h.get("login-send-otp").props.onPress();
  assert.deepEqual(h.calls[0], ["email", "student@example.com"]);
});

test("native social policy gates remain authoritative", () => {
  const h = harness({ apple: false, google: false });
  assert.equal(h.get("login-google"), undefined);
  assert.equal(h.get("login-apple"), undefined);
  const enabled = harness({ apple: true, google: true });
  assert.ok(enabled.get("login-google"));
  assert.ok(enabled.get("login-apple"));
  enabled.get("login-mode-signup").props.onPress();
  enabled.render();
  assert.equal(enabled.get("login-google"), undefined);
  assert.equal(enabled.get("login-apple"), undefined);
});
