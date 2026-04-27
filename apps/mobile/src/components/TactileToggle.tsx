import React from "react";
import { Pressable, StyleSheet, Platform } from "react-native";
import Animated, {
  useAnimatedStyle,
  withSpring,
  interpolateColor,
  useSharedValue,
} from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import { useColors } from "@/theme/useColors";

interface TactileToggleProps {
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
}

export function TactileToggle({ value, onValueChange, disabled }: TactileToggleProps) {
  const colors = useColors();
  const transition = useSharedValue(value ? 1 : 0);

  React.useEffect(() => {
    transition.value = withSpring(value ? 1 : 0, {
      mass: 0.8,
      stiffness: 150,
      damping: 15,
    });
  }, [value]);

  const trackStyle = useAnimatedStyle(() => {
    const backgroundColor = interpolateColor(
      transition.value,
      [0, 1],
      [colors.secondary, colors.primary]
    );

    return {
      backgroundColor,
    };
  });

  const thumbStyle = useAnimatedStyle(() => {
    return {
      transform: [
        {
          translateX: interpolateColor(
            transition.value,
            [0, 1],
            [2, 22] // Adjust based on track width
          ) as unknown as number, // Hack for interpolateColor return type
        },
      ],
      backgroundColor: colors.primaryForeground,
    };
  });

  // Custom interpolate for translateX since interpolateColor was a mistake in my thought above
  const thumbTranslateStyle = useAnimatedStyle(() => {
    return {
      transform: [
        {
          translateX: transition.value * 20, // 44 track - 20 thumb - 4 padding
        },
      ],
      backgroundColor: value ? colors.primaryForeground : (colors.isDark ? "#ccc" : "#fff"),
    };
  });

  const handlePress = () => {
    if (disabled) return;
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    onValueChange(!value);
  };

  return (
    <Pressable
      onPress={handlePress}
      style={[styles.track, { backgroundColor: colors.secondary }]}
      disabled={disabled}
    >
      <Animated.View style={[styles.trackInner, trackStyle]} />
      <Animated.View style={[styles.thumb, thumbTranslateStyle]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: {
    width: 48,
    height: 28,
    borderRadius: 14,
    padding: 4,
    justifyContent: "center",
    overflow: "hidden",
  },
  trackInner: {
    ...StyleSheet.absoluteFillObject,
  },
  thumb: {
    width: 20,
    height: 20,
    borderRadius: 10,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
  },
});
