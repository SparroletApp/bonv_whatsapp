import { StyleSheet } from "react-native";

export const GREEN = "#064e45";
export const RED = "#EA3B4A";

export const styles = StyleSheet.create({
    flex: { flex: 1 },
    container: { flex: 1, backgroundColor: "#FFFFFF" },
    header: { backgroundColor: "#064e45", padding: 16 },
    headerTitle: { fontSize: 20, fontWeight: "700", color: "#FFFFFF" },
    screen: { flex: 1, backgroundColor: "#0B2B26", justifyContent: "space-between", paddingVertical: 80 },
    top: { alignItems: "center", gap: 10, paddingHorizontal: 24 },
    avatar: { width: 112, height: 112, borderRadius: 56, backgroundColor: "#1D5A4F", alignItems: "center", justifyContent: "center" },
    avatarText: { color: "#fff", fontSize: 44 },
    caller: { color: "#fff", fontSize: 26, textAlign: "center" },
    state: { color: "#e4f1eb", fontSize: 14 },
    actions: { flexDirection: "row", justifyContent: "space-evenly" },
    roundWrap: { alignItems: "center", gap: 8 },
    round: { width: 68, height: 68, borderRadius: 34, alignItems: "center", justifyContent: "center" },
    off: { opacity: 0.4 },
    filters: { flexDirection: "row", gap: 8, padding: 12 },
    chip: { paddingHorizontal: 16, paddingVertical: 6, borderRadius: 8, backgroundColor: "#e4f1eb" },
    chipOn: { backgroundColor: "#e4f1eb" },
    chipText: { color: "#18332D", fontWeight: "600" },
    row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
    name: { fontSize: 15, fontWeight: "600", color: "#064e45" },
    meta: { flexDirection: "row", alignItems: "center", gap: 4 },
    muted: { color: "#064e45", fontSize: 12 },
    callButton: { padding: 10 },
    empty: { textAlign: "center", color: "#064e45", marginTop: 40 },
});