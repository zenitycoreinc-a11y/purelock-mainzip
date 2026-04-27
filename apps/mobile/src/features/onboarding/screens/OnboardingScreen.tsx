import React, { useState, useRef, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
  ScrollView,
  Platform,
  Animated as RNAnimated,
} from "react-native";
import { router } from "expo-router";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColors } from "@/theme/useColors";
import { setOnboardingDone } from "@/services/storage";
import { LinearGradient } from "expo-linear-gradient";
import palette from "@/theme/palette";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withSequence,
  withTiming,
  withSpring,
  Easing,
} from "react-native-reanimated";

const { width } = Dimensions.get("window");

interface Slide {
  icon: keyof typeof Feather.glyphMap;
  title: string;
  description: string;
  gradientStart: string;
  gradientEnd: string;
  accentColor: string;
  featureText: string;
}

const SLIDES: Slide[] = [
  {
    icon: "shield",
    title: "Welcome to PureLock",
    description: "Your personal guardian against explicit content. Five powerful layers of protection keep you focused and free.",
    gradientStart: palette.teal,
    gradientEnd: palette.darkBg,
    accentColor: palette.tealLight,
    featureText: "100% Offline - No Account - Always Private",
  },
  {
    icon: "globe",
    title: "DNS Website Blocking",
    description: "250+ adult domains blocked at the network level, before pages even load. Completely silent.",
    gradientStart: palette.sky,
    gradientEnd: palette.darkBg,
    accentColor: palette.skyLight,
    featureText: "250+ Domains - Real-Time - Zero Latency",
  },
  {
    icon: "search",
    title: "Keyword Filtering",
    description: "500+ explicit search terms intercepted before they reach you. Your searches stay clean and your mind stays clear.",
    gradientStart: palette.indigo,
    gradientEnd: palette.darkBg,
    accentColor: palette.indigoLight,
    featureText: "500+ Keywords - Custom Lists - Instant Block",
  },
  {
    icon: "eye-off",
    title: "Image Detection",
    description: "On-device AI classification detects and blurs inappropriate images in real time - no cloud, no data leaving your phone.",
    gradientStart: palette.purpleVivid,
    gradientEnd: palette.darkBg,
    accentColor: palette.purpleLight,
    featureText: "On-Device AI - No Cloud - Real-Time Blur",
  },
  {
    icon: "lock",
    title: "App & Browser Shield",
    description: "Block distracting apps during focus sessions and browse safely with our built-in filtered browser.",
    gradientStart: palette.tealDark,
    gradientEnd: palette.darkBg,
    accentColor: palette.tealAccent,
    featureText: "App Blocking - Safe Browser - Focus Mode",
  },
];

