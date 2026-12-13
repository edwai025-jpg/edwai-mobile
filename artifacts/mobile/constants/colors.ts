export const Colors = {


  primary: "#667eea",
  primaryDark: "#5568d3",
  primaryLight: "#8fa4f3",
  primaryUltraLight: "#eef1fd",

  secondary: "#764ba2",

  navy: "#272b3f",
  navyLight: "#3a3f57",

  success: "#16a34a",
  successLight: "#dcfce7",

  danger: "#dc2626",
  dangerLight: "#fee2e2",

  warning: "#d97706",
  warningLight: "#fef3c7",

  white: "#ffffff",
  black: "#111827",

  gray900: "#111827",
  gray800: "#1f2937",
  gray700: "#374151",
  gray600: "#4b5563",
  gray500: "#6b7280",
  gray400: "#9ca3af",
  gray300: "#d1d5db",
  gray200: "#e5e7eb",
  gray100: "#f3f4f6",
  gray50: "#f9fafb",

  indigoBg: "#eef2ff",
  indigoBorder: "#c7d2fe",
  indigoLight: "#e0e7ff",

  gradientStart: "#667eea",
  gradientEnd: "#764ba2",

  backgroundGradientStart: "#eff6ff",
  backgroundGradientMid: "#ffffff",
  backgroundGradientEnd: "#faf5ff",

  tabBar: "#ffffff",
  tabBarBorder: "#e5e7eb",
  tabActive: "#667eea",
  tabInactive: "#9ca3af",

  card: "#ffffff",
  cardBorder: "#e5e7eb",

  inputBg: "#f9fafb",
  inputBorder: "#d1d5db",
  inputFocus: "#667eea",

  placeholder: "#9ca3af",
  muted: "#6b7280",
  body: "#4b5563",
  heading: "#111827",

  darkBg1: "#1a1a2e",
  darkBg2: "#16213e",
  darkCard: "#1e1e2e",
  darkCardBorder: "rgba(102,126,234,0.3)",
  darkCardBg: "rgba(30,30,46,0.92)",

  darkText: "#ffffff",
  darkTextSub: "rgba(255,255,255,0.70)",
  darkTextMuted: "rgba(255,255,255,0.45)",
  darkTextDim: "rgba(255,255,255,0.28)",

  darkInputBg: "#2a2a3e",
  darkInputBorder: "rgba(102,126,234,0.35)",

  darkDivider: "rgba(255,255,255,0.08)",
  darkSurface: "rgba(255,255,255,0.06)",

  navHeader1: "#1a1040",
  navHeader2: "#251662",
  navHeader3: "#2e1875",
  navHeader4: "#1d0e5c",
  navLogoEdw: "#a78bfa",
  bannerGradient: ["#24104f", "#1d0c42", "#160832"] as const,
  bannerGradientLocations: [0, 0.55, 1] as const,
  bannerShadow: "rgba(36,16,79,0.32)",
  bannerDot: "rgba(255,255,255,0.07)",
  bannerGlowViolet: "rgba(139,92,246,0.40)",
  bannerGlowIndigo: "rgba(99,102,241,0.30)",
  bannerOutline: "rgba(255,255,255,0.04)",
  bannerStar: "rgba(255,255,255,0.25)",
  bannerAvatarBorder: "rgba(255,255,255,0.30)",
  bannerAvatarHalo: "rgba(167,139,250,0.35)",
  bannerAvatarHaloGradient: ["#a78bfa", "#818cf8"] as const,
  bannerAvatarFrom: "#7c3aed",
  bannerAvatarTo: "#4f46e5",
  bannerBarLow: ["#818cf8", "#a78bfa"] as const,
  bannerBarMid: ["#f59e0b", "#fbbf24"] as const,
  bannerBarHigh: ["#ef4444", "#f87171"] as const,
  bannerSurface: "rgba(10,6,40,0.55)",
  bannerSurfaceBorder: "rgba(255,255,255,0.22)",
  navChipBg: "rgba(255,255,255,0.12)",
  navChipBorder: "rgba(255,255,255,0.18)",

  answerBg: "rgba(102,126,234,0.18)",
  answerBorder: "rgba(102,126,234,0.35)",

  indigo: "#4F46E5",
  indigoDot: "#4F46E5",

  greenSuccess: "#10B981",
  greenSuccessLight: "#F0FDF4",
  greenSuccessBorder: "#BBF7D0",
  greenSuccessDisabled: "#A7F3D0",

  authBg: "#ffffff",
  authInk: "#2a1a5e",
  authAccent: "#7c3aed",
  authDisabled: "#b3bff5",
  authErrorBg: "#FEF2F2",
  authErrorBorder: "#FECACA",
  authErrorText: "#B91C1C",
  authNoticeBg: "#FFFBEB",
  authNoticeBorder: "#FDE68A",
  authNoticeText: "#78350F",
  authGoogleRed: "#EA4335",
  authFlagSaffron: "#FF9933",
  authFlagGreen: "#138808",
  authFlagChakra: "#000080",

  blueTint: "#EFF6FF",
  blueTintBorder: "#BFDBFE",
};

export default Colors;

/** Dashboard learning-setup tokens (handoff section 4/5). */
export const SetupColors = {
  light: {
    bg: "#f5f7ff", panel: "#ffffff", panelBorder: "#dbe4ff", accent: "#667eea", accentHover: "#5369d4",
    heading: "#1e1b4b", text: "#374151", muted: "#6b7280", label: "#4f5bd5",
    inputBg: "#ffffff", inputBorder: "#c7d2fe", inputFocus: "#667eea", placeholder: "#9ca3af",
    curatedBg: "#f1f6ff", curatedBorder: "#bfd3fb", curatedIcon: "#355fc2", curatedIconBg: "#dfe9ff",
    ownBg: "#f0f8f2", ownBorder: "#a7e3bf", ownIcon: "#059669", ownIconBg: "#d5f0de",
    errBg: "#fff1f2", errBorder: "#fecdd3", errText: "#be123c",
    okBg: "#ecfdf5", okBorder: "#a7f3d0", okText: "#047857",
    chipBg: "#eef2ff", chipText: "#3730a3", shape: "rgba(102,126,234,0.10)", onAccent: "#ffffff",
  },
  dark: {
    bg: "#171726", panel: "#202033", panelBorder: "rgba(129,140,248,0.28)", accent: "#7c8ff0", accentHover: "#667eea",
    heading: "#ffffff", text: "#e2e8f0", muted: "#94a3b8", label: "#a5b4fc",
    inputBg: "#1a1a2b", inputBorder: "rgba(129,140,248,0.45)", inputFocus: "#a5b4fc", placeholder: "#64748b",
    curatedBg: "rgba(59,130,246,0.12)", curatedBorder: "rgba(96,165,250,0.35)", curatedIcon: "#93c5fd", curatedIconBg: "rgba(59,130,246,0.22)",
    ownBg: "rgba(16,185,129,0.10)", ownBorder: "rgba(52,211,153,0.35)", ownIcon: "#6ee7b7", ownIconBg: "rgba(16,185,129,0.22)",
    errBg: "rgba(244,63,94,0.12)", errBorder: "rgba(251,113,133,0.4)", errText: "#fda4af",
    okBg: "rgba(16,185,129,0.12)", okBorder: "rgba(52,211,153,0.4)", okText: "#6ee7b7",
    chipBg: "rgba(129,140,248,0.16)", chipText: "#c7d2fe", shape: "rgba(129,140,248,0.08)", onAccent: "#ffffff",
  },
};
export type SetupPalette = typeof SetupColors.light;
