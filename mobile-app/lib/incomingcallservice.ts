import api from "./apiservice";
import { getSession } from "./inboxservice";

export type IncomingCallInfo = {
    callId: string;
    phone: string;
    name: string;
    sdpOffer: string;
};

export type CallState = {
    status?: string;
};

const unwrap = (r: any) => {
    while (r && !Array.isArray(r) && r.data !== undefined) r = r.data;
    return r;
};

const getCompanyId = async () => (await getSession())?.companyId;

const baseUrl = async () => {
    const companyId = await getCompanyId();
    if (!companyId) throw new Error("No company found. Please log in again.");
    return `/companies/${companyId}/calls`;
};

const callUrl = async (c: IncomingCallInfo) =>
    `${await baseUrl()}/${encodeURIComponent(c.phone)}/${encodeURIComponent(c.callId)}`;

export const incomingCallService = {
    list: async (): Promise<IncomingCallInfo[]> => {
        // Not logged in yet: nothing to check
        if (!(await getCompanyId())) return [];

        const result = unwrap(await api.get(`${await baseUrl()}/incoming`));
        return Array.isArray(result) ? result : [];
    },

    state: async (c: IncomingCallInfo): Promise<CallState | null> =>
        unwrap(await api.get(await callUrl(c))),

    accept: async (c: IncomingCallInfo, sdp: string) =>
        api.post(`${await callUrl(c)}/accept`, { sdp }),

    reject: async (c: IncomingCallInfo) =>
        api.post(`${await callUrl(c)}/reject`, {}),

    terminate: async (c: IncomingCallInfo) =>
        api.delete(await callUrl(c)),
};