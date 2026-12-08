
import api from "./apiservice";


export interface FeaturesResponseDto {
    id: number;
    companyId: number;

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

export interface FeatureCheckResponseDto {
    feature: string;
    currentCount: number;
    limit: number;
    unlimited: boolean;
    allowed: boolean;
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



const featuresService = {

    getFeatures: async (
        companyId: number
    ): Promise<FeaturesResponseDto> => {
        return api.get<FeaturesResponseDto>(
            `/features/${companyId}`
        );
    },

    createFeatures: async (
        companyId: number
    ): Promise<FeaturesResponseDto> => {
        return api.post<FeaturesResponseDto>(
            `/features/${companyId}`,
            {}
        );
    },

    updateLimits: async (
        companyId: number,
        data: FeaturesUpdateRequestDto
    ): Promise<FeaturesResponseDto> => {
        return api.put<FeaturesResponseDto>(
            `/features/${companyId}/limits`,
            data
        );
    },

    updateUsage: async (
        companyId: number,
        data: FeatureUsageUpdateRequestDto
    ): Promise<FeaturesResponseDto> => {
        return api.put<FeaturesResponseDto>(
            `/features/${companyId}/usage`,
            data
        );
    },

    checkFeature: async (
        companyId: number,
        feature: FeatureType
    ): Promise<FeatureCheckResponseDto> => {
        return api.get<FeatureCheckResponseDto>(
            `/features/${companyId}/check/${feature}`
        );
    },
};

export default featuresService;
