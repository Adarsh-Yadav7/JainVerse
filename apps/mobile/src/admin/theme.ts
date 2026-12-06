import { Platform } from "react-native";

export const adminColors = {
  primary: "#6845B8",
  primaryForeground: "#FFFFFF",
  deepPurple: "#38245F",
  background: "#FFFFFF",
  foreground: "#25212D",
  secondary: "#F2EDFA",
  muted: "#F8F7F5",
  mutedForeground: "#817B8B",
  border: "#E9E6ED",
  borderStrong: "#D8D2E2",

  success: "#1D7A4B",
  successSoft: "#EDF7F1",
  successBorder: "#C5E7D4",

  warning: "#9A5B13",
  warningSoft: "#FDF5E7",
  warningBorder: "#F2DAB2",

  destructive: "#B93838",
  destructiveSoft: "#FDF1F1",
  destructiveBorder: "#F3CCCC",

  info: "#295C9E",
  infoSoft: "#EEF4FB",
  infoBorder: "#CADDF3",

  overlay: "rgba(37, 33, 45, 0.48)",
} as const;

export const adminFonts = {
  heading: Platform.select({ ios: "System", android: "sans-serif-medium", default: "System" }),
  body: Platform.select({ ios: "System", android: "sans-serif", default: "System" }),
  mono: Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" }),
} as const;

export const adminType = {
  pageTitle: {
    fontFamily: adminFonts.heading,
    fontSize: 27,
    lineHeight: 33,
    fontWeight: "700" as const,
    letterSpacing: -0.4,
    color: adminColors.foreground,
  },
  sectionHeading: {
    fontFamily: adminFonts.heading,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: "700" as const,
    letterSpacing: -0.2,
    color: adminColors.foreground,
  },
  cardHeading: {
    fontFamily: adminFonts.heading,
    fontSize: 15.5,
    lineHeight: 21,
    fontWeight: "600" as const,
    color: adminColors.foreground,
  },
  body: {
    fontFamily: adminFonts.body,
    fontSize: 14.5,
    lineHeight: 21,
    fontWeight: "400" as const,
    color: adminColors.foreground,
  },
  bodyMedium: {
    fontFamily: adminFonts.body,
    fontSize: 14.5,
    lineHeight: 20,
    fontWeight: "500" as const,
    color: adminColors.foreground,
  },
  supporting: {
    fontFamily: adminFonts.body,
    fontSize: 12.5,
    lineHeight: 17.5,
    fontWeight: "400" as const,
    color: adminColors.mutedForeground,
  },
  label: {
    fontFamily: adminFonts.body,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "600" as const,
    color: adminColors.foreground,
  },
  kicker: {
    fontFamily: adminFonts.heading,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "700" as const,
    letterSpacing: 0.9,
    textTransform: "uppercase" as const,
    color: adminColors.primary,
  },
} as const;

export const adminSpacing = {
  pageX: 20,
  pageTop: 14,
  pageBottom: 32,
  sectionGap: 20,
  cardGap: 12,
  cardPadding: 16,
  itemGap: 10,
} as const;

export const adminRadii = {
  card: 16,
  button: 12,
  input: 12,
  badge: 8,
  sheet: 22,
} as const;

export const adminShadows = {
  card: Platform.select({
    ios: {
      shadowColor: "#25212D",
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.04,
      shadowRadius: 6,
    },
    android: { elevation: 1 },
    default: {},
  }),
} as const;
