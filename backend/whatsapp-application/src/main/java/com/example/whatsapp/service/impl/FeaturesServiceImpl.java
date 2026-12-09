package com.example.whatsapp.service.impl;

import com.example.whatsapp.dto.featuredto.*;
import com.example.whatsapp.entity.Company;
import com.example.whatsapp.entity.FeaturesEntity;
import com.example.whatsapp.entity.PlanEntity;
import com.example.whatsapp.repository.CompanyRepository;
import com.example.whatsapp.repository.FeaturesRepository;
import com.example.whatsapp.repository.PlanRepository;
import com.example.whatsapp.service.FeaturesService;

import lombok.RequiredArgsConstructor;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@RequiredArgsConstructor
@Transactional
public class FeaturesServiceImpl implements FeaturesService {

    private final FeaturesRepository featuresRepository;
    private final CompanyRepository companyRepository;
    private final PlanRepository planRepository;

    @Override
    @Transactional(readOnly = true)
    public FeaturesResponse getFeatures(Long companyId) {

        return toResponse(getEntity(companyId));
    }

    @Override
    public FeaturesResponse createFeatures(Long companyId) {

        if (companyId == null) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Company ID is required"
            );
        }

        if (featuresRepository.existsByCompanyId(companyId)) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Features already exist for this company"
            );
        }

        Company company = companyRepository.findById(companyId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Company not found: " + companyId
                ));

        FeaturesEntity entity = new FeaturesEntity();
        entity.setCompany(company);

        return toResponse(featuresRepository.save(entity));
    }

    /**
     * Assigns a plan to a company.
     * - Creates the company's features row if it does not exist yet.
     * - Copies every limit from the plan.
     * - Keeps the existing usage counts.
     */
    @Override
    public FeaturesResponse assignPlan(Long companyId, Long planId) {

        if (companyId == null || planId == null) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Company ID and Plan ID are required"
            );
        }

        PlanEntity plan = planRepository.findById(planId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Plan not found: " + planId
                ));

        if (!Boolean.TRUE.equals(plan.getActive())) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Plan is not active"
            );
        }

        FeaturesEntity entity = featuresRepository.findByCompanyId(companyId)
                .orElseGet(() -> {
                    Company company = companyRepository.findById(companyId)
                            .orElseThrow(() -> new ResponseStatusException(
                                    HttpStatus.NOT_FOUND,
                                    "Company not found: " + companyId
                            ));

                    FeaturesEntity created = new FeaturesEntity();
                    created.setCompany(company);
                    return created;
                });

        applyPlan(entity, plan);

        return toResponse(featuresRepository.save(entity));
    }

    @Override
    public FeaturesResponse updateLimits(
            Long companyId,
            FeaturesUpdateRequest request
    ) {

        FeaturesEntity entity = getEntity(companyId);

        validateLimit(request.getUserLimit(), "User");
        validateLimit(request.getContactLimit(), "Contact");
        validateLimit(request.getTagLimit(), "Tag");
        validateLimit(request.getBotFlowLimit(), "Bot flow");
        validateLimit(request.getBotReplyLimit(), "Bot reply");
        validateLimit(request.getMessageLimit(), "Message");
        validateLimit(request.getCampaignLimit(), "Campaign");
        validateLimit(request.getTemplateLimit(), "Template");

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

        validateUsage(request.getUserCount(), "User");
        validateUsage(request.getContactCount(), "Contact");
        validateUsage(request.getTagCount(), "Tag");
        validateUsage(request.getBotFlowCount(), "Bot flow");
        validateUsage(request.getBotReplyCount(), "Bot reply");
        validateUsage(request.getMessageCount(), "Message");
        validateUsage(request.getCampaignCount(), "Campaign");
        validateUsage(request.getTemplateCount(), "Template");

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

        if (feature == null || feature.isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Feature name is required"
            );
        }

        FeaturesEntity entity = getEntity(companyId);

        Integer count;
        Integer limit;

        switch (feature.trim().toLowerCase()) {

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

            default -> throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Invalid feature: " + feature
            );
        }

        if (count == null || limit == null) {
            throw new ResponseStatusException(
                    HttpStatus.INTERNAL_SERVER_ERROR,
                    "Feature count or limit is not configured: " + feature
            );
        }

        boolean unlimited = limit == -1;
        boolean allowed = unlimited || count < limit;

        return new FeatureCheckResponse(
                feature.trim(),
                count,
                limit,
                unlimited,
                allowed
        );
    }

    @Override
    public void deleteFeatures(Long companyId) {

        FeaturesEntity entity = getEntity(companyId);

        featuresRepository.delete(entity);
    }

    // ------------------------------------------------------------------
    // Helpers
    // ------------------------------------------------------------------

    private FeaturesEntity getEntity(Long companyId) {

        if (companyId == null) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Company ID is required"
            );
        }

        return featuresRepository.findByCompanyId(companyId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Features not found for company: " + companyId
                ));
    }

    private void applyPlan(FeaturesEntity entity, PlanEntity plan) {

        entity.setPlan(plan);

        entity.setUserLimit(plan.getUserLimit());
        entity.setContactLimit(plan.getContactLimit());
        entity.setTagLimit(plan.getTagLimit());
        entity.setBotFlowLimit(plan.getBotFlowLimit());
        entity.setBotReplyLimit(plan.getBotReplyLimit());
        entity.setMessageLimit(plan.getMessageLimit());
        entity.setCampaignLimit(plan.getCampaignLimit());
        entity.setTemplateLimit(plan.getTemplateLimit());
    }

    private void validateLimit(Integer value, String name) {

        if (value != null && value < -1) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    name + " limit cannot be less than -1"
            );
        }
    }

    private void validateUsage(Integer value, String name) {

        if (value != null && value < 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    name + " usage cannot be negative"
            );
        }
    }

    private FeaturesResponse toResponse(FeaturesEntity entity) {

        FeaturesResponse response = new FeaturesResponse();

        response.setId(entity.getId());
        response.setCompanyId(entity.getCompany().getId());

        if (entity.getPlan() != null) {
            response.setPlanId(entity.getPlan().getId());
            response.setPlanName(entity.getPlan().getPlanName());
        }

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