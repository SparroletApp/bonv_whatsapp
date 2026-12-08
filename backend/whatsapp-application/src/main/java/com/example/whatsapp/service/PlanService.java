package com.example.whatsapp.service;

import com.example.whatsapp.dto.plandto.PlanCreateRequest;
import com.example.whatsapp.dto.plandto.PlanResponse;
import com.example.whatsapp.dto.plandto.PlanUpdateRequest;

import java.util.List;

public interface PlanService {

    PlanResponse createPlan(PlanCreateRequest request);

    PlanResponse updatePlan(Long id, PlanUpdateRequest request);

    PlanResponse getPlan(Long id);

    List<PlanResponse> getAllPlans();

    List<PlanResponse> getActivePlans();

    // Soft delete: marks the plan inactive (subscriptions still reference it)
    void deactivatePlan(Long id);
}