import { useEffect, useRef, type ReactNode } from "react";
import {
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type PressableProps,
} from "react-native";
import { colors } from "../theme";

/** A Pressable that visibly answers every press. */
export function Tap({ style, ...props }: PressableProps) {
  return (
    <Pressable
      {...props}
      style={(state) => [
        typeof style === "function" ? style(state) : style,
        state.pressed && styles.pressed,
      ]}
    />
  );
}

/** Pulsing placeholder rows shown while a list loads. */
export function SkeletonList({ rows = 5 }: { rows?: number }) {
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.4, duration: 600, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: 600, useNativeDriver: true }),
      ])
    );
    pulse.start();
    return () => pulse.stop();
  }, [opacity]);

  return (
    <Animated.View style={[styles.skeletons, { opacity }]}>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={styles.skeleton} />
      ))}
    </Animated.View>
  );
}

/** A list that scrolls in its own box and asks for more near its end. */
export function ScrollList({
  children,
  hasMore,
  loadingMore,
  onEndReached,
}: {
  children: ReactNode;
  hasMore: boolean;
  loadingMore: boolean;
  onEndReached: () => void;
}) {
  return (
    <ScrollView
      style={styles.box}
      contentContainerStyle={styles.content}
      nestedScrollEnabled
      scrollEventThrottle={100}
      onScroll={({ nativeEvent: e }) => {
        const left = e.contentSize.height - e.contentOffset.y - e.layoutMeasurement.height;
        if (left < 120 && hasMore && !loadingMore) onEndReached();
      }}
    >
      {children}
      {loadingMore ? <SkeletonList rows={2} /> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.7, transform: [{ scale: 0.97 }] },
  skeletons: { gap: 8 },
  skeleton: { height: 64, borderRadius: 16, backgroundColor: colors.line },
  box: { maxHeight: 640 },
  content: { gap: 8 },
});
