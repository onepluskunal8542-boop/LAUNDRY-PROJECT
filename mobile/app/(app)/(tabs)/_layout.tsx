import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Tabs } from 'expo-router';
import { colors, fonts, spacing } from '@/constants/theme';

function TabIcon({ glyph, focused }: { glyph: string; focused: boolean }) {
  return (
    <View style={styles.iconWrap}>
      <Text style={[styles.glyph, { color: focused ? colors.primary : colors.textMuted }]}>{glyph}</Text>
      {focused ? <View style={styles.indicator} /> : null}
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: styles.bar,
        tabBarLabelStyle: styles.label,
        tabBarIconStyle: { marginBottom: -2 },
        tabBarItemStyle: styles.item,
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: 'Home',
          tabBarIcon: ({ focused }) => <TabIcon glyph="⌂" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="orders"
        options={{
          title: 'Orders',
          tabBarIcon: ({ focused }) => <TabIcon glyph="▤" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarIcon: ({ focused }) => <TabIcon glyph="⚙" focused={focused} />,
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: colors.surface,
    borderTopColor: colors.border,
    borderTopWidth: 1,
    height: 78,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
  },
  item: { paddingVertical: 0 },
  label: { fontFamily: fonts.medium, fontSize: 11.5, marginTop: 0 },
  iconWrap: { alignItems: 'center', justifyContent: 'center', gap: 1 },
  glyph: { fontSize: 20, lineHeight: 24 },
  indicator: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.gold },
});
