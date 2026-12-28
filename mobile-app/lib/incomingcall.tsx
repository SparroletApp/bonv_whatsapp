import { Ionicons } from "@expo/vector-icons";
import {
    addCallAnsweredListener, addCallEndedListener, addReportedCallEndedListener, addSetMutedActionListener,
    CallSession, endCall, failIncomingCallConnected, fulfillIncomingCallConnected, getActiveCallSession,
    reportCallEnded, setMuted as setNativeMuted,
} from "expo-callkit-telecom";
import { useEffect, useRef, useState } from "react";
import { Alert, Modal, Pressable, Text, View } from "react-native";
import { mediaDevices, RTCPeerConnection, RTCSessionDescription } from "react-native-webrtc";

import { IncomingCallInfo, incomingCallService } from "./incomingcallservice";
import { logIncoming } from "./incominglog";

type Current = {
    nativeId: string;
    info: IncomingCallInfo;
    startedAt: number;
    answeredAt: number;
    pc?: any;
    mic?: any;
};

const toInfo = (s: CallSession): IncomingCallInfo | null => {
    const e = s.incomingCallEvent;
    if (!e) return null;
    return { callId: e.serverCallId, phone: e.caller.id, name: e.caller.displayName || e.caller.id, sdpOffer: "" };
};

export default function IncomingCall() {
    const [current, setCurrent] = useState<Current | null>(null);
    const [live, setLive] = useState(false);
    const [muted, setMuted] = useState(false);
    const ref = useRef<Current | null>(null);

    const close = () => {
        const c = ref.current;
        if (!c) return;
        ref.current = null;
        c.mic?.getTracks().forEach((t: any) => t.stop());
        c.pc?.close();
        logIncoming(c.info, c.answeredAt ? "ANSWERED" : "MISSED", c.startedAt,
            c.answeredAt ? Math.round((Date.now() - c.answeredAt) / 1000) : 0).catch(console.log);
        setCurrent(null);
        setLive(false);
        setMuted(false);
    };

    const applyMute = (value: boolean) => {
        ref.current?.mic?.getAudioTracks().forEach((t: any) => (t.enabled = !value));
        setMuted(value);
    };

    // The user pressed Answer on the native call screen
    const answer = async (nativeId: string, requestId: string) => {
        try {
            const session = await getActiveCallSession();
            const info = session && toInfo(session);
            if (!info) throw new Error("Call not found");

            const c: Current = { nativeId, info, startedAt: Date.now(), answeredAt: 0 };
            ref.current = c;
            setCurrent(c);

            // The SDP offer is too big for a push, so get it from the server
            const found = (await incomingCallService.list()).find((x) => x.callId === info.callId);
            if (!found) throw new Error("The call already ended");

            c.mic = await mediaDevices.getUserMedia({ audio: true });
            c.pc = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] });
            const pc = c.pc;

            await pc.setRemoteDescription(new RTCSessionDescription({ type: "offer", sdp: found.sdpOffer }));
            c.mic.getTracks().forEach((t: any) => pc.addTrack(t, c.mic));
            await pc.setLocalDescription(await pc.createAnswer());

            await new Promise<void>((resolve) => {
                if (pc.iceGatheringState === "complete") return resolve();
                pc.addEventListener("icegatheringstatechange", () => {
                    if (pc.iceGatheringState === "complete") resolve();
                });
                setTimeout(resolve, 3000);
            });

            // Hung up while we were connecting
            if (ref.current !== c) return c.mic.getTracks().forEach((t: any) => t.stop());

            await incomingCallService.accept(info, pc.localDescription.sdp);
            c.answeredAt = Date.now();
            await fulfillIncomingCallConnected(requestId);
            setLive(true);
        } catch (e: any) {
            await failIncomingCallConnected(nativeId, requestId).catch(console.log);
            close();
            Alert.alert("Unable to answer", e?.message || "Something went wrong.");
        }
    };

    useEffect(() => {
        const subs = [
            addCallAnsweredListener(({ id, requestId }) => answer(id, requestId)),

            // The user declined or hung up on this phone
            addCallEndedListener(({ session }) => {
                const info = toInfo(session);
                if (!info) return;
                const mine = ref.current?.nativeId === session.id ? ref.current : null;
                const request = mine?.answeredAt
                    ? incomingCallService.terminate(info)
                    : incomingCallService.reject(info);
                request.catch(console.log);
                if (mine) close();
                else logIncoming(info, "MISSED", Date.now(), 0).catch(console.log);
            }),

            // The server told us the call ended
            addReportedCallEndedListener(({ session }) => {
                const info = toInfo(session);
                if (ref.current?.nativeId === session.id) close();
                else if (info) logIncoming(info, "MISSED", Date.now(), 0).catch(console.log);
            }),

            addSetMutedActionListener(({ isMuted }) => applyMute(isMuted)),
        ];
        return () => subs.forEach((s) => s.remove());
    }, []);

    // Notice when the customer hangs up
    useEffect(() => {
        if (!live || !current) return;
        const timer = setInterval(async () => {
            try {
                const state = await incomingCallService.state(current.info);
                if (!state?.status || state.status === "ENDED") {
                    await reportCallEnded(current.nativeId, "remoteEnded");
                    close();
                }
            } catch (e) {
                console.log("Unable to read call state", e);
            }
        }, 1000);
        return () => clearInterval(timer);
    }, [live, current]);

    if (!current) return null;

    const button = (icon: any, color: string, onPress: () => void) => (
        <Pressable
            onPress={onPress}
            style={{ width: 68, height: 68, borderRadius: 34, backgroundColor: color, alignItems: "center", justifyContent: "center" }}
        >
            <Ionicons name={icon} size={30} color="#fff" />
        </Pressable>
    );

    return (
        <Modal visible animationType="slide" onRequestClose={() => {}}>
            <View style={{ flex: 1, backgroundColor: "#0b2b26", alignItems: "center", justifyContent: "space-between", paddingVertical: 90 }}>
                <View style={{ alignItems: "center", gap: 10 }}>
                    <Text style={{ color: "#fff", fontSize: 26 }}>{current.info.name}</Text>
                    <Text style={{ color: "#b7cbc6" }}>+{current.info.phone}</Text>
                    <Text style={{ color: "#b7cbc6" }}>{live ? "On call" : "Connecting..."}</Text>
                </View>
                <View style={{ flexDirection: "row", gap: 80 }}>
                    {button("close", "#ea3b4a", () => endCall(current.nativeId))}
                    {live && button(muted ? "mic-off" : "mic", "#667b72", () => {
                        applyMute(!muted);
                        setNativeMuted(current.nativeId, !muted);
                    })}
                </View>
            </View>
        </Modal>
    );
}