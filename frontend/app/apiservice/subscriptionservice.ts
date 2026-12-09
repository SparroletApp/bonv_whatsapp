
import api from "./apiservice";
import type { PlanResponseDto } from "./planservice";

export type SubscriptionStatus =
    | "PENDING"
    | "ACTIVE"
    | "EXPIRED"
    | "CANCELLED";

export interface SubscriptionResponseDto {
    id: number;
    companyId: number;
    companyName: string;
    plan: PlanResponseDto;
    pricePaid: number;
    currency: string | null;
    startDate: string;
    endDate: string;
    status: SubscriptionStatus;
    paymentId: string | null;
}

const subscriptionService = {

    getById: (id: number) =>
        api.get<SubscriptionResponseDto>(`/subscriptions/${id}`),

    getByCompany: (companyId: number) =>
        api.get<SubscriptionResponseDto[]>(
            `/subscriptions/company/${companyId}`
        ),

    getActive: (companyId: number) =>
        api.get<SubscriptionResponseDto>(
            `/subscriptions/company/${companyId}/active`
        ),

    cancel: (id: number) =>
        api.post<SubscriptionResponseDto>(
            `/subscriptions/${id}/cancel`
        ),

    activateByAdmin: (id: number) =>
        api.post<SubscriptionResponseDto>(
            `/subscriptions/${id}/admin-activate`
        ),

    assignByAdmin: (companyId: number, planId: number) =>
        api.post<SubscriptionResponseDto>(
            `/subscriptions/company/${companyId}/admin-assign`,
            { planId }
        ),
};

export default subscriptionService;
