import { Ionicons } from "@expo/vector-icons";
import { File, Paths } from "expo-file-system";
import { useEffect, useRef, useState } from "react";
import { Alert, FlatList, Modal, Pressable, StyleSheet, Text, View } from "react-native";

import whatsappCallService, { ActiveCall, CallStatus } from "./callservice";
import { getSession } from "./inboxservice";

export type CallTarget = { phone: string; name?: string };
type LogItem = {
    id: string;
    phone: string;
    name: string;
    direction: "INBOUND" | "OUTBOUND";
    status: "ANSWERED" | "MISSED" | "REJECTED" | "NO_ANSWER";
    startedAt: number;
    seconds: number;
};

const GREEN = "#25D366";
const RED = "#EA3B4A";
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const errorText = (e: any): string => e?.response?.data?.message || e?.message || "Something went wrong.";

/* ---------- call log saved on this phone, one per company user ---------- */

async function logFile() {
    const session: any = await getSession();
    return new File(Paths.document, `call-log-${session.companyId}-${session.userId ?? session.role}.json`);
}

async function readLog(): Promise<LogItem[]> {
    try {
        const file = await logFile();
        return file.exists ? JSON.parse(await file.text()) : [];
    } catch {
        return [];
    }
}

async function addLog(item: LogItem) {
    try {
        const file = await logFile();
        const list = [item, ...(await readLog())].slice(0, 200);
        if (!file.exists) file.create();
        file.write(JSON.stringify(list));
    } catch (e) {
        console.log("Unable to save call log", errorText(e));
    }
}

/* ---------- outgoing call ---------- */

export function useCall() {
    const [call, setCall] = useState<{ name: string; status: CallStatus | "CONNECTING" } | null>(null);
    const [seconds, setSeconds] = useState(0);
    const [muted, setMuted] = useState(false);
    const busy = useRef(false);
    const active = useRef<ActiveCall | null>(null);
    const attempt = useRef(0);
    const record = useRef<{ target: CallTarget; startedAt: number; answeredAt: number } | null>(null);

    // Saves the log entry once and closes the call screen
    const finish = (rejected = false) => {
        const r = record.current;
        record.current = null;
        if (r) {
            void addLog({
                id: String(r.startedAt),
                phone: r.target.phone,
                name: r.target.name || `+${r.target.phone}`,
                direction: "OUTBOUND",
                status: r.answeredAt ? "ANSWERED" : rejected ? "REJECTED" : "NO_ANSWER",
                startedAt: r.startedAt,
                seconds: r.answeredAt ? Math.floor((Date.now() - r.answeredAt) / 1000) : 0,
            });
        }
        attempt.current += 1;
        active.current = null;
        busy.current = false;
        setCall(null);
        setSeconds(0);
        setMuted(false);
    };

    const hangUp = async () => {
        const current = active.current;
        finish();
        try {
            await current?.hangUp();
        } catch (e) {
            Alert.alert("Unable to end call", errorText(e));
        }
    };

    const startCall = async (target: CallTarget, windowOpen: boolean) => {
        if (busy.current) return;
        busy.current = true;
        const name = target.name || `+${target.phone}`;

        try {
            const data = await whatsappCallService.permission(target.phone);
            const allowed = (action: string) =>
                data.actions.some((a) => a.action_name === action && a.can_perform_action);

            if (!allowed("start_call")) {
                busy.current = false;
                if (!allowed("send_call_permission_request")) {
                    return Alert.alert("Cannot call", "You cannot call this customer or ask for permission right now.");
                }
                if (!windowOpen) {
                    return Alert.alert("Reply window closed", "Send a call permission template instead.");
                }
                return Alert.alert("Ask permission to call?", `${name} must allow calls before you can call.`, [
                    { text: "Cancel", style: "cancel" },
                    {
                        text: "Send request",
                        onPress: () =>
                            whatsappCallService
                                .requestPermission(target.phone)
                                .then(() => Alert.alert("Request sent", "Call again after the customer accepts."))
                                .catch((e) => Alert.alert("Not sent", errorText(e))),
                    },
                ]);
            }

            const id = attempt.current;
            record.current = { target, startedAt: Date.now(), answeredAt: 0 };
            setCall({ name, status: "CONNECTING" });

            const started = await whatsappCallService.startCall(target.phone, (status) => {
                if (id !== attempt.current) return;
                if (status === "ENDED" || status === "REJECTED") {
                    finish(status === "REJECTED");
                    if (status === "REJECTED") Alert.alert("Call declined", `${name} declined the call.`);
                    return;
                }
                if (status === "ACCEPTED" && record.current && !record.current.answeredAt) {
                    record.current.answeredAt = Date.now();
                }
                setCall({ name, status });
            });

            // End was pressed while the call was still connecting
            if (id !== attempt.current) return void (await started.hangUp());
            active.current = started;
        } catch (e) {
            finish();
            Alert.alert("Unable to call", errorText(e));
        }
    };

    useEffect(() => {
        if (call?.status !== "ACCEPTED") return;
        const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
        return () => clearInterval(timer);
    }, [call?.status]);

    useEffect(
        () => () => {
            attempt.current += 1;
            active.current?.hangUp().catch(console.log);
        },
        []
    );

    const toggleMute = () => {
        active.current?.setMuted(!muted);
        setMuted(!muted);
    };

    const label =
        call?.status === "ACCEPTED" ? mmss(seconds)
            : call?.status === "RINGING" ? "Ringing..."
                : call?.status === "CALLING" ? "Calling..." : "Connecting...";

    const screen = (
        <Modal visible={call !== null} animationType="slide" onRequestClose={() => { }}>
            <View style={s.screen}>
                <View style={s.top}>
                    <View style={s.avatar}>
                        <Text style={s.avatarText}>{call?.name.charAt(0).toUpperCase()}</Text>
                    </View>
                    <Text style={s.caller}>{call?.name}</Text>
                    <Text style={s.state}>{label}</Text>
                </View>
                <View style={s.actions}>
                    <View style={s.roundWrap}>
                        <Pressable style={[s.round, { backgroundColor: RED }]} onPress={hangUp} accessibilityLabel="End call">
                            <Ionicons name="call" size={28} color="#fff" style={{ transform: [{ rotate: "135deg" }] }} />
                        </Pressable>
                        <Text style={s.state}>End</Text>
                    </View>
                    <View style={s.roundWrap}>
                        <Pressable
                            style={[s.round, { backgroundColor: "#49635D" }, call?.status !== "ACCEPTED" && s.off]}
                            disabled={call?.status !== "ACCEPTED"}
                            onPress={toggleMute}
                            accessibilityLabel={muted ? "Unmute" : "Mute"}
                        >
                            <Ionicons name={muted ? "mic-off" : "mic"} size={28} color="#fff" />
                        </Pressable>
                        <Text style={s.state}>{muted ? "Unmute" : "Mute"}</Text>
                    </View>
                </View>
            </View>
        </Modal>
    );

    return { startCall, screen };
}

