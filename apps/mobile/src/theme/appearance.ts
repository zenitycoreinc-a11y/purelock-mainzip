import type { ColorSchemeName } from "react-native";

import type { AppearanceMode } from "@/services/storage";

export function getResolvedAppearance(
  systemAppearance: ColorSchemeName,
  preference: AppearanceMode,
): "light" | "dark" {
  if (preference === "system") {
    return systemAppearance === "dark" ? "dark" : "light";
  }

  return preference;
}
