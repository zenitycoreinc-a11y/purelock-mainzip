import React, { useEffect } from "react";
import { View, Text, StyleSheet, Modal, Platform } from "react-native";
import { Feather } from "@expo/vector-icons";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import { useColors } from "@/theme/useColors";
import palette from "@/theme/palette";

interface ShieldInterventionProps {
  visible: boolean;
  keyword: string;
  onDismiss: () => void;
}

export function ShieldIntervention({ visible, keyword, onDismiss }: ShieldInterventionProps) {
  const colors = useColors();
  const scale = useSharedValue(0.9);
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      if (Platform.OS !== "web") {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      }
      scale.value = withSpring(1);
      opacity.value = withTiming(1, { duration: 200 });

      const timer = setTimeout(onDismiss, 3000);
      return () => clearTimeout(timer);
    } else {
      scale.value = withTiming(0.9);
      opacity.value = withTiming(0);
    }
  }, [visible]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: opacity.value,
  }));

  return (
    <Modal visible={visible} transparent animationType="none">
      <View style={styles.overlay}>
        <Animated.View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.destructive }, animatedStyle]}>
          <View style={[styles.iconWrap, { backgroundColor: colors.destructive + "15" }]}>
            <Feather name="shield" size={48} color={colors.destructive} />
          </View>
          <Text style={[styles.title, { color: colors.foreground }]}>Intent Blocked</Text>
          <Text style={[styles.desc, { color: colors.mutedForeground }]}>
            The phrase you were typing contains restricted keywords.
          </Text>
          <View style={[styles.keywordPill, { backgroundColor: colors.destructive + "10" }]}>
            <Text style={[styles.keywordText, { color: colors.destructive }]}>{keyword}</Text>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.85)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  card: {
    width: "100%",
    padding: 32,
    borderRadius: 24,
    borderWidth: 2,
    alignItems: "center",
    gap: 16,
  },
  iconWrap: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 24,
    fontFamily: "Inter_700Bold",
  },
  desc: {
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    lineHeight: 22,
  },
  keywordPill: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 12,
  },
  keywordText: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
});
