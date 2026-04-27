import { BlurView } from "expo-blur";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Tabs, router } from "expo-router";
import React from "react";
import {
  Platform,
  StyleSheet,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  DASHBOARD_HEADER_ACTION,
  TAB_SCREENS,
} from "@/features/navigation/tabNavigation";
import { useColors } from "@/theme/useColors";

export default function TabLayout() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isIOS = Platform.OS === "ios";
  const isWeb = Platform.OS === "web";
  const isCompactPhone = width <= 375;
  const isTablet = width >= 768;
  const tabBarBottomPadding = isWeb
    ? 8
    : Math.max(insets.bottom, isCompactPhone ? 6 : 8);
  const tabBarHeight = isWeb ? 84 : (isCompactPhone ? 56 : 62) + tabBarBottomPadding;

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.mutedForeground,
        tabBarHideOnKeyboard: true,
        headerShown: true,
        headerStyle: { backgroundColor: colors.background },
        headerTitleStyle: {
          color: colors.foreground,
          fontFamily: "Inter_600SemiBold",
          fontSize: 18,
        },
        headerShadowVisible: false,
        tabBarStyle: {
          position: "absolute",
          backgroundColor: isIOS ? "transparent" : colors.background,
          borderTopWidth: 1,
          borderTopColor: colors.border,
          elevation: 0,
          height: tabBarHeight,
          paddingTop: isWeb ? 8 : isCompactPhone ? 4 : 6,
          paddingBottom: tabBarBottomPadding,
        },
        tabBarBackground: () =>
          isIOS ? (
            <BlurView
              intensity={96}
              tint={colors.isDark ? "dark" : "light"}
              style={StyleSheet.absoluteFill}
            />
          ) : isWeb ? (
            <View
              style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]}
            />
          ) : null,
        tabBarLabelStyle: {
          fontSize: isCompactPhone ? 9 : 10,
          fontFamily: "Inter_500Medium",
          marginTop: isWeb ? 0 : 1,
          ...(isWeb ? { marginBottom: 6 } : {}),
        },
        tabBarItemStyle: {
          paddingBottom: isWeb ? 4 : 0,
          paddingTop: isWeb ? 0 : isCompactPhone ? 1 : 2,
        },
      }}
    >
      {TAB_SCREENS.map((screen) => (
        <Tabs.Screen
          key={screen.name}
          name={screen.name}
          options={{
            title: screen.title,
            ...(screen.icon
              ? {
                  tabBarIcon: ({ color }) => (
                    <MaterialCommunityIcons
                      name={screen.icon}
                      size={isTablet ? 24 : isCompactPhone ? 20 : 22}
                      color={color}
                    />
                  ),
                }
              : {}),
            ...(screen.name === "browser" ? { tabBarLabel: "Browser" } : {}),
            ...(screen.hideFromTabBar ? { href: null } : {}),
            ...(screen.name === "index"
              ? {
                  headerRight: () => (
                    <TouchableOpacity
                      accessibilityLabel={DASHBOARD_HEADER_ACTION.accessibilityLabel}
                      accessibilityRole="button"
                      activeOpacity={0.75}
                      onPress={() => router.push(DASHBOARD_HEADER_ACTION.href)}
                      style={[
                        styles.headerButton,
                        {
                          backgroundColor: colors.card,
                          borderColor: colors.border,
                        },
                      ]}
                    >
                      <MaterialCommunityIcons
                        name={DASHBOARD_HEADER_ACTION.icon}
                        size={18}
                        color={colors.foreground}
                      />
                    </TouchableOpacity>
                  ),
                }
              : {}),
          }}
        />
      ))}
    </Tabs>
  );
}

const styles = StyleSheet.create({
  headerButton: {
    width: 36,
    height: 36,
    marginRight: 12,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
