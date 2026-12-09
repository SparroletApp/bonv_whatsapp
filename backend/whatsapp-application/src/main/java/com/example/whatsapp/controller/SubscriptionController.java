
package com.example.whatsapp.controller;

import com.example.whatsapp.dto.subscriptiondto.AdminAssignPlanRequest;
import com.example.whatsapp.dto.subscriptiondto.SubscriptionResponse;
import com.example.whatsapp.service.SubscriptionService;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/subscriptions")
@RequiredArgsConstructor
public class SubscriptionController {

    private final SubscriptionService subscriptionService;

    @GetMapping("/{id}")
    public ResponseEntity<SubscriptionResponse> getSubscription(
            @PathVariable Long id) {

        return ResponseEntity.ok(
                subscriptionService.getSubscription(id)
        );
    }

    @GetMapping("/company/{companyId}")
    public ResponseEntity<List<SubscriptionResponse>> getCompanySubscriptions(
            @PathVariable Long companyId) {

        return ResponseEntity.ok(
                subscriptionService.getCompanySubscriptions(companyId)
        );
    }

    @GetMapping("/company/{companyId}/active")
    public ResponseEntity<SubscriptionResponse> getActiveSubscription(
            @PathVariable Long companyId) {

        return ResponseEntity.ok(
                subscriptionService.getActiveSubscription(companyId)
        );
    }

    @PostMapping("/{id}/cancel")
    public ResponseEntity<SubscriptionResponse> cancelSubscription(
            @PathVariable Long id) {

        return ResponseEntity.ok(
                subscriptionService.cancelSubscription(id)
        );
    }

    @PostMapping("/{id}/admin-activate")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<SubscriptionResponse> activateByAdmin(
            @PathVariable Long id) {

        return ResponseEntity.ok(
                subscriptionService.activateByAdmin(id)
        );
    }

    @PostMapping("/company/{companyId}/admin-assign")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<SubscriptionResponse> assignByAdmin(
            @PathVariable Long companyId,
            @RequestBody @Valid AdminAssignPlanRequest request) {

        return ResponseEntity.ok(
                subscriptionService.assignByAdmin(companyId, request.planId())
        );
    }
}
