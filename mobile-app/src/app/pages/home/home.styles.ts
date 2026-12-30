import { StyleSheet } from "react-native";

export const COLORS = {
    primary: "#064e45",
    primaryDark: "#e7f3ed",
    primaryLight: "#e3f2ef",
    white: "#ffffff",
    background: "#f4f7f6",
    text: "#111827",
    muted: "#6b7280",
    error: "#dc2626",
};

const card = {
    backgroundColor: COLORS.white,
    borderRadius: 18,
    padding: 16,
    elevation: 2,
    shadowColor: "#000000",
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
};

export const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.background },
    center: { flex: 1, alignItems: "center", justifyContent: "center" },
    content: { padding: 16, paddingBottom: 32 },

    header: { backgroundColor: COLORS.primary, borderRadius: 24, padding: 20, marginBottom: 16 },
    greeting: { fontSize: 24, fontWeight: "700", color: COLORS.white },
    headerSubtitle: { fontSize: 10, color: COLORS.primaryLight },
    hero: { marginTop: 16, padding: 16, borderRadius: 16, backgroundColor: COLORS.primaryDark },
    heroCount: { fontSize: 20, fontWeight: "800", color: COLORS.white },

    grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 12 },
    card: { ...card, width: "48%" },
    iconBox: {
        width: 38,
        height: 38,
        borderRadius: 19,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: COLORS.primaryLight,
    },
    count: { marginTop: 10, fontSize: 26, fontWeight: "700", color: COLORS.text },
    cardLabel: { marginTop: 2, fontSize: 13, color: COLORS.muted },

    sectionTitle: { marginTop: 24, marginBottom: 12, fontSize: 18, fontWeight: "700", color: COLORS.text },
    panel: { ...card, gap: 14 },
    line: { flexDirection: "row", alignItems: "center", gap: 10 },
    lineLabel: { flex: 1, fontSize: 15, color: COLORS.text },
    lineValue: { fontSize: 16, fontWeight: "700", color: COLORS.text },

    category: { gap: 8 },
    track: { height: 8, borderRadius: 4, overflow: "hidden", backgroundColor: COLORS.primaryLight },
    fill: { height: 8, borderRadius: 4, backgroundColor: COLORS.primary },

    row: { ...card, flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 10 },
    rowBody: { flex: 1 },
    rowTitle: { fontSize: 15, fontWeight: "600", color: COLORS.text },
    rowSide: { alignItems: "flex-end", gap: 4 },
    avatar: {
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: COLORS.primaryLight,
    },
    avatarText: { fontSize: 18, fontWeight: "700", color: COLORS.primary },
    badge: {
        minWidth: 22,
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 11,
        overflow: "hidden",
        textAlign: "center",
        fontSize: 12,
        fontWeight: "700",
        color: COLORS.white,
        backgroundColor: COLORS.primary,
    },

    errorBox: { alignItems: "center", marginBottom: 16 },
    errorText: { color: COLORS.error, marginBottom: 10 },
    retryButton: { backgroundColor: COLORS.primary, borderRadius: 10, paddingHorizontal: 20, paddingVertical: 10 },
    retryText: { color: COLORS.white, fontWeight: "600" },
});