import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import categoryService, { CategoryResponseDto } from "../../../../lib/categoryservice";
import contactService, { ContactResponseDto } from "../../../../lib/contactservice";
import inboxService, { Conversation } from "../../../../lib/inboxservice";
import userService from "../../../../lib/userservice";
import { COLORS, styles } from "./home.styles";

type IconName = keyof typeof Ionicons.glyphMap;

function toList<T>(response: any): T[] {
    let result = response;
    while (result && !Array.isArray(result) && result.data !== undefined) {
        result = result.data;
    }
    if (!Array.isArray(result)) throw new Error("Invalid list response");
    return result;
}

const toDate = (value: string | number | null | undefined) => {
    if (!value) return new Date(0);
    if (typeof value === "number") return new Date(value < 1e12 ? value * 1000 : value);
    return new Date(/Z$|[+-]\d{2}:\d{2}$/.test(value) ? value : `${value}Z`);
};

const clock = (value: string | null | undefined) =>
    value ? toDate(value).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true }) : "";

const greeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good morning";
    return hour < 17 ? "Good afternoon" : "Good evening";
};

function Stat({ icon, label, value }: { icon: IconName; label: string; value: number | string }) {
    return (
        <View style={styles.card}>
            <View style={styles.iconBox}>
                <Ionicons name={icon} size={20} color={COLORS.primary} />
            </View>
            <Text style={styles.count}>{value}</Text>
            <Text style={styles.cardLabel}>{label}</Text>
        </View>
    );
}

function Avatar({ text }: { text: string }) {
    return (
        <View style={styles.avatar}>
            <Text style={styles.avatarText}>{text.trim().charAt(0).toUpperCase() || "?"}</Text>
        </View>
    );
}

