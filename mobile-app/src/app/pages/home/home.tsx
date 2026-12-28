import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useState } from "react";
import {
    ActivityIndicator,
    Pressable,
    RefreshControl,
    ScrollView,
    Text,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import dashboardService, { DashboardResponseDto } from "../../../../lib/dashboardservice";
import inboxService, { Conversation } from "../../../../lib/inboxservice";
import userService from "../../../../lib/userservice";
import { COLORS, styles } from "./home.styles";

const CARDS = [
    { key: "totalCompanies", label: "Companies", icon: "business-outline", adminOnly: true },
    { key: "totalContacts", label: "Contacts", icon: "call-outline", adminOnly: false },
    { key: "totalUsers", label: "Total Users", icon: "people-outline", adminOnly: false },
    { key: "activeUsers", label: "Active Users", icon: "checkmark-circle-outline", adminOnly: false },
    { key: "inactiveUsers", label: "Inactive Users", icon: "close-circle-outline", adminOnly: false },
] as const;

function unwrap(response: any): Conversation[] {
    let result = response;
    while (result && !Array.isArray(result) && result.data !== undefined) {
        result = result.data;
    }
    return Array.isArray(result) ? result : [];
}

// Server times have no zone, so they are read as UTC
const toDate = (value: string | number) => {
    if (typeof value === "number") return new Date(value < 1e12 ? value * 1000 : value);
    return new Date(/Z$|[+-]\d{2}:\d{2}$/.test(value) ? value : `${value}Z`);
};

const clock = (value: string | number | null | undefined) => {
    if (!value) return "";
    const date = toDate(value);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true });
};

function Home() {
    const [counts, setCounts] = useState<DashboardResponseDto | null>(null);
    const [chats, setChats] = useState<Conversation[] | null>(null);
    const [name, setName] = useState("");
    const [isAdmin, setIsAdmin] = useState(false);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState("");

    const loadDashboard = useCallback(async () => {
        try {
            setError("");

            const stored = await userService.getStoredUser();
            if (!stored) throw new Error("No saved user");

            const user = stored.user ?? (await userService.getUserById({ id: stored.userId }));
            const admin = !user.companyId;
            setName(user.name);
            setIsAdmin(admin);

            const data = user.companyId
                ? await dashboardService.getDashboardCounts(user.companyId)
                : await dashboardService.getAdminDashboardCounts();
            setCounts(data);

            // A chat error should not block the dashboard
            if (!admin) {
                try {
                    setChats(unwrap(await inboxService.conversations()));
                } catch {
                    setChats(null);
                }
            }
        } catch {
            setError("Could not load the dashboard.");
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    // Reload every time the Home tab is opened
    useFocusEffect(
        useCallback(() => {
            loadDashboard();
        }, [loadDashboard])
    );

    const handleRefresh = () => {
        setRefreshing(true);
        loadDashboard();
    };

    const unread = chats?.reduce((total, c) => total + (c.unreadCount || 0), 0) ?? 0;
    const recent = [...(chats ?? [])]
        .sort((a, b) => toDate(b.lastMessageAt || 0).getTime() - toDate(a.lastMessageAt || 0).getTime())
        .slice(0, 3);

    return (
        <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
            <StatusBar style="dark" />

            {loading ? (
                <View style={styles.center}>
                    <ActivityIndicator size="large" color={COLORS.primary} />
                </View>
            ) : (
                <ScrollView
                    contentContainerStyle={styles.content}
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={handleRefresh}
                            colors={[COLORS.primary]}
                            tintColor={COLORS.primary}
                        />
                    }
                >
                    <View style={styles.header}>
                        <Text style={styles.greeting}>Hello{name ? `, ${name}` : ""}</Text>
                        <Text style={styles.headerSubtitle}>Here is your overview</Text>
                    </View>

                    {error ? (
                        <View style={styles.errorBox}>
                            <Text style={styles.errorText}>{error}</Text>
                            <Pressable style={styles.retryButton} onPress={handleRefresh}>
                                <Text style={styles.retryText}>Try again</Text>
                            </Pressable>
                        </View>
                    ) : null}

                    {chats ? (
                        <Pressable style={styles.banner} onPress={() => router.push("/inbox")}>
                            <View style={styles.iconBox}>
                                <Ionicons name="chatbubble-ellipses-outline" size={22} color={COLORS.primary} />
                            </View>
                            <Text style={styles.bannerText}>
                                {unread > 0
                                    ? `${unread} unread message${unread === 1 ? "" : "s"}`
                                    : "No unread messages"}
                            </Text>
                            <Ionicons name="chevron-forward" size={20} color={COLORS.muted} />
                        </Pressable>
                    ) : null}

                    {counts ? (
                        <View style={styles.grid}>
                            {CARDS.filter((card) => isAdmin || !card.adminOnly).map((card) => (
                                <View key={card.key} style={styles.card}>
                                    <View style={styles.iconBox}>
                                        <Ionicons name={card.icon} size={22} color={COLORS.primary} />
                                    </View>
                                    <Text style={styles.count}>{counts[card.key] ?? 0}</Text>
                                    <Text style={styles.cardLabel}>{card.label}</Text>
                                </View>
                            ))}
                        </View>
                    ) : null}

                    {recent.length > 0 ? (
                        <>
                            <Text style={styles.sectionTitle}>Recent chats</Text>
                            {recent.map((c) => (
                                <Pressable key={c.phone} style={styles.chatRow} onPress={() => router.push("/inbox")}>
                                    <View style={styles.chatBody}>
                                        <Text style={styles.chatName} numberOfLines={1}>{c.name || c.phone}</Text>
                                        <Text style={styles.cardLabel} numberOfLines={1}>
                                            {c.lastMessage || "No messages yet"}
                                        </Text>
                                    </View>
                                    <View style={styles.chatSide}>
                                        <Text style={styles.cardLabel}>{clock(c.lastMessageAt)}</Text>
                                        {c.unreadCount > 0 ? <Text style={styles.badge}>{c.unreadCount}</Text> : null}
                                    </View>
                                </Pressable>
                            ))}
                        </>
                    ) : null}
                </ScrollView>
            )}
        </SafeAreaView>
    );
}

export default Home;