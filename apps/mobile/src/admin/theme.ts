import { Platform } from "react-native";
import { homeTheme } from "@/src/theme";

export const adminColors = {
  primary: homeTheme.colors.PRIMARY_PURPLE,
  primaryForeground: homeTheme.colors.WHITE,
  deepPurple: homeTheme.colors.DEEP_PURPLE,
  accentPurple: homeTheme.colors.ACCENT_PURPLE,
  background: homeTheme.colors.SOFT_BACKGROUND,
  surface: homeTheme.colors.WHITE,
  foreground: homeTheme.colors.PRIMARY_TEXT,
  secondary: homeTheme.colors.LIGHT_LAVENDER,
  muted: homeTheme.colors.SOFT_BACKGROUND,
  mutedForeground: homeTheme.colors.SECONDARY_TEXT,
  border: homeTheme.colors.BORDER,
  borderStrong: "#D8CCF0",
  notificationDot: homeTheme.colors.NOTIFICATION_DOT,

  success: homeTheme.colors.SUCCESS,
  successSoft: "#ECFDF3",
  successBorder: "#BDECD1",

  warning: "#B45309",
  warningSoft: "#FEF7E6",
  warningBorder: "#F9E2AE",

  destructive: "#B42318",
  destructiveSoft: "#FFF1F3",
  destructiveBorder: "#F9CCD6",

  info: "#295C9E",
  infoSoft: "#EEF4FB",
  infoBorder: "#CADDF3",

  overlay: "rgba(37, 33, 45, 0.48)",
} as const;

export const adminFonts = {
  heading: homeTheme.fonts.bold,
  semibold: homeTheme.fonts.semibold,
  medium: homeTheme.fonts.medium,
  body: homeTheme.fonts.regular,
  mono: Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" }),
} as const;

export const adminType = {
  pageTitle: {
    fontFamily: adminFonts.heading,
    fontSize: 20,
    lineHeight: 25,
    fontWeight: "700" as const,
    letterSpacing: -0.3,
    color: adminColors.deepPurple,
  },
  sectionHeading: {
    fontFamily: adminFonts.semibold,
    fontSize: 14,
    lineHeight: 19,
    fontWeight: "600" as const,
    letterSpacing: -0.2,
    color: adminColors.deepPurple,
  },
  cardHeading: {
    fontFamily: adminFonts.semibold,
    fontSize: 13.5,
    lineHeight: 18,
    fontWeight: "600" as const,
    color: adminColors.foreground,
  },
  body: {
    fontFamily: adminFonts.body,
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: "400" as const,
    color: adminColors.foreground,
  },
  bodyMedium: {
    fontFamily: adminFonts.medium,
    fontSize: 12.5,
    lineHeight: 17.5,
    fontWeight: "500" as const,
    color: adminColors.foreground,
  },
  supporting: {
    fontFamily: adminFonts.body,
    fontSize: 12,
    lineHeight: 16.5,
    fontWeight: "400" as const,
    color: adminColors.mutedForeground,
  },
  label: {
    fontFamily: adminFonts.semibold,
    fontSize: 11.5,
    lineHeight: 15,
    fontWeight: "600" as const,
    color: adminColors.foreground,
  },
} as const;

export const adminSpacing = {
  pageX: 18,
  pageTop: 8,
  pageBottom: 28,
  sectionGap: 14,
  cardGap: 10,
  cardPadding: 14,
  itemGap: 9,
} as const;

export const adminRadii = {
  card: 16,
  button: 12,
  input: 12,
  badge: 999,
  sheet: 22,
} as const;

export const adminShadows = {
  card: Platform.select({
    ios: {
      shadowColor: adminColors.deepPurple,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.04,
      shadowRadius: 8,
    },
    android: { elevation: 1 },
    default: {},
  }),
} as const;
