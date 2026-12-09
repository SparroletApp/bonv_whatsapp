package com.example.whatsapp.service.impl;

import com.example.whatsapp.dto.plandto.PlanCreateRequest;
import com.example.whatsapp.dto.plandto.PlanResponse;
import com.example.whatsapp.dto.plandto.PlanUpdateRequest;
import com.example.whatsapp.entity.PlanEntity;
import com.example.whatsapp.repository.PlanRepository;
import com.example.whatsapp.service.PlanService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.List;

@Service
@RequiredArgsConstructor
public class PlanServiceImpl implements PlanService {

    private final PlanRepository planRepository;

    @Override
    @Transactional
    public PlanResponse createPlan(PlanCreateRequest request) {
        if (planRepository.existsByPlanNameIgnoreCase(request.getPlanName().trim())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Plan name already exists");
        }

        PlanEntity plan = new PlanEntity();
        plan.setPlanName(request.getPlanName().trim());
        plan.setPrice(request.getPrice());
        plan.setDurationInDays(request.getDurationInDays());
        plan.setFeatures(new ArrayList<>(request.getFeatures()));
        plan.setActive(true);

        plan.setUserLimit(request.getUserLimit());
        plan.setContactLimit(request.getContactLimit());
        plan.setTagLimit(request.getTagLimit());
        plan.setBotFlowLimit(request.getBotFlowLimit());
        plan.setBotReplyLimit(request.getBotReplyLimit());
        plan.setMessageLimit(request.getMessageLimit());
        plan.setCampaignLimit(request.getCampaignLimit());
        plan.setTemplateLimit(request.getTemplateLimit());

        return PlanResponse.from(planRepository.save(plan));
    }

    @Override
    @Transactional
    public PlanResponse updatePlan(Long id, PlanUpdateRequest request) {
        PlanEntity plan = findPlan(id);

        if (request.getPlanName() != null && !request.getPlanName().equalsIgnoreCase(plan.getPlanName())) {
            if (planRepository.existsByPlanNameIgnoreCase(request.getPlanName())) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Plan name already exists");
            }
            plan.setPlanName(request.getPlanName().trim());
        }
        if (request.getPrice() != null) {
            plan.setPrice(request.getPrice());
        }
        if (request.getDurationInDays() != null) {
            plan.setDurationInDays(request.getDurationInDays());
        }
        if (request.getFeatures() != null) {
            plan.setFeatures(new ArrayList<>(request.getFeatures()));
        }
        if (request.getActive() != null) {
            plan.setActive(request.getActive());
        }

        if (request.getUserLimit() != null) {
            plan.setUserLimit(request.getUserLimit());
        }
        if (request.getContactLimit() != null) {
            plan.setContactLimit(request.getContactLimit());
        }
        if (request.getTagLimit() != null) {
            plan.setTagLimit(request.getTagLimit());
        }
        if (request.getBotFlowLimit() != null) {
            plan.setBotFlowLimit(request.getBotFlowLimit());
        }
        if (request.getBotReplyLimit() != null) {
            plan.setBotReplyLimit(request.getBotReplyLimit());
        }
        if (request.getMessageLimit() != null) {
            plan.setMessageLimit(request.getMessageLimit());
        }
        if (request.getCampaignLimit() != null) {
            plan.setCampaignLimit(request.getCampaignLimit());
        }
        if (request.getTemplateLimit() != null) {
            plan.setTemplateLimit(request.getTemplateLimit());
        }

        return PlanResponse.from(planRepository.save(plan));
    }

    @Override
    @Transactional(readOnly = true)
    public PlanResponse getPlan(Long id) {
        return PlanResponse.from(findPlan(id));
    }

    @Override
    @Transactional(readOnly = true)
    public List<PlanResponse> getAllPlans() {
        return planRepository.findAll().stream().map(PlanResponse::from).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<PlanResponse> getActivePlans() {
        return planRepository.findByActiveTrueOrderByPriceAsc().stream().map(PlanResponse::from).toList();
    }

    @Override
    @Transactional
    public void deactivatePlan(Long id) {
        PlanEntity plan = findPlan(id);
        plan.setActive(false);
        planRepository.save(plan);
    }

    private PlanEntity findPlan(Long id) {
        return planRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Plan not found"));
    }
}