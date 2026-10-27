import React from 'react';
import { StyleSheet, View } from 'react-native';

/**
 * Tek veya iki renkli kıyafet noktası.
 * İkincil renk varsa yarısı ana renk, yarısı ikincil renk olan daire çizer.
 */
export default function ColorDot({
  primaryHex = '#94A3B8',
  secondaryHex = null,
  size = 10,
  style,
}) {
  const pColor = primaryHex || '#94A3B8';
  const sColor = secondaryHex && typeof secondaryHex === 'string' && secondaryHex.trim()
    ? secondaryHex.trim()
    : null;

  if (sColor) {
    return (
      <View
        style={[
          styles.container,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
          },
          style,
        ]}
      >
        <View style={{ flex: 1, height: '100%', backgroundColor: pColor }} />
        <View style={{ flex: 1, height: '100%', backgroundColor: sColor }} />
      </View>
    );
  }

  return (
    <View
      style={[
        styles.single,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: pColor,
        },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    overflow: 'hidden',
    borderWidth: 0.5,
    borderColor: 'rgba(0, 0, 0, 0.15)',
  },
  single: {
    borderWidth: 0.5,
    borderColor: 'rgba(0, 0, 0, 0.15)',
  },
});
