import React, { useEffect } from "react";
import { View, Text, StyleSheet, Pressable, Platform } from "react-native";
import { Feather } from "@expo/vector-icons";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withRepeat,
  withSequence,
  withTiming,
  interpolateColor,
  Easing,
} from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import { useColors } from "@/theme/useColors";
import { PulseRing } from "./PulseRing";

interface ShieldToggleProps {
  isActive: boolean;
  onPress: () => void;
  countdown?: string;
}

export function ShieldToggle({ isActive, onPress, countdown }: ShieldToggleProps) {
  const colors = useColors();
  const scale = useSharedValue(1);
  const breath = useSharedValue(1);
  const statusColor = isActive ? colors.success : colors.destructive;

  useEffect(() => {
    if (isActive) {
      breath.value = withRepeat(
        withSequence(
          withTiming(1.05, { duration: 1500, easing: Easing.inOut(Easing.sin) }),
          withTiming(1, { duration: 1500, easing: Easing.inOut(Easing.sin) })
        ),
        -1,
        true
      );
    } else {
      breath.value = withTiming(1);
    }
  }, [isActive]);

  const animatedStyle = useAnimatedStyle(() => {
    return {
      transform: [{ scale: scale.value * breath.value }],
      backgroundColor: withTiming(isActive ? colors.success + "15" : colors.destructive + "15"),
      borderColor: withTiming(isActive ? colors.success + "40" : colors.destructive + "40"),
    };
  });

  const handlePressIn = () => {
    scale.value = withSpring(0.92);
  };

  const handlePressOut = () => {
    scale.value = withSpring(1);
  };

  const handleToggle = () => {
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    }
    onPress();
  };

  return (
    <View style={styles.container}>
      {isActive && (
        <View style={styles.pulseContainer}>
          <PulseRing color={colors.success} size={140} delay={0} />
          <PulseRing color={colors.success} size={140} delay={1000} />
        </View>
      )}

      <Pressable
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onPress={handleToggle}
        style={styles.pressable}
      >
        <Animated.View style={[styles.shieldCircle, animatedStyle]}>
          <Feather
            name={isActive ? "shield" : "shield-off"}
            size={48}
            color={statusColor}
          />
        </Animated.View>
      </Pressable>

      <View style={styles.textContainer}>
        <Text style={[styles.statusTitle, { color: colors.foreground }]}>
          {isActive ? "Shield Active" : "Shield Paused"}
        </Text>
        <Text style={[styles.statusSub, { color: colors.mutedForeground }]}>
          {isActive ? "Your focus is being guarded" : `Resumes in ${countdown || "24h"}`}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 20,
  },
  pulseContainer: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
  },
  pressable: {
    zIndex: 10,
  },
  shieldCircle: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1,
        shadowRadius: 10,
      },
      android: {
        elevation: 4,
      },
    }),
  },
  textContainer: {
    alignItems: "center",
    marginTop: 20,
    gap: 4,
  },
  statusTitle: {
    fontSize: 22,
    fontFamily: "Inter_700Bold",
  },
  statusSub: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
  },
});