/* ---------- Calls tab ---------- */

export function CallLog({ onCall }: { onCall: (target: CallTarget) => void }) {
    const [logs, setLogs] = useState<LogItem[]>([]);
    const [missedOnly, setMissedOnly] = useState(false);

    useEffect(() => {
        let cancelled = false;
        const load = () => readLog().then((list) => !cancelled && setLogs(list));
        load();
        const timer = setInterval(load, 3000);
        return () => {
            cancelled = true;
            clearInterval(timer);
        };
    }, []);

    return (
        <View style={s.flex}>
            <View style={s.filters}>
                {[false, true].map((value) => (
                    <Pressable key={String(value)} style={[s.chip, missedOnly === value && s.chipOn]} onPress={() => setMissedOnly(value)}>
                        <Text style={s.chipText}>{value ? "Missed" : "All"}</Text>
                    </Pressable>
                ))}
            </View>
            <FlatList
                data={missedOnly ? logs.filter((c) => c.status === "MISSED") : logs}
                keyExtractor={(c) => c.id}
                ListEmptyComponent={<Text style={s.empty}>No calls yet</Text>}
                renderItem={({ item }) => (
                    <View style={s.row}>
                        <Ionicons name="person-circle" size={46} color="#8696A0" />
                        <View style={s.flex}>
                            <Text style={[s.name, item.status === "MISSED" && { color: RED }]}>{item.name}</Text>
                            <View style={s.meta}>
                                <Ionicons
                                    name="arrow-up"
                                    size={15}
                                    color={item.status === "ANSWERED" ? GREEN : RED}
                                    style={{ transform: [{ rotate: item.direction === "OUTBOUND" ? "45deg" : "225deg" }] }}
                                />
                                <Text style={s.muted}>
                                    {new Date(item.startedAt).toLocaleString("en-IN", {
                                        day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: true,
                                    })}
                                    {item.seconds ? ` · ${mmss(item.seconds)}` : ""}
                                </Text>
                            </View>
                        </View>
                        <Pressable style={s.callButton} onPress={() => onCall(item)} accessibilityLabel="Call">
                            <Ionicons name="call-outline" size={23} color="#075C49" />
                        </Pressable>
                    </View>
                )}
            />
        </View>
    );
}

const s = StyleSheet.create({
    flex: { flex: 1 },
    screen: { flex: 1, backgroundColor: "#0B2B26", justifyContent: "space-between", paddingVertical: 80 },
    top: { alignItems: "center", gap: 10, paddingHorizontal: 24 },
    avatar: { width: 112, height: 112, borderRadius: 56, backgroundColor: "#1D5A4F", alignItems: "center", justifyContent: "center" },
    avatarText: { color: "#fff", fontSize: 44 },
    caller: { color: "#fff", fontSize: 26, textAlign: "center" },
    state: { color: "#B7CBC6", fontSize: 14 },
    actions: { flexDirection: "row", justifyContent: "space-evenly" },
    roundWrap: { alignItems: "center", gap: 8 },
    round: { width: 68, height: 68, borderRadius: 34, alignItems: "center", justifyContent: "center" },
    off: { opacity: 0.4 },
    filters: { flexDirection: "row", gap: 8, padding: 12 },
    chip: { paddingHorizontal: 16, paddingVertical: 6, borderRadius: 8, backgroundColor: "#F4F7F5" },
    chipOn: { backgroundColor: "#E1F2EB" },
    chipText: { color: "#18332D", fontWeight: "600" },
    row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
    name: { fontSize: 15, fontWeight: "600", color: "#18332D" },
    meta: { flexDirection: "row", alignItems: "center", gap: 4 },
    muted: { color: "#667B72", fontSize: 12 },
    callButton: { padding: 10 },
    empty: { textAlign: "center", color: "#667B72", marginTop: 40 },
});