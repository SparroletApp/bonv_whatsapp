import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import { Alert, Modal, Pressable, Text, Vibration, View } from "react-native";
import { mediaDevices, RTCPeerConnection, RTCSessionDescription } from "react-native-webrtc";

import { IncomingCallInfo, incomingCallService } from "./incomingcallservice";
import { logIncoming } from "./incominglog";


export default function IncomingCall() {
    const [call, setCall] = useState<IncomingCallInfo | null>(null);
    const [phase, setPhase] = useState<"ringing" | "connecting" | "live">("ringing");
    const [muted, setMuted] = useState(false);
    const busy = useRef(false);
    const media = useRef<{ pc: any; mic: any } | null>(null);
    const ring = useRef<{ info: IncomingCallInfo; at: number } | null>(null);
    const answeredAt = useRef(0);

    // Save the finished call to the history
    const record = () => {
        const current = ring.current;
        if (!current) return;
        const answered = answeredAt.current;
        ring.current = null;
        answeredAt.current = 0;
        logIncoming(
            current.info,
            answered ? "ANSWERED" : "MISSED",
            current.at,
            answered ? Math.round((Date.now() - answered) / 1000) : 0,
        ).catch(console.log);
    };

    const reset = () => {
        record();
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
                    if (!stopped && !busy.current) {
                        const next = list[0] ?? null;
                        // The ringing call stopped before anyone answered
                        if (ring.current && ring.current.info.callId !== next?.callId) record();
                        if (next && !ring.current) ring.current = { info: next, at: Date.now() };
                        setCall(next);
                    }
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
            answeredAt.current = Date.now();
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

    const button = (icon: any, color: string, onPress: () => void) => (
        <Pressable
            onPress={onPress}
            disabled={phase === "connecting"}
            style={{ width: 68, height: 68, borderRadius: 34, backgroundColor: color, alignItems: "center", justifyContent: "center" }}
        >
            <Ionicons name={icon} size={30} color="#fff" />
        </Pressable>
    );

    return (
        <Modal visible animationType="slide" onRequestClose={() => {}}>
            <View style={{ flex: 1, backgroundColor: "#0b2b26", alignItems: "center", justifyContent: "space-between", paddingVertical: 90 }}>
                <View style={{ alignItems: "center", gap: 10 }}>
                    <Text style={{ color: "#fff", fontSize: 26 }}>{call.name}</Text>
                    <Text style={{ color: "#b7cbc6" }}>+{call.phone}</Text>
                    <Text style={{ color: "#b7cbc6" }}>
                        {phase === "ringing" ? "Incoming WhatsApp voice call" : phase === "connecting" ? "Connecting..." : "On call"}
                    </Text>
                </View>
                <View style={{ flexDirection: "row", gap: 80 }}>
                    {button("close", "#ea3b4a", finish)}
                    {phase === "live"
                        ? button(muted ? "mic-off" : "mic", "#667b72", toggleMute)
                        : button("call", "#25d366", accept)}
                </View>
            </View>
        </Modal>
    );
}