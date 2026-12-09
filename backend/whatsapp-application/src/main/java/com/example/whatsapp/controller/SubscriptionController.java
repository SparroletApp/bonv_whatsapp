package com.example.whatsapp.controller;

import com.example.whatsapp.dto.subscriptiondto.AdminAssignPlanRequest;
import com.example.whatsapp.dto.subscriptiondto.ChangePlanRequest;
import com.example.whatsapp.dto.subscriptiondto.SubscriptionResponse;
import com.example.whatsapp.service.SubscriptionService;

import jakarta.validation.Valid;

import lombok.RequiredArgsConstructor;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/subscriptions")
@RequiredArgsConstructor
public class SubscriptionController {

    private final SubscriptionService subscriptionService;

    // ------------------------------------------------------------------
    // Read
    // ------------------------------------------------------------------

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

    /** The queued plan that starts after the current one ends (downgrade / renew). */
    @GetMapping("/company/{companyId}/upcoming")
    public ResponseEntity<SubscriptionResponse> getUpcomingSubscription(
            @PathVariable Long companyId) {

        return ResponseEntity.ok(
                subscriptionService.getUpcomingSubscription(companyId)
        );
    }

    // ------------------------------------------------------------------
    // User flow (payment required)
    // ------------------------------------------------------------------

    /**
     * Step 1: creates a PENDING subscription for the chosen plan.
     * After payment, SubscriptionService.activate(orderId, paymentId) decides:
     * upgrade -> ACTIVE now, downgrade / renew -> UPCOMING.
     */
    @PostMapping("/company/{companyId}/change")
    public ResponseEntity<SubscriptionResponse> initiatePlanChange(
            @PathVariable Long companyId,
            @RequestBody @Valid ChangePlanRequest request) {

        return ResponseEntity.ok(
                subscriptionService.initiatePlanChange(
                        companyId,
                        request.planId()
                )
        );
    }

    @PostMapping("/{id}/cancel")
    public ResponseEntity<SubscriptionResponse> cancelSubscription(
            @PathVariable Long id) {

        return ResponseEntity.ok(
                subscriptionService.cancelSubscription(id)
        );
    }

    // ------------------------------------------------------------------
    // Admin flow (no payment)
    // ------------------------------------------------------------------

    @PostMapping("/{id}/admin-activate")
    public ResponseEntity<SubscriptionResponse> activateByAdmin(
            @PathVariable Long id) {

        return ResponseEntity.ok(
                subscriptionService.activateByAdmin(id)
        );
    }

    /** Kept for backward compatibility. Same behaviour as admin-change. */
    @PostMapping("/company/{companyId}/admin-assign")
    public ResponseEntity<SubscriptionResponse> assignByAdmin(
            @PathVariable Long companyId,
            @RequestBody @Valid AdminAssignPlanRequest request) {

        return ResponseEntity.ok(
                subscriptionService.assignByAdmin(
                        companyId,
                        request.planId()
                )
        );
    }


    @PostMapping("/company/{companyId}/admin-change")
    public ResponseEntity<SubscriptionResponse> changePlanByAdmin(
            @PathVariable Long companyId,
            @RequestBody @Valid ChangePlanRequest request) {

        return ResponseEntity.ok(
                subscriptionService.changePlanByAdmin(
                        companyId,
                        request.planId()
                )
        );
    }
}