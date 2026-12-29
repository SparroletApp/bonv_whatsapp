import { api } from "./api";
import { getSession } from "./inboxservice";

export interface CallLog {
    id: number;
    callId: string;
    companyId: number;
    phone: string;
    name: string;
    direction: "INBOUND" | "OUTBOUND";
    status: "RINGING" | "CALLING" | "ANSWERED" | "COMPLETED" | "MISSED" | "NO_ANSWER" | "REJECTED";
    staffId: number | null;
    staffName: string | null;
    startedAt: string;
    answeredAt: string | null;
    endedAt: string | null;
}

const callLogService = {
    history: async () => {
        const { companyId } = await getSession();
        return api.get<CallLog[]>("/call-logs", { params: { companyId } });
    },
};

export default callLogService;