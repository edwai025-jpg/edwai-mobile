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
    URL,
    URLSearchParams,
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

function harness({
  apple = false,
  google = true,
  params = {},
  sendEmailOtp,
} = {}) {
  const state = [];
  let cursor = 0;
  const calls = [];
  const jsx = (type, props) => ({ type, props });
  const { Colors } = load("../constants/colors.ts");
  class ApiError extends Error {
    constructor(message, statusCode, data, retryAfter) {
      super(message);
      this.name = "ApiError";
      this.statusCode = statusCode;
      this.data = data;
      this.retryAfter = retryAfter;
    }
  }
  const phoneSignupPolicy = load("../services/phoneSignupPolicy.ts", {
    "@/services/api": { ApiError },
  });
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
    "expo-router": {
      useLocalSearchParams: () => params,
      useRouter: () => ({
        push: value => calls.push(["push", value]),
        replace: value => calls.push(["replace", value]),
        setParams: value => calls.push(["setParams", value]),
      }),
    },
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
        sendEmailOtp: sendEmailOtp ?? (async email => { calls.push(["email", email]); return { sent: true }; }),
      } },
      ApiError,
    },
    "@/services/otpChallenge": {
      resumeChallenge: () => null,
      rememberChallenge: () => {},
      recoverPendingChallenge: () => null,
      retryDeadline: () => 0,
    },
    "@/services/phoneSignupPolicy": phoneSignupPolicy,
  };
  const Screen = load("../app/index.tsx", modules).default;
  let tree;
  function render() { cursor = 0; tree = Screen(); }
  render();
  return {
    calls, render, ApiError, phoneSignupPolicy,
    all: () => nodes(tree),
    get: id => nodes(tree).find(node => node.props?.testID === id),
    byType: type => nodes(tree).find(node => node.type === type),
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
  assert.equal(h.calls.filter(([kind]) => kind === "phone" || kind === "email").length, 0, "presentation switches must not call authentication APIs");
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
    const apiCalls = h.calls.filter(([kind]) => kind === "phone" || kind === "push");
    assert.deepEqual(apiCalls[0], ["phone", "+919876543210"]);
    assert.equal(apiCalls[1][1], "/otp", "contact must not appear in the navigation URL");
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

test("unknown email 403 phone_signup_required switches to phone signup with exact amber notice", async () => {
  let ApiErrorCtor;
  const h = harness({
    sendEmailOtp: async () => {
      throw new ApiErrorCtor("No account is linked to this email yet.", 403, {
        detail: {
          code: "phone_signup_required",
          message: "No account is linked to this email yet. Please Sign up with your phone number. You can link and use email or Google for future logins.",
        },
      });
    },
  });
  ApiErrorCtor = h.ApiError;
  h.get("login-alternate-method").props.onPress();
  h.render();
  h.get("login-email-input").props.onChangeText("newuser@example.com");
  h.render();
  await h.get("login-send-otp").props.onPress();
  h.render();

  assert.ok(h.get("login-phone-input"), "must switch to phone input");
  assert.equal(h.get("login-email-input"), undefined, "email input must be hidden on Sign up");
  assert.equal(h.get("login-google"), undefined, "Google must be hidden on Sign up");
  assert.equal(h.get("login-error"), undefined, "red error banner must stay cleared");
  const notice = h.get("login-phone-signup-notice");
  assert.ok(notice, "amber phone-signup notice must be rendered");
  const textNode = nodes(notice).find(n => n.type === "Text");
  assert.equal(
    textNode.props.children,
    "Please Sign up with your phone number. You can link and use email or Google for future logins.",
  );

  // Switching back to Login clears the notice
  h.get("login-mode-login").props.onPress();
  h.render();
  assert.equal(h.get("login-phone-signup-notice"), undefined);
});

test("Google OAuth phone_signup_required switches to phone signup with exact amber notice", async () => {
  const h = harness({ google: true });
  const webview = h.byType("GoogleAuthWebView");
  await webview.props.onResult({ type: "phone_signup_required" });
  h.render();

  assert.ok(h.get("login-phone-input"));
  assert.equal(h.get("login-google"), undefined);
  assert.equal(h.get("login-error"), undefined);
  const notice = h.get("login-phone-signup-notice");
  assert.ok(notice);
  assert.equal(
    nodes(notice).find(n => n.type === "Text").props.children,
    "Please Sign up with your phone number. You can link and use email or Google for future logins.",
  );
});

test("route params mode=signup&error=phone_signup_required initializes Sign up with amber notice", () => {
  const h = harness({ params: { mode: "signup", error: "phone_signup_required" } });
  assert.ok(h.get("login-phone-input"));
  assert.equal(h.get("login-google"), undefined);
  assert.ok(h.get("login-phone-signup-notice"));
});

test("Google redirect parser handles success, phone_signup_required, cancel, and ignores OAuth consent URLs", () => {
  const { parseGoogleAuthRedirectUrl } = harness().phoneSignupPolicy;
  const hosts = ["edwai-prod-70474.web.app", "eduwai.in"];
  const plain = value => (value ? { ...value } : value);

  assert.deepEqual(
    plain(parseGoogleAuthRedirectUrl("https://eduwai.in/login?mode=signup&error=phone_signup_required", hosts)),
    { type: "phone_signup_required" },
  );
  assert.deepEqual(
    plain(parseGoogleAuthRedirectUrl("edwai://callback?error=phone_signup_required", hosts)),
    { type: "phone_signup_required" },
  );
  assert.deepEqual(
    plain(parseGoogleAuthRedirectUrl("https://eduwai.in/student?token=jwt123", hosts)),
    { type: "success", token: "jwt123", refreshToken: undefined, profileComplete: true },
  );
  assert.deepEqual(
    plain(parseGoogleAuthRedirectUrl("edwai://callback?token=jwt123&refresh_token=ref456&profile_complete=false", hosts)),
    { type: "success", token: "jwt123", refreshToken: "ref456", profileComplete: false },
  );
  assert.deepEqual(
    plain(parseGoogleAuthRedirectUrl("https://eduwai.in/login", hosts)),
    { type: "cancel" },
  );
  assert.equal(
    parseGoogleAuthRedirectUrl("https://accounts.google.com/o/oauth2/v2/auth?redirect_uri=https://api.eduwai.in/api/auth/google/callback", hosts),
    null,
  );
});

test("email validation enforces web spec rules", () => {
  const { validateLoginEmail } = harness().phoneSignupPolicy;
  assert.equal(validateLoginEmail("student@example.com"), null);
  assert.equal(validateLoginEmail("  _user.name@school.edu.in  "), null);
  assert.notEqual(validateLoginEmail(""), null);
  assert.notEqual(validateLoginEmail("a@b.c"), null);
  assert.notEqual(validateLoginEmail("-bad@example.com"), null);
  assert.notEqual(validateLoginEmail("bad..dots@example.com"), null);
  assert.notEqual(validateLoginEmail("bad@example..com"), null);
  assert.notEqual(validateLoginEmail("bad space@example.com"), null);
  assert.notEqual(validateLoginEmail(`${"a".repeat(65)}@example.com`), null);
});
