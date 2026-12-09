package com.example.whatsapp.controller;

import com.example.whatsapp.dto.featuredto.*;
import com.example.whatsapp.service.FeaturesService;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/features")
@RequiredArgsConstructor
public class FeaturesController {

    private final FeaturesService featuresService;

    @PostMapping("/get")
    public ResponseEntity<FeaturesResponse> getFeatures(
            @RequestBody @Valid CompanyFeatureRequest request
    ) {
        return ResponseEntity.ok(
                featuresService.getFeatures(request.getCompanyId())
        );
    }

    @PostMapping("/create")
    public ResponseEntity<FeaturesResponse> createFeatures(
            @RequestBody @Valid CompanyFeatureRequest request
    ) {
        return ResponseEntity.ok(
                featuresService.createFeatures(request.getCompanyId())
        );
    }

    // Assign a plan to a company: copies the plan's limits into the company's features
    @PostMapping("/assign-plan")
    public ResponseEntity<FeaturesResponse> assignPlan(
            @RequestBody @Valid AssignPlanRequest request
    ) {
        return ResponseEntity.ok(
                featuresService.assignPlan(
                        request.getCompanyId(),
                        request.getPlanId()
                )
        );
    }

    @PutMapping("/limits")
    public ResponseEntity<FeaturesResponse> updateLimits(
            @RequestBody @Valid FeaturesUpdateRequest request
    ) {
        return ResponseEntity.ok(
                featuresService.updateLimits(
                        request.getCompanyId(),
                        request
                )
        );
    }

    @PutMapping("/usage")
    public ResponseEntity<FeaturesResponse> updateUsage(
            @RequestBody @Valid FeatureUsageUpdateRequest request
    ) {
        return ResponseEntity.ok(
                featuresService.updateUsage(
                        request.getCompanyId(),
                        request
                )
        );
    }

    @DeleteMapping("/delete")
    public ResponseEntity<String> deleteFeatures(
            @RequestBody @Valid CompanyFeatureRequest request
    ) {
        featuresService.deleteFeatures(request.getCompanyId());

        return ResponseEntity.ok("Features deleted successfully");
    }

    @PostMapping("/check")
    public ResponseEntity<FeatureCheckResponse> checkFeature(
            @RequestBody @Valid FeatureCheckRequest request
    ) {
        return ResponseEntity.ok(
                featuresService.checkFeature(
                        request.getCompanyId(),
                        request.getFeature()
                )
        );
    }
}