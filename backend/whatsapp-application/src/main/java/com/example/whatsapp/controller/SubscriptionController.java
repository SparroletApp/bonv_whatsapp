
package com.example.whatsapp.controller;

import com.example.whatsapp.dto.subscriptiondto.SubscriptionResponse;
import com.example.whatsapp.service.SubscriptionService;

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

    // ------------------------------------------
    // GET SUBSCRIPTION BY ID
    // ------------------------------------------

    @GetMapping("/{id}")
    public ResponseEntity<SubscriptionResponse> getSubscription(
            @PathVariable Long id) {

        return ResponseEntity.ok(
                subscriptionService.getSubscription(id)
        );
    }

    // ------------------------------------------
    // GET ALL COMPANY SUBSCRIPTIONS
    // ------------------------------------------

    @GetMapping("/company/{companyId}")
    public ResponseEntity<List<SubscriptionResponse>> getCompanySubscriptions(
            @PathVariable Long companyId) {

        return ResponseEntity.ok(
                subscriptionService.getCompanySubscriptions(companyId)
        );
    }

    // ------------------------------------------
    // GET ACTIVE SUBSCRIPTION
    // ------------------------------------------

    @GetMapping("/company/{companyId}/active")
    public ResponseEntity<SubscriptionResponse> getActiveSubscription(
            @PathVariable Long companyId) {

        return ResponseEntity.ok(
                subscriptionService.getActiveSubscription(companyId)
        );
    }

    // ------------------------------------------
    // CANCEL SUBSCRIPTION
    // ------------------------------------------

    @PostMapping("/{id}/cancel")
    public ResponseEntity<SubscriptionResponse> cancelSubscription(
            @PathVariable Long id) {

        return ResponseEntity.ok(
                subscriptionService.cancelSubscription(id)
        );
    }

    // ------------------------------------------
    // ADMIN ACTIVATE WITHOUT PAYMENT
    // ------------------------------------------

    @PostMapping("/{id}/admin-activate")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<SubscriptionResponse> activateByAdmin(
            @PathVariable Long id) {

        return ResponseEntity.ok(
                subscriptionService.activateByAdmin(id)
        );
    }
}
