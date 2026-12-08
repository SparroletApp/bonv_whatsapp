package com.example.whatsapp.service;

import com.example.whatsapp.dto.subscriptiondto.SubscriptionResponse;

import java.util.List;

public interface SubscriptionService {

    SubscriptionResponse getSubscription(Long id);

    List<SubscriptionResponse> getCompanySubscriptions(Long companyId);

    SubscriptionResponse getActiveSubscription(Long companyId);

    SubscriptionResponse cancelSubscription(Long id);

    // Called by the payment service once Razorpay confirms the payment
    SubscriptionResponse activate(String razorpayOrderId, String razorpayPaymentId);

    void expireOverdueSubscriptions();
}