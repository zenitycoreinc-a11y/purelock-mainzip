export type VisibleBottomTabRoute =
  | "index"
  | "statistics"
  | "browser"
  | "focus";

export type AppTabRoute =
  | VisibleBottomTabRoute
  | "settings"
  | "dashboard"
  | "accountability";

export type TabIconName =
  | "home-variant"
  | "chart-box-outline"
  | "compass-outline"
  | "timer-outline"
  | "cog-outline";

export interface TabScreenConfig {
  name: AppTabRoute;
  title: string;
  icon?: TabIconName;
  hideFromTabBar?: boolean;
}

export const TAB_SCREENS: TabScreenConfig[] = [
  {
    name: "index",
    title: "Dashboard",
    icon: "home-variant",
  },
  {
    name: "statistics",
    title: "Statistics",
    icon: "chart-box-outline",
  },
  {
    name: "browser",
    title: "Safe Browser",
    icon: "compass-outline",
  },
  {
    name: "focus",
    title: "Focus",
    icon: "timer-outline",
  },
  {
    name: "settings",
    title: "Settings",
    icon: "cog-outline",
    hideFromTabBar: true,
  },
  {
    name: "dashboard",
    title: "Dashboard",
    hideFromTabBar: true,
  },
  {
    name: "accountability",
    title: "Accountability",
    hideFromTabBar: true,
  },
];

export const DASHBOARD_HEADER_ACTION = {
  accessibilityLabel: "Open settings",
  icon: "cog-outline" as const,
  href: "/(tabs)/settings" as const,
};

export function getVisibleBottomTabRoutes(): VisibleBottomTabRoute[] {
  return TAB_SCREENS.filter(
    (screen): screen is TabScreenConfig & { name: VisibleBottomTabRoute } =>
      !screen.hideFromTabBar,
  ).map((screen) => screen.name);
}
