import { Redirect } from "expo-router";

/** Safely redirect unmatched deep links back into the app's session router. */
export default function NotFoundRedirect() {
  return <Redirect href="/" />;
}
