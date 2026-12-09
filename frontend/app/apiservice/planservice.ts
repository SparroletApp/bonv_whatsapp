import api from "./apiservice";

// -1 = Unlimited
export interface PlanLimitsDto {
    userLimit: number;
    contactLimit: number;
    tagLimit: number;
    botFlowLimit: number;
    botReplyLimit: number;
    messageLimit: number;
    campaignLimit: number;
    templateLimit: number;
}

export interface PlanCreateRequestDto extends PlanLimitsDto {
    planName: string;
    price: number;
    durationInDays: number;
    features: string[];
}

export interface PlanUpdateRequestDto extends Partial<PlanLimitsDto> {
    planName?: string;
    price?: number;
    durationInDays?: number;
    features?: string[];
    active?: boolean;
}

export interface PlanResponseDto extends PlanLimitsDto {
    id: number;
    planName: string;
    price: number;
    durationInDays: number;
    features: string[];
    active: boolean;
}

const plansService = {
    getActive: () =>
        api.get<PlanResponseDto[]>("/plans"),

    getAll: () =>
        api.get<PlanResponseDto[]>("/plans/all"),

    getById: (id: number) =>
        api.get<PlanResponseDto>(`/plans/${id}`),

    create: (data: PlanCreateRequestDto) =>
        api.post<PlanResponseDto>("/plans", data),

    update: (id: number, data: PlanUpdateRequestDto) =>
        api.put<PlanResponseDto>(`/plans/${id}`, data),

    deactivate: (id: number) =>
        api.delete<void>(`/plans/${id}`),
};

export default plansService;