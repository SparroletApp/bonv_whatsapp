import api from "./apiservice";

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

function getCompanyId(): number {
    const companyId = Number(sessionStorage.getItem("companyId"));

    if (!Number.isInteger(companyId) || companyId <= 0) {
        throw new Error("Company ID not found. Please select a company.");
    }

    return companyId;
}

const callLogService = {
    history: () =>
        api.get<CallLog[]>("/call-logs", { params: { companyId: getCompanyId() } }),
};

export default callLogService;