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

export const tabScreenOptions = {
  headerShown: false as const,
  tabBarActiveTintColor: colors.purple,
  tabBarInactiveTintColor: colors.muted,
  tabBarStyle: {
    backgroundColor: colors.white,
    borderTopColor: colors.line,
  },
};
