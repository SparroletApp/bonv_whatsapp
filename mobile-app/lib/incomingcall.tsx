import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import { Alert, Modal, Pressable, StyleSheet, Text, Vibration, View } from "react-native";
import { mediaDevices, RTCPeerConnection, RTCSessionDescription } from "react-native-webrtc";

import { IncomingCallInfo, incomingCallService } from "./incomingcallservice";

export default function IncomingCall() {
    const [call, setCall] = useState<IncomingCallInfo | null>(null);
    const [phase, setPhase] = useState<"ringing" | "connecting" | "live">("ringing");
    const [muted, setMuted] = useState(false);
    const busy = useRef(false);
    const media = useRef<{ pc: any; mic: any } | null>(null);

    const reset = () => {
        media.current?.mic.getTracks().forEach((t: any) => t.stop());
        media.current?.pc.close();
        media.current = null;
        busy.current = false;
        setCall(null);
        setPhase("ringing");
        setMuted(false);
    };

    // Look for incoming calls every 2 seconds
    useEffect(() => {
        let stopped = false;
        let timer: ReturnType<typeof setTimeout>;
        const poll = async () => {
            try {
                if (!busy.current) {
                    const list = await incomingCallService.list();
                    if (!stopped && !busy.current) setCall(list?.[0] ?? null);
                }
            } catch (e) {
                console.log("Unable to check incoming calls", e);
            }
            if (!stopped) timer = setTimeout(poll, 2000);
        };
        poll();
        return () => {
            stopped = true;
            clearTimeout(timer);
            reset();
        };
    }, []);

    // Notice when the customer hangs up
    useEffect(() => {
        if (phase !== "live" || !call) return;
        const timer = setInterval(async () => {
            try {
                const state = await incomingCallService.state(call);
                if (!state?.status || state.status === "ENDED") reset();
            } catch (e) {
                console.log("Unable to read call state", e);
            }
        }, 1000);
        return () => clearInterval(timer);
    }, [phase, call]);

    // Vibrate while ringing
    const ringingId = call && phase === "ringing" ? call.callId : null;
    useEffect(() => {
        if (!ringingId) return;
        Vibration.vibrate([0, 700, 900], true);
        return () => Vibration.cancel();
    }, [ringingId]);

    const accept = async () => {
        if (!call || busy.current) return;
        busy.current = true;
        setPhase("connecting");
        try {
            const mic: any = await mediaDevices.getUserMedia({ audio: true });
            const pc: any = new RTCPeerConnection({
                iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
            });
            media.current = { pc, mic };

            await pc.setRemoteDescription(new RTCSessionDescription({ type: "offer", sdp: call.sdpOffer }));
            mic.getTracks().forEach((t: any) => pc.addTrack(t, mic));
            await pc.setLocalDescription(await pc.createAnswer());

            await new Promise<void>((resolve) => {
                if (pc.iceGatheringState === "complete") return resolve();
                pc.addEventListener("icegatheringstatechange", () => {
                    if (pc.iceGatheringState === "complete") resolve();
                });
                setTimeout(resolve, 3000);
            });

            await incomingCallService.accept(call, pc.localDescription.sdp);
            setPhase("live");
        } catch (e: any) {
            reset();
            Alert.alert("Unable to answer", e?.message || "Something went wrong.");
        }
    };

    const finish = async () => {
        if (!call) return;
        try {
            if (phase === "live") await incomingCallService.terminate(call);
            else await incomingCallService.reject(call);
        } catch (e: any) {
            Alert.alert("Call error", e?.message || "Something went wrong.");
        } finally {
            reset();
        }
    };

    const toggleMute = () => {
        media.current?.mic.getAudioTracks().forEach((t: any) => (t.enabled = muted));
        setMuted(!muted);
    };

    if (!call) return null;

    const button = (icon: keyof typeof Ionicons.glyphMap, color: string, onPress: () => void) => (
        <Pressable
            onPress={onPress}
            disabled={phase === "connecting"}
            style={[styles.button, { backgroundColor: color }]}
        >
            <Ionicons name={icon} size={30} color="#fff" />
        </Pressable>
    );

    return (
        <Modal visible animationType="slide" onRequestClose={() => {}}>
            <View style={styles.screen}>
                <View style={styles.info}>
                    <Text style={styles.name}>{call.name}</Text>
                    <Text style={styles.text}>+{call.phone}</Text>
                    <Text style={styles.text}>
                        {phase === "ringing" ? "Incoming WhatsApp voice call" : phase === "connecting" ? "Connecting..." : "On call"}
                    </Text>
                </View>
                <View style={styles.actions}>
                    {button("close", "#ea3b4a", finish)}
                    {phase === "live"
                        ? button(muted ? "mic-off" : "mic", "#667b72", toggleMute)
                        : button("call", "#25d366", accept)}
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: "#0b2b26", alignItems: "center", justifyContent: "space-between", paddingVertical: 90 },
    info: { alignItems: "center", gap: 10 },
    name: { color: "#fff", fontSize: 26 },
    text: { color: "#b7cbc6" },
    actions: { flexDirection: "row", gap: 80 },
    button: { width: 68, height: 68, borderRadius: 34, alignItems: "center", justifyContent: "center" },
});