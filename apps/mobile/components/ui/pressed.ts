import { StyleSheet } from "react-native";

/** Shared pressed-state feedback for kit Pressables: `style={({ pressed }) => [base, pressed && pressedStyle.pressed]}`. */
export const pressedStyle = StyleSheet.create({ pressed: { opacity: 0.7 } });
