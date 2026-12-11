import api, { apiService } from "./apiservice"; 

export type MatchType = "CONTAINS" | "EXACT" | "STARTS_WITH";

export interface KeywordTrigger {
    id: number;
    companyId: number;
    keyword: string;
    matchType: MatchType;
    botFlowId: number;
    botFlowName: string;
    botFlowActive: boolean;
    priority: number;
    active: boolean;
    createdAt: string;
    updatedAt: string;
}

export interface KeywordTriggerPayload {
    keyword: string;
    matchType: MatchType;
    botFlowId: number;
    priority: number;
    active: boolean;
}

const BASE = "/api/keyword-triggers"; // <- drop the "/api" if your other services don't use it

const companyId = (): number => {
    const id = sessionStorage.getItem("companyId");

    if (!id) {
        throw new Error("Company ID not found. Please connect your company.");
    }

    return Number(id);
};

const triggerService = {
    list: () =>
        api.post<KeywordTrigger[]>(`${BASE}/list`, {
            companyId: companyId(),
        }),

    get: (id: number) =>
        api.get<KeywordTrigger>(`${BASE}/${id}`, {
            params: { companyId: companyId() },
        }),

    create: (payload: KeywordTriggerPayload) =>
        api.post<KeywordTrigger>(BASE, {
            ...payload,
            companyId: companyId(),
        }),

    update: (id: number, payload: KeywordTriggerPayload) =>
        api.post<KeywordTrigger>(`${BASE}/${id}`, {
            ...payload,
            companyId: companyId(),
        }),

    setActive: async (id: number, active: boolean) => {
        const res = await apiService.post<KeywordTrigger>(
            `${BASE}/${id}/active`,
            null,
            { params: { companyId: companyId(), active } }
        );
        return res.data;
    },

    remove: (id: number) =>
        api.delete<void>(`${BASE}/${id}`, undefined, {
            params: { companyId: companyId() },
        }),
};

export default triggerService;