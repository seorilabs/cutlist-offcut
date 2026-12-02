import { createContext, useContext, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, TextInput, View, useColorScheme, type KeyboardTypeOptions } from "react-native";

const light = {
  bg: "#F3F5F4", paper: "#FFFFFF", ink: "#1F2A29", muted: "#516160", line: "#CDD8D5",
  accent: "#216A75", soft: "#E0EEEF", onAccent: "#FFFFFF", danger: "#A33A32",
};
const dark = {
  bg: "#131A1A", paper: "#1C2525", ink: "#E2EAE8", muted: "#A4B5B3", line: "#3C5150",
  accent: "#94D5DB", soft: "#263E41", onAccent: "#10282A", danger: "#F08A80",
};
const Colors = createContext(light);
export const useColors = () => useContext(Colors);

export function ColorProvider({ children }: { children: ReactNode }) {
  const theme = useColorScheme();
  return <Colors.Provider value={theme === "dark" ? dark : light}>{children}</Colors.Provider>;
}

export const ui = StyleSheet.create({
  screen: { width: "100%", maxWidth: 750, alignSelf: "center", padding: 20, paddingBottom: 28, gap: 16 },
  row: { flexDirection: "row", gap: 10, flexWrap: "wrap" },
  stack: { gap: 10 },
  grow: { flex: 1, minWidth: 100 },
  card: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 10 },
  action: { minHeight: 48, paddingVertical: 10, paddingHorizontal: 13, borderRadius: 11, borderWidth: 1, justifyContent: "center" },
  actionLabel: { textAlign: "center", fontWeight: "700", fontSize: 15 },
  field: { minHeight: 48, borderRadius: 9, borderWidth: 1, paddingHorizontal: 11, paddingVertical: 9, fontSize: 16 },
  fieldTitle: { fontWeight: "600", fontSize: 14 },
  subtitle: { fontSize: 14, lineHeight: 20 },
  section: { fontSize: 18, fontWeight: "700" },
  heading: { fontSize: 29, fontWeight: "800", lineHeight: 35 },
  label: { fontSize: 14, fontWeight: "600" },
  metric: { fontSize: 32, fontWeight: "800", fontVariant: ["tabular-nums"] },
});

export function Copy({ children, tone = "body" }: {
  children: ReactNode; tone?: "body" | "muted" | "section" | "heading" | "metric" | "label" | "error";
}) {
  const colors = useColors();
  const mapped = tone === "body" || tone === "muted" || tone === "error" ? ui.subtitle : ui[tone];
  return <Text
    accessibilityRole={tone === "heading" || tone === "section" ? "header" : undefined}
    accessibilityLiveRegion={tone === "error" ? "polite" : undefined}
    style={[mapped, { color: tone === "muted" ? colors.muted : tone === "error" ? colors.danger : colors.ink }]}
  >{children}</Text>;
}

export function Card({ children, selected }: { children: ReactNode; selected?: boolean }) {
  const c = useColors();
  return <View style={[ui.card, { backgroundColor: selected ? c.soft : c.paper, borderColor: selected ? c.accent : c.line }]}>{children}</View>;
}

export function Action({ label, onPress, variant = "secondary", selected, disabled, testID }: {
  label: string; onPress: () => void; variant?: "primary" | "secondary" | "danger"; selected?: boolean; disabled?: boolean; testID?: string;
}) {
  const c = useColors();
  const primary = variant === "primary";
  const ink = primary ? c.onAccent : variant === "danger" ? c.danger : c.ink;
  return <Pressable
    accessibilityRole="button"
    accessibilityState={{ selected, disabled }}
    testID={testID}
    disabled={disabled}
    onPress={onPress}
    style={({ pressed }) => [ui.action, {
      borderColor: primary || selected ? c.accent : c.line,
      backgroundColor: primary ? c.accent : selected ? c.soft : c.paper,
      opacity: disabled ? 0.45 : pressed ? 0.76 : 1,
    }]}
  ><Text style={[ui.actionLabel, { color: ink }]}>{label}</Text></Pressable>;
}

export function Field({ label, value, change, keyboard, issue, testID }: {
  label: string; value: string; change: (text: string) => void; keyboard?: KeyboardTypeOptions; issue?: boolean; testID?: string;
}) {
  const c = useColors();
  return <View style={{ gap: 4, flex: 1, minWidth: 92 }}>
    <Text style={[ui.fieldTitle, { color: issue ? c.danger : c.muted }]}>{label}</Text>
    <TextInput
      accessibilityLabel={label}
      testID={testID}
      value={value}
      onChangeText={change}
      keyboardType={keyboard}
      autoCorrect={false}
      style={[ui.field, { color: c.ink, borderColor: issue ? c.danger : c.line, backgroundColor: c.paper }]}
    />
  </View>;
}

export type Translate = (key: string, values?: Record<string, number | string>) => string;

export function Choice<T extends string>({ items, value, choose, t }: {
  items: readonly T[]; value: T; choose: (value: T) => void; t: Translate;
}) {
  return <View style={ui.row}>{items.map(item => <Action key={item} label={t(item)} selected={item === value} onPress={() => choose(item)} />)}</View>;
}
