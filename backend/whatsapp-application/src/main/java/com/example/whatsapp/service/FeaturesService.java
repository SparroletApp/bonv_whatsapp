package com.example.whatsapp.service;

import com.example.whatsapp.dto.featuredto.*;

public interface FeaturesService {

    FeaturesResponse getFeatures(Long companyId);

    FeaturesResponse createFeatures(Long companyId);

    FeaturesResponse assignPlan(Long companyId, Long planId);

    FeaturesResponse updateLimits(
            Long companyId,
            FeaturesUpdateRequest request
    );

    FeaturesResponse updateUsage(
            Long companyId,
            FeatureUsageUpdateRequest request
    );

    FeatureCheckResponse checkFeature(
            Long companyId,
            String feature
    );

    void deleteFeatures(Long companyId);
}