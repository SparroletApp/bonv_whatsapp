
package com.example.whatsapp.service.impl;

import com.example.whatsapp.dto.featuredto.*;
import com.example.whatsapp.entity.Company;
import com.example.whatsapp.entity.FeaturesEntity;
import com.example.whatsapp.repository.CompanyRepository;
import com.example.whatsapp.repository.FeaturesRepository;
import com.example.whatsapp.service.FeaturesService;

import lombok.RequiredArgsConstructor;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional
public class FeaturesServiceImpl implements FeaturesService {

    private final FeaturesRepository featuresRepository;
    private final CompanyRepository companyRepository;

    @Override
    @Transactional(readOnly = true)
    public FeaturesResponse getFeatures(Long companyId) {

        FeaturesEntity entity = getEntity(companyId);

        return toResponse(entity);
    }

    @Override
    public FeaturesResponse createFeatures(Long companyId) {

        if (featuresRepository.existsByCompanyId(companyId)) {
            throw new RuntimeException(
                    "Features already exist for this company"
            );
        }

        Company company = companyRepository.findById(companyId)
                .orElseThrow(() ->
                        new RuntimeException("Company not found")
                );

        FeaturesEntity entity = new FeaturesEntity();
        entity.setCompany(company);

        return toResponse(featuresRepository.save(entity));
    }

    @Override
    public FeaturesResponse updateLimits(
            Long companyId,
            FeaturesUpdateRequest request
    ) {

        FeaturesEntity entity = getEntity(companyId);

        if (request.getUserLimit() != null)
            entity.setUserLimit(request.getUserLimit());

        if (request.getContactLimit() != null)
            entity.setContactLimit(request.getContactLimit());

        if (request.getTagLimit() != null)
            entity.setTagLimit(request.getTagLimit());

        if (request.getBotFlowLimit() != null)
            entity.setBotFlowLimit(request.getBotFlowLimit());

        if (request.getBotReplyLimit() != null)
            entity.setBotReplyLimit(request.getBotReplyLimit());

        if (request.getMessageLimit() != null)
            entity.setMessageLimit(request.getMessageLimit());

        if (request.getCampaignLimit() != null)
            entity.setCampaignLimit(request.getCampaignLimit());

        if (request.getTemplateLimit() != null)
            entity.setTemplateLimit(request.getTemplateLimit());

        return toResponse(featuresRepository.save(entity));
    }

    @Override
    public FeaturesResponse updateUsage(
            Long companyId,
            FeatureUsageUpdateRequest request
    ) {

        FeaturesEntity entity = getEntity(companyId);

        if (request.getUserCount() != null)
            entity.setUserCount(request.getUserCount());

        if (request.getContactCount() != null)
            entity.setContactCount(request.getContactCount());

        if (request.getTagCount() != null)
            entity.setTagCount(request.getTagCount());

        if (request.getBotFlowCount() != null)
            entity.setBotFlowCount(request.getBotFlowCount());

        if (request.getBotReplyCount() != null)
            entity.setBotReplyCount(request.getBotReplyCount());

        if (request.getMessageCount() != null)
            entity.setMessageCount(request.getMessageCount());

        if (request.getCampaignCount() != null)
            entity.setCampaignCount(request.getCampaignCount());

        if (request.getTemplateCount() != null)
            entity.setTemplateCount(request.getTemplateCount());

        return toResponse(featuresRepository.save(entity));
    }

    @Override
    @Transactional(readOnly = true)
    public FeatureCheckResponse checkFeature(
            Long companyId,
            String feature
    ) {

        FeaturesEntity entity = getEntity(companyId);

        Integer count;
        Integer limit;

        switch (feature.toLowerCase()) {

            case "user" -> {
                count = entity.getUserCount();
                limit = entity.getUserLimit();
            }

            case "contact" -> {
                count = entity.getContactCount();
                limit = entity.getContactLimit();
            }

            case "tag" -> {
                count = entity.getTagCount();
                limit = entity.getTagLimit();
            }

            case "botflow" -> {
                count = entity.getBotFlowCount();
                limit = entity.getBotFlowLimit();
            }

            case "botreply" -> {
                count = entity.getBotReplyCount();
                limit = entity.getBotReplyLimit();
            }

            case "message" -> {
                count = entity.getMessageCount();
                limit = entity.getMessageLimit();
            }

            case "campaign" -> {
                count = entity.getCampaignCount();
                limit = entity.getCampaignLimit();
            }

            case "template" -> {
                count = entity.getTemplateCount();
                limit = entity.getTemplateLimit();
            }

            default -> throw new IllegalArgumentException(
                    "Invalid feature: " + feature
            );
        }

        boolean unlimited = limit == -1;
        boolean allowed = unlimited || count < limit;

        return new FeatureCheckResponse(
                feature,
                count,
                limit,
                unlimited,
                allowed
        );
    }

    private FeaturesEntity getEntity(Long companyId) {

        return featuresRepository.findByCompanyId(companyId)
                .orElseThrow(() ->
                        new RuntimeException(
                                "Features not found for company: " + companyId
                        )
                );
    }

    private FeaturesResponse toResponse(FeaturesEntity entity) {

        FeaturesResponse response = new FeaturesResponse();

        response.setId(entity.getId());
        response.setCompanyId(entity.getCompany().getId());

        response.setUserLimit(entity.getUserLimit());
        response.setUserCount(entity.getUserCount());

        response.setContactLimit(entity.getContactLimit());
        response.setContactCount(entity.getContactCount());

        response.setTagLimit(entity.getTagLimit());
        response.setTagCount(entity.getTagCount());

        response.setBotFlowLimit(entity.getBotFlowLimit());
        response.setBotFlowCount(entity.getBotFlowCount());

        response.setBotReplyLimit(entity.getBotReplyLimit());
        response.setBotReplyCount(entity.getBotReplyCount());

        response.setMessageLimit(entity.getMessageLimit());
        response.setMessageCount(entity.getMessageCount());

        response.setCampaignLimit(entity.getCampaignLimit());
        response.setCampaignCount(entity.getCampaignCount());

        response.setTemplateLimit(entity.getTemplateLimit());
        response.setTemplateCount(entity.getTemplateCount());

        response.setCreatedAt(entity.getCreatedAt());
        response.setUpdatedAt(entity.getUpdatedAt());

        return response;
    }
}
