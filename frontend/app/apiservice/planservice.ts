import api from "./apiservice";

export interface PlanCreateRequestDto {
    planName: string;
    price: number;
    durationInDays: number;
    features: string[];
}

export interface PlanUpdateRequestDto {
    planName?: string;
    price?: number;
    durationInDays?: number;
    features?: string[];
    active?: boolean;
}

export interface PlanResponseDto {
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