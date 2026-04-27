import { useColorScheme } from "react-native";

import { useApp } from "@/state/AppContext";
import { getResolvedAppearance } from "@/theme/appearance";
import colors from "@/theme/colors";

/**
 * Returns the design tokens for the current color scheme.
 *
 * The returned object contains all color tokens for the active palette
 * plus scheme-independent values like `radius`.
 *
 * Falls back to the light palette when no dark key is defined in
 * theme/colors.ts (the scaffold ships light-only by default).
 * When a sibling web artifact's dark tokens are synced into a `dark`
 * key, this hook will automatically switch palettes based on the
 * device's appearance setting.
 */
export function useColors() {
  const systemScheme = useColorScheme();
  const { settings } = useApp();
  const resolvedAppearance = getResolvedAppearance(
    systemScheme,
    settings.appearanceMode,
  );
  const palette = colors[resolvedAppearance];

  return {
    ...palette,
    radius: colors.radius,
    appearanceMode: settings.appearanceMode,
    resolvedAppearance,
    isDark: resolvedAppearance === "dark",
  };
}
