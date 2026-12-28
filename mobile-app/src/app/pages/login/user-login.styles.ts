import { StyleSheet } from "react-native";

export const COLORS = {
    primary: "#0b806b",
    white: "#ffffff",
    text: "#111827",
    muted: "#6b7280",
    border: "#d1d5db",
    error: "#dc2626",
};

export const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.white,
    },
    flex: {
        flex: 1,
    },
    content: {
        flexGrow: 1,
        justifyContent: "center",
        padding: 24,
    },
    title: {
        fontSize: 28,
        fontWeight: "700",
        color: COLORS.primary,
    },
    subtitle: {
        marginTop: 6,
        marginBottom: 32,
        fontSize: 15,
        color: COLORS.muted,
    },
    label: {
        marginBottom: 6,
        fontSize: 14,
        fontWeight: "600",
        color: COLORS.text,
    },
    inputBox: {
        flexDirection: "row",
        alignItems: "center",
        borderWidth: 1,
        borderColor: COLORS.border,
        borderRadius: 12,
        paddingHorizontal: 14,
        marginBottom: 16,
    },
    input: {
        flex: 1,
        paddingVertical: 14,
        paddingHorizontal: 10,
        fontSize: 16,
        color: COLORS.text,
    },
    error: {
        marginBottom: 12,
        color: COLORS.error,
    },
    button: {
        marginTop: 8,
        alignItems: "center",
        backgroundColor: COLORS.primary,
        borderRadius: 12,
        paddingVertical: 15,
    },
    buttonDisabled: {
        opacity: 0.7,
    },
    buttonText: {
        color: COLORS.white,
        fontSize: 16,
        fontWeight: "600",
    },
});