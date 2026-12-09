import api from "./apiservice";

export interface CompanyFeatureRequestDto {
    companyId: number;
}

export interface AssignPlanRequestDto {
    companyId: number;
    planId: number;
}

export interface FeaturesResponseDto {
    id: number;
    companyId: number;

    // Plan the limits were copied from (null if none assigned)
    planId: number | null;
    planName: string | null;

    userLimit: number;
    userCount: number;

    contactLimit: number;
    contactCount: number;

    tagLimit: number;
    tagCount: number;

    botFlowLimit: number;
    botFlowCount: number;

    botReplyLimit: number;
    botReplyCount: number;

    messageLimit: number;
    messageCount: number;

    campaignLimit: number;
    campaignCount: number;

    templateLimit: number;
    templateCount: number;

    createdAt: string;
    updatedAt: string | null;
}

export interface FeaturesUpdateRequestDto {
    userLimit?: number;
    contactLimit?: number;
    tagLimit?: number;
    botFlowLimit?: number;
    botReplyLimit?: number;
    messageLimit?: number;
    campaignLimit?: number;
    templateLimit?: number;
}

export interface FeatureUsageUpdateRequestDto {
    userCount?: number;
    contactCount?: number;
    tagCount?: number;
    botFlowCount?: number;
    botReplyCount?: number;
    messageCount?: number;
    campaignCount?: number;
    templateCount?: number;
}

export type FeatureType =
    | "user"
    | "contact"
    | "tag"
    | "botflow"
    | "botreply"
    | "message"
    | "campaign"
    | "template";

export interface FeatureCheckRequestDto {
    companyId: number;
    feature: FeatureType;
}

export interface FeatureCheckResponseDto {
    feature: string;
    currentCount: number;
    limit: number;
    unlimited: boolean;
    allowed: boolean;
}

const featuresService = {

    getFeatures: async (
        companyId: number
    ): Promise<FeaturesResponseDto> => {
        return api.post<FeaturesResponseDto>(
            "/features/get",
            { companyId }
        );
    },

    createFeatures: async (
        companyId: number
    ): Promise<FeaturesResponseDto> => {
        return api.post<FeaturesResponseDto>(
            "/features/create",
            { companyId }
        );
    },

    // Copies the plan's limits onto the company's features (usage counts are kept)
    assignPlan: async (
        companyId: number,
        planId: number
    ): Promise<FeaturesResponseDto> => {
        return api.post<FeaturesResponseDto>(
            "/features/assign-plan",
            { companyId, planId }
        );
    },

    updateLimits: async (
        companyId: number,
        data: FeaturesUpdateRequestDto
    ): Promise<FeaturesResponseDto> => {
        return api.put<FeaturesResponseDto>(
            "/features/limits",
            {
                companyId,
                ...data,
            }
        );
    },

    updateUsage: async (
        companyId: number,
        data: FeatureUsageUpdateRequestDto
    ): Promise<FeaturesResponseDto> => {
        return api.put<FeaturesResponseDto>(
            "/features/usage",
            {
                companyId,
                ...data,
            }
        );
    },

    checkFeature: async (
        companyId: number,
        feature: FeatureType
    ): Promise<FeatureCheckResponseDto> => {
        return api.post<FeatureCheckResponseDto>(
            "/features/check",
            {
                companyId,
                feature,
            }
        );
    },

    deleteFeatures: async (
        companyId: number
    ): Promise<string> => {
        return api.delete<string>(
            "/features/delete",
            {
                data: { companyId },
            }
        );
    },
};

export default featuresService;