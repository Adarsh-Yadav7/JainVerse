const purple = "#4E15A0";
const purpleSoft = "#F4EEFB";

export const colors = {
  bg: "#FFFFFF",
  card: "#FFFFFF",
  ink: "#1A1028",
  muted: "#6B6280",
  line: "#E7E1F2",
  saffron: "#C9922A",
  purple,
  purpleSoft,
  /** Brand purple. Kept so existing screens pick up the new theme. */
  green: purple,
  greenSoft: purpleSoft,
  danger: "#9B2C2C",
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
