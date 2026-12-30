import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, FlatList, Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { mmss, useCall } from "../../../../lib/call";
import callLogService, { CallLog } from "../../../../lib/calllogservice";
import inboxService, { getSession } from "../../../../lib/inboxservice";
import { markMissedSeen } from "../../../../lib/incominglog";
import { GREEN, RED, styles } from "./calls.styles";

const lastTen = (phone: unknown) => String(phone ?? "").replace(/\D/g, "").slice(-10);

const list = (response: any): any[] => {
    while (response && !Array.isArray(response) && response.data !== undefined) response = response.data;
    return Array.isArray(response) ? response : [];
};

const toTime = (value: string) => new Date(/Z$|[+-]\d{2}:\d{2}$/.test(value) ? value : `${value}Z`).getTime();

export default function Calls() {
    const [logs, setLogs] = useState<CallLog[]>([]);
    const [isManager, setIsManager] = useState(false);
    const [missedOnly, setMissedOnly] = useState(false);
    const { startCall, screen } = useCall();

    useFocusEffect(
        useCallback(() => {
            let cancelled = false;

            const load = async () => {
                try {
                    await markMissedSeen();
                    const session = await getSession();
                    const [history, chats] = await Promise.all([
                        callLogService.history(),
                        inboxService.conversations(),
                    ]);
                    if (cancelled) return;

                    const names = new Map(list(chats).map((c) => [lastTen(c.phone), c.name]));
                    setIsManager(session.role === "MANAGER");
                    setLogs(
                        list(history).map((c: CallLog) => ({ ...c, name: names.get(lastTen(c.phone)) || c.name || c.phone })),
                    );
                } catch (e) {
                    console.log("Unable to load calls", e);
                }
            };

            load();
            const timer = setInterval(load, 5000);
            return () => {
                cancelled = true;
                clearInterval(timer);
            };
        }, [])
    );

    const callBack = async (item: CallLog) => {
        try {
            const session = await getSession();
            const chat = list(await inboxService.conversations()).find((c) => lastTen(c.phone) === lastTen(item.phone));

            if (session.role !== "MANAGER" && chat && chat.assignedToId != null && !chat.assignedToMe) {
                return Alert.alert("This chat is assigned to another staff member.");
            }

            const expiry = String(chat?.windowExpiresAt ?? "");
            const windowOpen = !!expiry && toTime(expiry) > Date.now();

            await startCall({ phone: item.phone, name: item.name }, windowOpen);
        } catch (e: any) {
            Alert.alert("Unable to call", e?.response?.data?.message || e?.message || "Something went wrong.");
        }
    };

    const isMissed = (c: CallLog) => c.status === "MISSED";

    return (
        <SafeAreaView style={styles.container} edges={[]}>
            <View style={styles.header}>
                <Text style={styles.headerTitle}>Calls</Text>
            </View>

            <View style={styles.filters}>
                {[false, true].map((value) => (
                    <Pressable
                        key={String(value)}
                        style={[styles.chip, missedOnly === value && styles.chipOn]}
                        onPress={() => setMissedOnly(value)}
                    >
                        <Text style={styles.chipText}>{value ? "Missed" : "All"}</Text>
                    </Pressable>
                ))}
            </View>

            <FlatList
                data={missedOnly ? logs.filter(isMissed) : logs}
                keyExtractor={(c) => String(c.id)}
                ListEmptyComponent={<Text style={styles.empty}>No calls yet</Text>}
                renderItem={({ item }) => {
                    const answered = item.status === "COMPLETED" || item.status === "ANSWERED";
                    const seconds = item.answeredAt && item.endedAt
                        ? Math.max(0, Math.round((toTime(item.endedAt) - toTime(item.answeredAt)) / 1000))
                        : 0;

                    return (
                        <View style={styles.row}>
                            <Ionicons name="person-circle" size={46} color="#8696A0" />
                            <View style={styles.flex}>
                                <Text style={[styles.name, isMissed(item) && { color: RED }]}>{item.name}</Text>
                                <View style={styles.meta}>
                                    <Ionicons
                                        name="arrow-up"
                                        size={15}
                                        color={answered ? GREEN : RED}
                                        style={{ transform: [{ rotate: item.direction === "OUTBOUND" ? "45deg" : "225deg" }] }}
                                    />
                                    <Text style={styles.muted}>
                                        {new Date(toTime(item.startedAt)).toLocaleString("en-IN", {
                                            day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: true,
                                        })}
                                        {seconds ? ` · ${mmss(seconds)}` : ""}
                                    </Text>
                                </View>
                                {isManager && item.staffName ? (
                                    <Text style={styles.muted}>Handled by {item.staffName}</Text>
                                ) : null}
                            </View>
                            <Pressable style={styles.callButton} onPress={() => callBack(item)} accessibilityLabel="Call">
                                <Ionicons name="call-outline" size={23} color="#075C49" />
                            </Pressable>
                        </View>
                    );
                }}
            />
            {screen}
        </SafeAreaView>
    );
}