import AsyncStorage from "@react-native-async-storage/async-storage";
import type { LogItem } from "./call";
import type { IncomingCallInfo } from "./incomingcallservice";

const KEY = "incoming_call_log";

// Lets the tab bar know when the log changes
const listeners = new Set<() => void>();
export const onLogChange = (listener: () => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

const save = async (list: any[]) => {
    await AsyncStorage.setItem(KEY, JSON.stringify(list));
    listeners.forEach((listener) => listener());
};

export const readIncomingLog = async (): Promise<LogItem[]> => {
    try {
        const value = await AsyncStorage.getItem(KEY);
        return value ? JSON.parse(value) : [];
    } catch (e) {
        console.log("Unable to read incoming call log", e);
        return [];
    }
};

export const logIncoming = async (
    call: IncomingCallInfo,
    status: "ANSWERED" | "MISSED",
    startedAt: number,
    seconds: number,
): Promise<void> => {
    const list: any[] = await readIncomingLog();
    const item = {
        id: `in-${call.callId}`,
        name: call.name || call.phone,
        phone: call.phone,
        direction: "INBOUND",
        status,
        startedAt,
        seconds,
        seen: status === "ANSWERED",
    };
    await save([item, ...list.filter((c) => c.id !== item.id)].slice(0, 100));
};

export const countUnseenMissed = async (): Promise<number> => {
    const list: any[] = await readIncomingLog();
    return list.filter((c) => c.status === "MISSED" && c.seen === false).length;
};

export const markMissedSeen = async (): Promise<void> => {
    const list: any[] = await readIncomingLog();
    if (!list.some((c) => c.seen === false)) return;
    await save(list.map((c) => ({ ...c, seen: true })));
};