import api from "./apiservice";

function getCompanyId(): number {
    const companyId = Number(sessionStorage.getItem("companyId"));

    if (!companyId || !Number.isInteger(companyId) || companyId <= 0) {
        throw new Error("Company ID not found. Please select a company.");
    }

    return companyId;
}

const callUrl = (phone: string) =>
    `/companies/${getCompanyId()}/calls/${encodeURIComponent(phone)}`;

export type CallStatus =
    | "CALLING"
    | "RINGING"
    | "ACCEPTED"
    | "REJECTED"
    | "ENDED";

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
}

const whatsappCallService = {

    permission: (phone: string) =>
        api.get<CallPermission>(`${callUrl(phone)}/permission`),

    requestPermission: (phone: string) =>
        api.post<void>(`${callUrl(phone)}/permission`, {}),

    connect: (phone: string, sdp: string) =>
        api.post<{ callId: string }>(callUrl(phone), { sdp }),

    state: (phone: string, callId: string) =>
        api.get<CallState>(`${callUrl(phone)}/${encodeURIComponent(callId)}`),

    terminate: (phone: string, callId: string) =>
        api.delete<void>(`${callUrl(phone)}/${encodeURIComponent(callId)}`),

    startCall: async (
        phone: string,
        onStatus?: (status: CallStatus) => void
    ): Promise<ActiveCall> => {
        const mic = await navigator.mediaDevices.getUserMedia({ audio: true });

        const pc = new RTCPeerConnection({
            iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
        });

        const speaker = new Audio();
        speaker.autoplay = true;

        let timer: number | undefined;
        let finished = false;
        let callId = "";

        const cleanup = () => {
            finished = true;
            window.clearTimeout(timer);
            mic.getTracks().forEach((track) => track.stop());
            pc.close();
        };

        try {
            mic.getTracks().forEach((track) => pc.addTrack(track, mic));

            pc.ontrack = (event) => {
                speaker.srcObject = event.streams[0];
            };

            await pc.setLocalDescription(await pc.createOffer());

            await new Promise<void>((resolve) => {
                if (pc.iceGatheringState === "complete") {
                    resolve();
                    return;
                }

                pc.addEventListener("icegatheringstatechange", () => {
                    if (pc.iceGatheringState === "complete") resolve();
                });

                window.setTimeout(resolve, 3000);
            });

            const response = await whatsappCallService.connect(
                phone,
                pc.localDescription!.sdp
            );

            callId = response.callId;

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

                if (state.sdpAnswer && !pc.currentRemoteDescription) {
                    await pc.setRemoteDescription({
                        type: "answer",
                        sdp: state.sdpAnswer,
                    });
                }

                onStatus?.(state.status);

                if (state.status === "ENDED" || state.status === "REJECTED") {
                    cleanup();
                    return;
                }
            } catch (error) {
                console.error("Unable to read call state", error);
            }

            if (!finished) timer = window.setTimeout(poll, 1000);
        };

        void poll();

        return {
            hangUp: async () => {
                if (finished) return;

                cleanup();
                onStatus?.("ENDED");
                await whatsappCallService.terminate(phone, callId);
            },
        };
    },
};

export default whatsappCallService;