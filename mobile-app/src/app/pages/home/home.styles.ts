import { StyleSheet } from "react-native";

export const COLORS = {
    primary: "#0b806b",
    primaryLight: "#e3f2ef",
    white: "#ffffff",
    background: "#f6f8f8",
    text: "#111827",
    muted: "#6b7280",
    error: "#dc2626",
};

export const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.background,
    },
    center: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: COLORS.background,
    },
    content: {
        padding: 16,
        paddingBottom: 100,
    },
    header: {
        backgroundColor: COLORS.primary,
        borderRadius: 16,
        padding: 20,
        marginBottom: 16,
    },
    greeting: {
        fontSize: 24,
        fontWeight: "700",
        color: COLORS.white,
    },
    headerSubtitle: {
        marginTop: 4,
        fontSize: 14,
        color: COLORS.primaryLight,
    },
    grid: {
        flexDirection: "row",
        flexWrap: "wrap",
        justifyContent: "space-between",
        rowGap: 12,
    },
    card: {
        width: "48%",
        backgroundColor: COLORS.white,
        borderRadius: 16,
        padding: 16,
        elevation: 2,
        shadowColor: "#000000",
        shadowOpacity: 0.06,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 2 },
    },
    iconBox: {
        width: 40,
        height: 40,
        borderRadius: 12,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: COLORS.primaryLight,
    },
    count: {
        marginTop: 12,
        fontSize: 28,
        fontWeight: "700",
        color: COLORS.text,
    },
    cardLabel: {
        marginTop: 2,
        fontSize: 13,
        color: COLORS.muted,
    },
    errorBox: {
        alignItems: "center",
        marginBottom: 16,
    },
    errorText: {
        color: COLORS.error,
        marginBottom: 10,
    },
    retryButton: {
        backgroundColor: COLORS.primary,
        borderRadius: 10,
        paddingHorizontal: 20,
        paddingVertical: 10,
    },
    retryText: {
        color: COLORS.white,
        fontWeight: "600",
    },
});