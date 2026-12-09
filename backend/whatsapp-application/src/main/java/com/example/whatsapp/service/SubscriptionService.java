package com.example.whatsapp.service;

import com.example.whatsapp.dto.subscriptiondto.SubscriptionResponse;

import java.util.List;

public interface SubscriptionService {

    SubscriptionResponse getSubscription(Long id);
    List<SubscriptionResponse> getCompanySubscriptions(Long companyId);
    SubscriptionResponse getActiveSubscription(Long companyId);
    SubscriptionResponse getUpcomingSubscription(Long companyId);
    SubscriptionResponse activateByAdmin(Long subscriptionId);
    SubscriptionResponse assignByAdmin(Long companyId, Long planId);
    SubscriptionResponse changePlanByAdmin(Long companyId, Long planId);
    SubscriptionResponse initiatePlanChange(Long companyId, Long planId);
    SubscriptionResponse activate(
            String razorpayOrderId,
            String razorpayPaymentId
    );

    SubscriptionResponse cancelSubscription(Long id);
    void expireOverdueSubscriptions();
}