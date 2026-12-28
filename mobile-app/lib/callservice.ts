import { mediaDevices, RTCPeerConnection, RTCSessionDescription } from "react-native-webrtc";

import api from "./apiservice";
import { getSession } from "./inboxservice";

export type CallStatus = "CALLING" | "RINGING" | "ACCEPTED" | "REJECTED" | "ENDED";

export interface CallState {
    status: CallStatus;
    sdpAnswer: string | null;
}

export interface CallPermission {
    permission: {
        status: "no_permission" | "temporary" | "permanent";
        expiration_time?: number;
    };
    actions: {
        action_name: "send_call_permission_request" | "start_call";
        can_perform_action: boolean;
    }[];
}

export interface ActiveCall {
    hangUp: () => Promise<void>;
    setMuted: (muted: boolean) => void;
}

// Works whether the API client returns the body or an axios response
const body = <T>(response: any): T => (response?.config ? response.data : response) as T;

async function callUrl(phone: string) {
    const { companyId } = await getSession();
    if (!companyId) throw new Error("Company ID not found. Please log in again.");
    return `/companies/${companyId}/calls/${encodeURIComponent(phone)}`;
}

const whatsappCallService = {
    permission: async (phone: string) =>
        body<CallPermission>(await api.get(`${await callUrl(phone)}/permission`)),

    requestPermission: async (phone: string) => {
        await api.post(`${await callUrl(phone)}/permission`, {});
    },

    connect: async (phone: string, sdp: string) =>
        body<{ callId: string }>(await api.post(await callUrl(phone), { sdp })),

    state: async (phone: string, callId: string) =>
        body<CallState>(await api.get(`${await callUrl(phone)}/${encodeURIComponent(callId)}`)),

    terminate: async (phone: string, callId: string) => {
        await api.delete(`${await callUrl(phone)}/${encodeURIComponent(callId)}`);
    },

    startCall: async (phone: string, onStatus?: (status: CallStatus) => void): Promise<ActiveCall> => {
        const mic = await mediaDevices.getUserMedia({ audio: true, video: false });
        // The other person's audio plays automatically on mobile
        const pc: any = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] });

        let timer: ReturnType<typeof setTimeout> | undefined;
        let finished = false;
        let callId = "";

        const cleanup = () => {
            finished = true;
            clearTimeout(timer);
            mic.getTracks().forEach((track: any) => track.stop());
            pc.close();
        };

        try {
            mic.getTracks().forEach((track: any) => pc.addTrack(track, mic));
            await pc.setLocalDescription(await pc.createOffer({ offerToReceiveAudio: true }));

            await new Promise<void>((resolve) => {
                if (pc.iceGatheringState === "complete") return resolve();
                pc.addEventListener("icegatheringstatechange", () => {
                    if (pc.iceGatheringState === "complete") resolve();
                });
                setTimeout(resolve, 3000);
            });

            callId = (await whatsappCallService.connect(phone, pc.localDescription.sdp)).callId;
        } catch (error) {
            cleanup();
            throw error;
        }

        const poll = async () => {
            try {
                const state = await whatsappCallService.state(phone, callId);
                if (finished) return;

                if (!state?.status) {
                    cleanup();
                    onStatus?.("ENDED");
                    return;
                }

                if (state.sdpAnswer && !pc.remoteDescription) {
                    await pc.setRemoteDescription(
                        new RTCSessionDescription({ type: "answer", sdp: state.sdpAnswer })
                    );
                }

                onStatus?.(state.status);

                if (state.status === "ENDED" || state.status === "REJECTED") {
                    cleanup();
                    return;
                }
            } catch (error) {
                console.log("Unable to read call state", error);
            }

            if (!finished) timer = setTimeout(poll, 1000);
        };

        void poll();

        return {
            hangUp: async () => {
                if (finished) return;
                cleanup();
                onStatus?.("ENDED");
                await whatsappCallService.terminate(phone, callId);
            },
            setMuted: (muted: boolean) => {
                mic.getAudioTracks().forEach((track: any) => (track.enabled = !muted));
            },
        };
    },
};

export default whatsappCallService;