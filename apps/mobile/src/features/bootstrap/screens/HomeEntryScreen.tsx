import React, { useEffect, useState } from "react";
import { View, ActivityIndicator, StyleSheet } from "react-native";
import { router } from "expo-router";
import { useColors } from "@/theme/useColors";
import DashboardScreen from "@/features/dashboard";
import { isOnboardingDone } from "@/services/storage";

export default function IndexScreen() {
  const colors = useColors();
  const [checking, setChecking] = useState(true);
  const [showDashboard, setShowDashboard] = useState(false);

  useEffect(() => {
    isOnboardingDone().then(done => {
      if (!done) {
        router.replace("/onboarding");
      } else {
        setShowDashboard(true);
      }
      setChecking(false);
    });
  }, []);

  if (checking) {
    return (
      <View style={[styles.loader, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (showDashboard) {
    return <DashboardScreen />;
  }

  return (
    <View style={[styles.loader, { backgroundColor: colors.background }]} />
  );
}

const styles = StyleSheet.create({
  loader: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
