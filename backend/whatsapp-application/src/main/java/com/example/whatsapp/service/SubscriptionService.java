package com.example.whatsapp.service;

import com.example.whatsapp.dto.subscriptiondto.SubscriptionResponse;

import java.util.List;

public interface SubscriptionService {

    SubscriptionResponse getSubscription(Long id);

    List<SubscriptionResponse> getCompanySubscriptions(Long companyId);

    SubscriptionResponse getActiveSubscription(Long companyId);

    SubscriptionResponse cancelSubscription(Long id);
    SubscriptionResponse activateByAdmin(Long subscriptionId);
    SubscriptionResponse assignByAdmin(Long companyId, Long planId);
    SubscriptionResponse activate(String razorpayOrderId, String razorpayPaymentId);
    SubscriptionResponse changePlanByAdmin(Long companyId, Long planId);
    SubscriptionResponse initiatePlanChange(Long companyId, Long planId);
    SubscriptionResponse getUpcomingSubscription(Long companyId);
    void expireOverdueSubscriptions();
}