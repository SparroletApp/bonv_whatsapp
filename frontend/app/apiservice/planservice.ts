import api from "./apiservice";

export interface PlanCreateRequestDto {
    planName: string;
    price: number;
    durationInDays: number;
    features: string[];
}

// All fields optional: only the ones you send are updated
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
        api.get<PlanResponseDto[]>("/api/plans"),

    getAll: () =>
        api.get<PlanResponseDto[]>("/api/plans/all"),

    getById: (id: number) =>
        api.get<PlanResponseDto>(`/api/plans/${id}`),

    create: (data: PlanCreateRequestDto) =>
        api.post<PlanResponseDto>("/api/plans", data),

    update: (id: number, data: PlanUpdateRequestDto) =>
        api.put<PlanResponseDto>(`/api/plans/${id}`, data),

    deactivate: (id: number) =>
        api.delete<void>(`/api/plans/${id}`),
};

export default plansService;