import api from "./apiservice";
import type { PlanResponseDto } from "./planservice";

export type SubscriptionStatus =
    | "PENDING"
    | "ACTIVE"
    | "UPCOMING"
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

    // Queued plan that starts after the current one ends (404 if none)
    getUpcoming: (companyId: number) =>
        api.get<SubscriptionResponseDto>(
            `/subscriptions/company/${companyId}/upcoming`
        ),

    cancel: (id: number) =>
        api.post<SubscriptionResponseDto>(
            `/subscriptions/${id}/cancel`
        ),

    // ---- admin (no payment) ----

    activateByAdmin: (id: number) =>
        api.post<SubscriptionResponseDto>(
            `/subscriptions/${id}/admin-activate`
        ),

    // kept for the existing create page; same behaviour as changeByAdmin
    assignByAdmin: (companyId: number, planId: number) =>
        api.post<SubscriptionResponseDto>(
            `/subscriptions/company/${companyId}/admin-assign`,
            { planId }
        ),

    // upgrade -> ACTIVE now, downgrade/renew -> UPCOMING
    changeByAdmin: (companyId: number, planId: number) =>
        api.post<SubscriptionResponseDto>(
            `/subscriptions/company/${companyId}/admin-change`,
            { planId }
        ),


    initiateChange: (companyId: number, planId: number) =>
        api.post<SubscriptionResponseDto>(
            `/subscriptions/company/${companyId}/change`,
            { planId }
        ),
};

export default subscriptionService;