export default function OnboardingScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [currentIndex, setCurrentIndex] = useState(0);
  const scrollRef = useRef<ScrollView>(null);
  const textOpacity = useRef(new RNAnimated.Value(1)).current;

  const floatY = useSharedValue(0);
  const buttonScale = useSharedValue(1);

  useEffect(() => {
    floatY.value = withRepeat(
      withSequence(
        withTiming(-14, { duration: 1800, easing: Easing.inOut(Easing.quad) }),
        withTiming(0, { duration: 1800, easing: Easing.inOut(Easing.quad) })
      ),
      -1,
      false
    );
  }, []);

  const iconAnimStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: floatY.value }],
  }));

  const buttonAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: buttonScale.value }],
  }));

  const animateTextTransition = (callback: () => void) => {
    RNAnimated.timing(textOpacity, { toValue: 0, duration: 150, useNativeDriver: true }).start(() => {
      callback();
      RNAnimated.timing(textOpacity, { toValue: 1, duration: 200, useNativeDriver: true }).start();
    });
  };

  const goNext = async () => {
    buttonScale.value = withSequence(
      withTiming(0.95, { duration: 80 }),
      withSpring(1, { damping: 10, stiffness: 180 })
    );

    if (currentIndex < SLIDES.length - 1) {
      const next = currentIndex + 1;
      scrollRef.current?.scrollTo({ x: next * width, animated: true });
      animateTextTransition(() => setCurrentIndex(next));
      if (Platform.OS !== "web") {
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
    } else {
      await handleActivate();
    }
  };

  const handleActivate = async () => {
    if (Platform.OS !== "web") {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    await setOnboardingDone();
    router.replace("/(tabs)");
  };

  const isLast = currentIndex === SLIDES.length - 1;
  const slide = SLIDES[currentIndex];

  return (
    <View style={[styles.container, { backgroundColor: palette.darkBg }]}>
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        scrollEnabled={false}
        showsHorizontalScrollIndicator={false}
        style={styles.slideContainer}
      >
        {SLIDES.map((s, i) => (
          <View key={i} style={[styles.slide, { width }]}>
            <LinearGradient
              colors={[s.gradientStart, s.gradientEnd]}
              style={styles.gradient}
              start={{ x: 0.2, y: 0 }}
              end={{ x: 0.8, y: 1 }}
            >
              <Animated.View style={[styles.iconWrapper, iconAnimStyle]}>
                <View style={[styles.iconOuter, { borderColor: s.accentColor + "40" }]}>
                  <View style={[styles.iconInner]}>
                    <Feather name={s.icon} size={60} color={palette.white} />
                  </View>
                </View>
              </Animated.View>

              <View style={styles.featureRow}>
                {s.featureText.split(" - ").map((feat, fi) => (
                  <View key={fi} style={[styles.featurePill, { backgroundColor: "rgba(255,255,255,0.12)", borderColor: s.accentColor + "50" }]}>
                    <Text style={[styles.featurePillText, { color: s.accentColor }]}>{feat}</Text>
                  </View>
                ))}
              </View>
            </LinearGradient>
          </View>
        ))}
      </ScrollView>

      <View style={[styles.content, { paddingBottom: insets.bottom + 32 }]}>
        <RNAnimated.View style={{ opacity: textOpacity }}>
          <Text style={[styles.title, { color: palette.darkForeground }]}>{slide.title}</Text>
          <Text style={[styles.description, { color: palette.darkMuted }]}>
            {slide.description}
          </Text>
        </RNAnimated.View>

        <View style={styles.dots}>
          {SLIDES.map((_, i) => (
            <View
              key={i}
              style={[
                styles.dot,
                {
                  backgroundColor: i === currentIndex ? slide.gradientStart : palette.darkBorder,
                  width: i === currentIndex ? 28 : 8,
                },
              ]}
            />
          ))}
        </View>

        <Animated.View style={buttonAnimStyle}>
          <TouchableOpacity
            style={[styles.button, { backgroundColor: slide.gradientStart }]}
            onPress={goNext}
            activeOpacity={1}
          >
            <Text style={styles.buttonText}>
              {isLast ? "Activate Protection" : "Continue"}
            </Text>
            <View style={styles.buttonIcon}>
              <Feather
                name={isLast ? "shield" : "arrow-right"}
                size={18}
                color={palette.white}
              />
            </View>
          </TouchableOpacity>
        </Animated.View>

        {!isLast && (
          <TouchableOpacity onPress={handleActivate} style={styles.skip}>
            <Text style={[styles.skipText, { color: palette.darkSubtle }]}>
              Skip setup
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  slideContainer: { flex: 1 },
  slide: { flex: 1 },
  gradient: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 28,
    paddingHorizontal: 24,
    paddingBottom: 32,
  },
  iconWrapper: { alignItems: "center", justifyContent: "center" },
  iconOuter: {
    width: 168,
    height: 168,
    borderRadius: 84,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  iconInner: {
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  featureRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
  },
  featurePill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
  },
  featurePillText: { fontSize: 11, fontFamily: "Inter_600SemiBold", letterSpacing: 0.3 },
  content: {
    paddingHorizontal: 28,
    paddingTop: 28,
    gap: 20,
    backgroundColor: "transparent",
  },
  title: {
    fontSize: 26,
    fontFamily: "Inter_700Bold",
    letterSpacing: -0.5,
    textAlign: "center",
    marginBottom: 10,
  },
  description: {
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    lineHeight: 23,
    textAlign: "center",
  },
  dots: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
  },
  dot: { height: 8, borderRadius: 4 },
  button: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
    borderRadius: 16,
    gap: 10,
  },
  buttonText: {
    fontSize: 16,
    fontFamily: "Inter_700Bold",
    color: palette.white,
    letterSpacing: 0.2,
  },
  buttonIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  skip: { alignItems: "center", paddingVertical: 4 },
  skipText: { fontSize: 14, fontFamily: "Inter_500Medium" },
});
