import api from "./apiservice";
import whatsappCallService, { ActiveCall, CallStatus } from "./callservice";

export interface IncomingCallInfo {
    callId: string;
    phone: string;
    name: string;
    sdpOffer: string;
}

function baseUrl() {
    const companyId = Number(sessionStorage.getItem("companyId"));
    if (!companyId) throw new Error("Company ID not found.");
    return `/companies/${companyId}/calls`;
}

const callUrl = (c: IncomingCallInfo) =>
    `${baseUrl()}/${encodeURIComponent(c.phone)}/${encodeURIComponent(c.callId)}`;

export const incomingCallService = {
    list: () => api.get<IncomingCallInfo[]>(`${baseUrl()}/incoming`),

    reject: (c: IncomingCallInfo) => api.post<void>(`${callUrl(c)}/reject`, {}),

    accept: async (
        c: IncomingCallInfo,
        onStatus: (status: CallStatus) => void
    ): Promise<ActiveCall & { setMuted: (muted: boolean) => void }> => {
        const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
        const pc = new RTCPeerConnection({
            iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
        });
        const speaker = new Audio();
        speaker.autoplay = true;

        let finished = false;
        let timer: number | undefined;

        const cleanup = () => {
            finished = true;
            window.clearTimeout(timer);
            mic.getTracks().forEach((t) => t.stop());
            pc.close();
        };

        try {
            pc.ontrack = (e) => {
                speaker.srcObject = e.streams[0];
            };

            // The customer sent the offer, so we reply with an answer.
            await pc.setRemoteDescription({ type: "offer", sdp: c.sdpOffer });
            mic.getTracks().forEach((t) => pc.addTrack(t, mic));
            await pc.setLocalDescription(await pc.createAnswer());

            await new Promise<void>((resolve) => {
                if (pc.iceGatheringState === "complete") return resolve();
                pc.addEventListener("icegatheringstatechange", () => {
                    if (pc.iceGatheringState === "complete") resolve();
                });
                window.setTimeout(resolve, 3000);
            });

            await api.post<void>(`${callUrl(c)}/accept`, {
                sdp: pc.localDescription!.sdp,
            });
        } catch (error) {
            cleanup();
            throw error;
        }

        // Notice when the customer hangs up.
        const poll = async () => {
            try {
                const state = await whatsappCallService.state(c.phone, c.callId);
                if (finished) return;
                if (!state?.status || state.status === "ENDED") {
                    cleanup();
                    onStatus("ENDED");
                    return;
                }
            } catch (error) {
                console.error("Unable to read call state", error);
            }
            if (!finished) timer = window.setTimeout(poll, 1000);
        };
        void poll();

        return {
            setMuted: (muted) =>
                mic.getAudioTracks().forEach((t) => (t.enabled = !muted)),
            hangUp: async () => {
                if (finished) return;
                cleanup();
                onStatus("ENDED");
                await whatsappCallService.terminate(c.phone, c.callId);
            },
        };
    },
};