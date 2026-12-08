package com.example.whatsapp.service;

import com.example.whatsapp.dto.featuredto.*;
import com.example.whatsapp.entity.FeaturesEntity;

public interface FeaturesService {

    FeaturesResponse getFeatures(Long companyId);

    FeaturesResponse createFeatures(Long companyId);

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
}