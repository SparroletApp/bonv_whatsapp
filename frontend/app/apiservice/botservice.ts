import api from "./apiservice";

export interface BotFlowResponse {
    id: number;
    name: string;
    templateId: number;
    templateName: string | null;
    active: boolean;
    graphJson: string;
    createdAt: string;
    updatedAt: string;
    companyId: number;
}

export interface BotFlowRequest {
    name: string;
    templateId: number;
    graphJson: string;
    active?: boolean;
    companyId: number;
}

const getCompanyId = (): number => {
    if (typeof window === "undefined") {
        throw new Error("Company ID is not available.");
    }

    const companyId = sessionStorage.getItem("companyId");

    if (!companyId || !Number.isInteger(Number(companyId)) || Number(companyId) <= 0) {
        throw new Error("Company ID not found in session storage. Please connect your company.");
    }

    return Number(companyId);
};

const getCompanyBody = () => ({
    companyId: getCompanyId(),
});

const botService = {
    list: () =>
        api.post<BotFlowResponse[]>(
            "/bot-flows/get-by-company",
            getCompanyBody()
        ),

    get: (id: number) =>
        api.post<BotFlowResponse>(
            `/bot-flows/get-by-id?id=${id}`,
            getCompanyBody()
        ),

    // CREATE with companyId
    create: (body: Omit<BotFlowRequest, "companyId">) =>
        api.post<BotFlowResponse>("/bot-flows", {
            ...body,
            companyId: getCompanyId(),
        }),

    // UPDATE with companyId
    update: (id: number, body: Omit<BotFlowRequest, "companyId">) =>
        api.put<BotFlowResponse>(`/bot-flows/${id}`, {
            ...body,
            companyId: getCompanyId(),
        }),

    setActive: (id: number, active: boolean) =>
        api.put<BotFlowResponse>(
            `/bot-flows/${id}/active?active=${active}`,
            getCompanyBody()
        ),

    remove: (id: number) =>
        api.post<void>(
            `/bot-flows/${id}/delete`,
            getCompanyBody()
        ),
};

export default botService;