"use client";

import { useEffect, useRef, useState } from "react";

import { apiError } from "../utils/apiError";
import "./incomingcall.css";
import { IncomingCallInfo, incomingCallService } from "../apiservice/incomingcallservice";

type Active = Awaited<ReturnType<typeof incomingCallService.accept>>;

export default function IncomingCall() {
    const [call, setCall] = useState<IncomingCallInfo | null>(null);
    const [phase, setPhase] = useState<"ringing" | "connecting" | "live">("ringing");
    const [seconds, setSeconds] = useState(0);
    const [muted, setMuted] = useState(false);
    const [error, setError] = useState("");
    const activeRef = useRef<Active | null>(null);
    const busyRef = useRef(false); // true from Accept until the call ends

    const reset = () => {
        activeRef.current = null;
        busyRef.current = false;
        setCall(null);
        setPhase("ringing");
        setSeconds(0);
        setMuted(false);
    };

    // Check for ringing calls every 2 seconds.
    useEffect(() => {
        let stopped = false;
        let timer: number;
        const poll = async () => {
            if (!busyRef.current && sessionStorage.getItem("companyId")) {
                try {
                    const list = await incomingCallService.list();
                    if (!stopped && !busyRef.current) setCall(list?.[0] ?? null);
                } catch (e) {
                    console.error("Unable to check incoming calls", e);
                }
            }
            if (!stopped) timer = window.setTimeout(poll, 2000);
        };
        void poll();
        return () => {
            stopped = true;
            window.clearTimeout(timer);
            activeRef.current?.hangUp().catch(console.error);
        };
    }, []);

    // Ringtone and desktop notification.
    const ringingId = call && phase === "ringing" ? call.callId : null;
    useEffect(() => {
        if (!ringingId) return;
        const audio = new AudioContext();
        const beep = (delay: number) => {
            const osc = audio.createOscillator();
            const gain = audio.createGain();
            osc.frequency.value = 480;
            gain.gain.value = 0.15;
            osc.connect(gain).connect(audio.destination);
            osc.start(audio.currentTime + delay);
            osc.stop(audio.currentTime + delay + 0.4);
        };
        const ring = () => {
            beep(0);
            beep(0.6);
        };
        ring();
        const interval = window.setInterval(ring, 2500);

        let note: Notification | undefined;
        if ("Notification" in window && Notification.permission === "granted") {
            note = new Notification("Incoming WhatsApp call", { body: call?.name });
            note.onclick = () => window.focus();
        }
        return () => {
            window.clearInterval(interval);
            note?.close();
            void audio.close();
        };
    }, [ringingId]);

    // Ask once for notification permission, on the first click.
    useEffect(() => {
        const ask = () => {
            if ("Notification" in window && Notification.permission === "default") {
                void Notification.requestPermission();
            }
        };
        window.addEventListener("click", ask, { once: true });
        return () => window.removeEventListener("click", ask);
    }, []);

    useEffect(() => {
        if (phase !== "live") return;
        const t = window.setInterval(() => setSeconds((s) => s + 1), 1000);
        return () => window.clearInterval(t);
    }, [phase]);

    const accept = async () => {
        if (!call || busyRef.current) return;
        // The inbox shows .wa-call-bar while you are on an outgoing call.
        if (document.querySelector(".wa-call-bar")) {
            setError("Hang up your current call first.");
            return;
        }
        busyRef.current = true;
        setError("");
        setPhase("connecting");
        try {
            activeRef.current = await incomingCallService.accept(call, (status) => {
                if (status === "ENDED") reset();
            });
            // Skip if the call already ended while we were connecting.
            if (busyRef.current) setPhase("live");
        } catch (e) {
            setError(apiError(e));
            reset();
        }
    };

    const finish = async () => {
        if (!call) return;
        try {
            if (activeRef.current) await activeRef.current.hangUp();
            else await incomingCallService.reject(call);
        } catch (e) {
            setError(apiError(e));
        } finally {
            reset();
        }
    };

    const toggleMute = () => {
        activeRef.current?.setMuted(!muted);
        setMuted(!muted);
    };

    if (!call) {
        return error ? (
            <button className="ic-error" onClick={() => setError("")}>{error} ✕</button>
        ) : null;
    }

    const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

    return (
        <div className="ic-overlay" role="alertdialog" aria-label="WhatsApp call">
            <div className="ic-card">
                <div className={`ic-avatar ${phase === "ringing" ? "ic-pulse" : ""}`}>
                    {call.name.charAt(0).toUpperCase()}
                </div>
                <h3>{call.name}</h3>
                <p>+{call.phone}</p>
                <p>
                    {phase === "ringing" ? "Incoming WhatsApp voice call"
                        : phase === "connecting" ? "Connecting..." : time}
                </p>
                {error && <p>{error}</p>}

                <div className="ic-actions">
                    <label>
                        <button className="ic-red" disabled={phase === "connecting"} onClick={finish}>
                            <i className="bi bi-telephone-x-fill" />
                        </button>
                        {phase === "live" ? "End" : "Decline"}
                    </label>

                    {phase === "live" ? (
                        <label>
                            <button className="ic-grey" onClick={toggleMute}>
                                <i className={`bi ${muted ? "bi-mic-mute-fill" : "bi-mic-fill"}`} />
                            </button>
                            {muted ? "Unmute" : "Mute"}
                        </label>
                    ) : (
                        <label>
                            <button className="ic-green" disabled={phase === "connecting"} onClick={accept}>
                                <i className="bi bi-telephone-fill" />
                            </button>
                            Accept
                        </label>
                    )}
                </div>
            </div>
        </div>
    );
}