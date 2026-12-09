const purple = "#6726A6";
const purpleDark = "#40136F";
const purpleSoft = "#F1E8FA";

export const colors = {
  bg: "#FFFFFF",
  bgSoft: "#FCFAFD",
  card: "#FFFFFF",
  ink: "#21182B",
  muted: "#77717E",
  line: "#EAE5EF",
  gold: "#D8AD48",
  saffron: "#D8AD48",
  success: "#279653",
  successSoft: "#EAF7EF",
  purple,
  purpleDark,
  purpleSoft,
  /** Brand purple alias kept for backwards compatibility across existing screens. */
  green: purple,
  greenSoft: purpleSoft,
  danger: "#C53030",
  white: "#FFFFFF",
};

/** Exact Traveller Home redesign design tokens & typography scale. */
export const homeTheme = {
  colors: {
    PRIMARY_PURPLE: "#6845B8",
    DEEP_PURPLE: "#38245F",
    ACCENT_PURPLE: "#8B5CF6",
    LIGHT_LAVENDER: "#F2EDFA",
    SOFT_BACKGROUND: "#FAF7FF",
    WHITE: "#FFFFFF",
    PRIMARY_TEXT: "#25212D",
    SECONDARY_TEXT: "#817B8B",
    BORDER: "#E9E6ED",
    SUCCESS: "#23865B",
    NOTIFICATION_DOT: "#FF6B6B",
  },
  fonts: {
    regular: "Poppins_400Regular",
    medium: "Poppins_500Medium",
    semibold: "Poppins_600SemiBold",
    bold: "Poppins_700Bold",
  },
} as const;

export const tabScreenOptions = {
  headerShown: false as const,
  tabBarActiveTintColor: colors.purple,
  tabBarInactiveTintColor: colors.muted,
  tabBarStyle: {
    backgroundColor: colors.white,
    borderTopColor: colors.line,
  },
};