function Home() {
    const [contacts, setContacts] = useState<ContactResponseDto[] | null>(null);
    const [categories, setCategories] = useState<CategoryResponseDto[] | null>(null);
    const [chats, setChats] = useState<Conversation[] | null>(null);
    const [name, setName] = useState("");
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState("");

    const loadDashboard = useCallback(async () => {
        try {
            setError("");

            const stored = await userService.getStoredUser();
            if (!stored) throw new Error("No saved user");

            let user: any = stored.user;
            if (!user?.companyId) {
                const response: any = await userService.getUserById({ id: stored.userId });
                user = response?.data ?? response;
            }
            if (!user) throw new Error("User not found");

            setName(user.name ?? "");
            const companyId = Number(user.companyId) || 0;

            const [contactResult, categoryResult, chatResult] = await Promise.allSettled([
                (companyId
                    ? contactService.getContactsByCompanyId({ companyId })
                    : contactService.getAllContacts()
                ).then((r) => toList<ContactResponseDto>(r)),
                (companyId
                    ? categoryService.getCategoriesByCompanyId({ companyId })
                    : categoryService.getAllCategories()
                ).then((r) => toList<CategoryResponseDto>(r)),
                companyId
                    ? inboxService.conversations().then((r) => toList<Conversation>(r))
                    : Promise.resolve(null),
            ]);

            setContacts(contactResult.status === "fulfilled" ? contactResult.value : null);
            setCategories(categoryResult.status === "fulfilled" ? categoryResult.value : null);
            setChats(chatResult.status === "fulfilled" ? chatResult.value : null);

            if ([contactResult, categoryResult, chatResult].some((r) => r.status === "rejected")) {
                setError("Some data could not be loaded.");
            }
        } catch (e) {
            console.log("Dashboard error:", e);
            setContacts(null);
            setCategories(null);
            setChats(null);
            setError("Could not load the dashboard.");
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useFocusEffect(
        useCallback(() => {
            loadDashboard();
        }, [loadDashboard])
    );

    const handleRefresh = () => {
        setRefreshing(true);
        loadDashboard();
    };

    if (loading) {
        return (
            <SafeAreaView style={styles.container}>
                <View style={styles.center}>
                    <ActivityIndicator size="large" color={COLORS.primary} />
                </View>
            </SafeAreaView>
        );
    }

    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const newThisWeek = contacts?.filter((c) => toDate(c.createdAt).getTime() >= weekAgo).length;
    const noCategory = contacts?.filter((c) => !c.categoryIds?.length).length;

    const unread = chats?.reduce((sum, c) => sum + (c.unreadCount || 0), 0) ?? 0;
    const awaiting = chats?.filter((c) => c.lastDirection === "INBOUND").length ?? 0;
    const openWindow = chats?.filter((c) => toDate(c.windowExpiresAt).getTime() > Date.now()).length ?? 0;
    const unassigned = chats?.filter((c) => !c.assignedToId).length ?? 0;

    const topCategories = (categories ?? [])
        .map((category) => ({
            ...category,
            total: contacts?.filter((c) => c.categoryIds?.includes(category.id)).length ?? 0,
        }))
        .sort((a, b) => b.total - a.total)
        .slice(0, 5);

    const recentContacts = [...(contacts ?? [])]
        .sort((a, b) => toDate(b.createdAt).getTime() - toDate(a.createdAt).getTime())
        .slice(0, 3);

    const recentChats = [...(chats ?? [])]
        .sort((a, b) => toDate(b.lastMessageAt).getTime() - toDate(a.lastMessageAt).getTime())
        .slice(0, 3);

    const chatStats: { icon: IconName; label: string; value: number }[] = [
        { icon: "mail-unread-outline", label: "Unread", value: unread },
        { icon: "time-outline", label: "Open 24h", value: openWindow },
        { icon: "person-outline", label: "Unassigned", value: unassigned },
    ];

    return (
        <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
            <StatusBar style="dark" />

            <ScrollView
                contentContainerStyle={styles.content}
                showsVerticalScrollIndicator={false}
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
                    <Text style={styles.headerSubtitle}>{greeting()}</Text>
                    <Text style={styles.greeting} numberOfLines={1}>{name || "Welcome"}</Text>

                    {/* <View style={styles.hero}>
                        <Text style={styles.heroCount}>{contacts?.length ?? "-"}</Text>
                        <Text style={styles.headerSubtitle}>Total contacts</Text>
                    </View> */}
                </View>

                {error ? (
                    <View style={styles.errorBox}>
                        <Text style={styles.errorText}>{error}</Text>
                        <Pressable style={styles.retryButton} onPress={handleRefresh}>
                            <Text style={styles.retryText}>Try again</Text>
                        </Pressable>
                    </View>
                ) : null}

                <View style={styles.grid}>
                    <Stat icon="pricetags-outline" label="Contacts" value={contacts?.length ?? "-"} />
                    {chats ? <Stat icon="chatbubbles-outline" label="Chats" value={chats.length} /> : null}
                </View>

                {chats ? (
                    <>
                        <Text style={styles.sectionTitle}>Inbox status</Text>
                        <Pressable style={styles.panel} onPress={() => router.push("/inbox")}>
                            {chatStats.map((item) => (
                                <View key={item.label} style={styles.line}>
                                    <Ionicons name={item.icon} size={20} color={COLORS.primary} />
                                    <Text style={styles.lineLabel}>{item.label}</Text>
                                    <Text style={styles.lineValue}>{item.value}</Text>
                                </View>
                            ))}
                        </Pressable>
                    </>
                ) : null}

                {contacts && topCategories.length > 0 ? (
                    <>
                        <Text style={styles.sectionTitle}>Top categories</Text>
                        <View style={styles.panel}>
                            {topCategories.map((category) => (
                                <View key={category.id} style={styles.category}>
                                    <View style={styles.line}>
                                        <Text style={styles.lineLabel} numberOfLines={1}>
                                            {category.categoryName}
                                        </Text>
                                        <Text style={styles.lineValue}>{category.total}</Text>
                                    </View>
                                    <View style={styles.track}>
                                        <View
                                            style={[
                                                styles.fill,
                                                { width: `${contacts.length ? (category.total / contacts.length) * 100 : 0}%` },
                                            ]}
                                        />
                                    </View>
                                </View>
                            ))}
                        </View>
                    </>
                ) : null}

                {recentContacts.length > 0 ? (
                    <>
                        <Text style={styles.sectionTitle}>Recently added contacts</Text>
                        {recentContacts.map((c) => (
                            <View key={c.id} style={styles.row}>
                                <Avatar text={c.name || c.phone} />
                                <View style={styles.rowBody}>
                                    <Text style={styles.rowTitle} numberOfLines={1}>{c.name || c.phone}</Text>
                                    <Text style={styles.cardLabel}>{c.phone}</Text>
                                </View>
                            </View>
                        ))}
                    </>
                ) : null}

                {recentChats.length > 0 ? (
                    <>
                        <Text style={styles.sectionTitle}>Recent chats</Text>
                        {recentChats.map((c) => (
                            <Pressable key={c.phone} style={styles.row} onPress={() => router.push("/inbox")}>
                                <Avatar text={c.name || c.phone} />
                                <View style={styles.rowBody}>
                                    <Text style={styles.rowTitle} numberOfLines={1}>{c.name || c.phone}</Text>
                                    <Text style={styles.cardLabel} numberOfLines={1}>
                                        {c.lastMessage || "No messages yet"}
                                    </Text>
                                </View>
                                <View style={styles.rowSide}>
                                    <Text style={styles.cardLabel}>{clock(c.lastMessageAt)}</Text>
                                    {c.unreadCount > 0 ? <Text style={styles.badge}>{c.unreadCount}</Text> : null}
                                </View>
                            </Pressable>
                        ))}
                    </>
                ) : null}
            </ScrollView>
        </SafeAreaView>
    );
}

export default Home;