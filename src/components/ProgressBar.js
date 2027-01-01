import React, { useEffect, useRef } from 'react';
import { View, Animated, StyleSheet } from 'react-native';
import { COLORS } from '../theme';

export default function ProgressBar({
  progress = 0,
  height = 8,
  color = COLORS.primary,
  trackColor = COLORS.surfaceElevated,
  borderRadius = 999,
  style,
}) {
  const clamped = Math.max(0, Math.min(100, Number(progress) || 0));
  const anim = useRef(new Animated.Value(clamped)).current;

  useEffect(() => {
    Animated.timing(anim, {
      toValue: clamped,
      duration: 420,
      useNativeDriver: false,
    }).start();
  }, [clamped, anim]);

  const widthInterpolated = anim.interpolate({
    inputRange: [0, 100],
    outputRange: ['0%', '100%'],
  });

  return (
    <View style={[styles.track, { height, backgroundColor: trackColor, borderRadius }, style]}>
      <Animated.View
        style={[
          styles.fill,
          { width: widthInterpolated, backgroundColor: color, borderRadius },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    width: '100%',
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
  },
});