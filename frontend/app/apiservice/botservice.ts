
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
}

export interface BotFlowRequest {
    name: string;
    templateId: number;
    graphJson: string;
    active?: boolean;
}

const getCompanyConfig = () => {
    if (typeof window === "undefined") {
        throw new Error("Company ID is not available.");
    }

    const companyId = sessionStorage.getItem("companyId");

    if (!companyId) {
        throw new Error(
            "Company ID not found in session storage. Please connect your company."
        );
    }

    return {
        headers: {
            "X-Company-Id": companyId,
        },
    };
};

const botService = {
    list: () =>
        api.get<BotFlowResponse[]>(
            "/bot-flows",
            getCompanyConfig()
        ),

    get: (id: number) =>
        api.get<BotFlowResponse>(
            `/bot-flows/${id}`,
            getCompanyConfig()
        ),

    create: (body: BotFlowRequest) =>
        api.post<BotFlowResponse>(
            "/bot-flows",
            body,
            getCompanyConfig()
        ),

    update: (id: number, body: BotFlowRequest) =>
        api.put<BotFlowResponse>(
            `/bot-flows/${id}`,
            body,
            getCompanyConfig()
        ),

    setActive: (id: number, active: boolean) =>
        api.put<BotFlowResponse>(
            `/bot-flows/${id}/active`,
            null,
            {
                ...getCompanyConfig(),
                params: { active },
            }
        ),

    remove: async (id: number): Promise<void> => {
        await api.delete(
            `/bot-flows/${id}`,
            undefined,
            getCompanyConfig()
        );
    },
};

export default botService;
