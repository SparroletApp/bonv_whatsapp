import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useState } from "react";
import {
    ActivityIndicator,
    Pressable,
    RefreshControl,
    ScrollView,
    Text,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { COLORS, styles } from "./home.styles";
import dashboardService, { DashboardResponseDto } from "../../../../lib/dashboardservice";
import userService from "../../../../lib/userservice";

const CARDS = [
    { key: "totalCompanies", label: "Companies", icon: "business-outline", adminOnly: true },
    { key: "totalContacts", label: "Contacts", icon: "call-outline", adminOnly: false },
    { key: "totalUsers", label: "Total Users", icon: "people-outline", adminOnly: false },
    { key: "activeUsers", label: "Active Users", icon: "checkmark-circle-outline", adminOnly: false },
    { key: "inactiveUsers", label: "Inactive Users", icon: "close-circle-outline", adminOnly: false },
] as const;

function Home() {
    const [counts, setCounts] = useState<DashboardResponseDto | null>(null);
    const [name, setName] = useState("");
    const [isAdmin, setIsAdmin] = useState(false);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState("");

    const loadDashboard = useCallback(async () => {
        try {
            setError("");

            const stored = await userService.getStoredUser();
            if (!stored) {
                throw new Error("No saved user");
            }

            // If login did not return the user, fetch it by id
            const user =
                stored.user ?? (await userService.getUserById({ id: stored.userId }));

            // A user without a company is treated as admin
            const admin = !user.companyId;

            const data = user.companyId
                ? await dashboardService.getDashboardCounts(user.companyId)
                : await dashboardService.getAdminDashboardCounts();

            setName(user.name);
            setIsAdmin(admin);
            setCounts(data);
        } catch {
            setError("Could not load the dashboard.");
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        loadDashboard();
    }, [loadDashboard]);

    const handleRefresh = () => {
        setRefreshing(true);
        loadDashboard();
    };

    if (loading) {
        return (
            <View style={styles.center}>
                <ActivityIndicator size="large" color={COLORS.primary} />
            </View>
        );
    }

    return (
        <SafeAreaView style={styles.container} edges={["top"]}>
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
            </ScrollView>
        </SafeAreaView>
    );
}

export default Home;