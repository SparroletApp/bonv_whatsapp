import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, FlatList, Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LogItem, mmss, readLog, useCall } from "../../../../lib/call";
import inboxService, { getSession } from "../../../../lib/inboxservice";
import { markMissedSeen, readIncomingLog } from "../../../../lib/incominglog";
import { GREEN, RED, styles } from "./calls.styles";

const lastTen = (phone: unknown) => String(phone ?? "").replace(/\D/g, "").slice(-10);

export default function Calls() {
    const [logs, setLogs] = useState<LogItem[]>([]);
    const [missedOnly, setMissedOnly] = useState(false);
    const { startCall, screen } = useCall();

    // Reload the list while this tab is open
    useFocusEffect(
        useCallback(() => {
            let cancelled = false;

            const load = async () => {
                try {
                    // Opening this tab clears the missed call count
                    await markMissedSeen();

                    const [outgoing, incoming] = await Promise.all([readLog(), readIncomingLog()]);
                    if (cancelled) return;
                    // Both lists together, newest first
                    setLogs(
                        [...outgoing, ...incoming].sort(
                            (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime(),
                        ),
                    );
                } catch (e) {
                    console.log("Unable to load calls", e);
                }
            };

            load();
            const timer = setInterval(load, 3000);
            return () => {
                cancelled = true;
                clearInterval(timer);
            };
        }, [])
    );

    const callBack = async (item: LogItem) => {
        try {
            const session = await getSession();
            let response: any = await inboxService.conversations();
            while (response && !Array.isArray(response) && response.data !== undefined) response = response.data;
            const chat: any = (Array.isArray(response) ? response : []).find(
                (c: any) => lastTen(c.phone) === lastTen(item.phone)
            );

            if (session.role !== "MANAGER" && !chat?.assignedToMe) {
                return Alert.alert("Claim this chat before calling.");
            }

            const expiry = String(chat?.windowExpiresAt ?? "");
            const windowOpen =
                !!expiry && new Date(/Z$|[+-]\d{2}:\d{2}$/.test(expiry) ? expiry : `${expiry}Z`).getTime() > Date.now();

            await startCall({ phone: item.phone, name: item.name }, windowOpen);
        } catch (e: any) {
            Alert.alert("Unable to call", e?.message || "Something went wrong.");
        }
    };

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
                data={missedOnly ? logs.filter((c) => c.status === "MISSED") : logs}
                keyExtractor={(c) => c.id}
                ListEmptyComponent={<Text style={styles.empty}>No calls yet</Text>}
                renderItem={({ item }) => (
                    <View style={styles.row}>
                        <Ionicons name="person-circle" size={46} color="#8696A0" />
                        <View style={styles.flex}>
                            <Text style={[styles.name, item.status === "MISSED" && { color: RED }]}>{item.name}</Text>
                            <View style={styles.meta}>
                                <Ionicons
                                    name="arrow-up"
                                    size={15}
                                    color={item.status === "ANSWERED" ? GREEN : RED}
                                    style={{ transform: [{ rotate: item.direction === "OUTBOUND" ? "45deg" : "225deg" }] }}
                                />
                                <Text style={styles.muted}>
                                    {new Date(item.startedAt).toLocaleString("en-IN", {
                                        day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: true,
                                    })}
                                    {item.seconds ? ` · ${mmss(item.seconds)}` : ""}
                                </Text>
                            </View>
                        </View>
                        <Pressable style={styles.callButton} onPress={() => callBack(item)} accessibilityLabel="Call">
                            <Ionicons name="call-outline" size={23} color="#075C49" />
                        </Pressable>
                    </View>
                )}
            />

            {screen}
        </SafeAreaView>
    );
}