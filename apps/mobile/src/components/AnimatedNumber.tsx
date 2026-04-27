import React, { useEffect, useRef, useState } from "react";
import { Text, StyleProp, TextStyle } from "react-native";

interface AnimatedNumberProps {
  value: number;
  style?: StyleProp<TextStyle>;
  duration?: number;
}

export function AnimatedNumber({ value, style, duration = 800 }: AnimatedNumberProps) {
  const [display, setDisplay] = useState(0);
  const startRef = useRef(0);
  const startTimeRef = useRef(0);
  const rafRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    startRef.current = display;
    startTimeRef.current = Date.now();
    const diff = value - startRef.current;

    if (rafRef.current) clearInterval(rafRef.current);

    if (diff === 0) return;

    rafRef.current = setInterval(() => {
      const elapsed = Date.now() - startTimeRef.current;
      const t = Math.min(elapsed / duration, 1);
      const eased = t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
      const current = Math.round(startRef.current + diff * eased);
      setDisplay(current);
      if (t >= 1) {
        clearInterval(rafRef.current!);
        setDisplay(value);
      }
    }, 16);

    return () => { if (rafRef.current) clearInterval(rafRef.current); };
  }, [value]);

  return <Text style={style}>{display}</Text>;
}
