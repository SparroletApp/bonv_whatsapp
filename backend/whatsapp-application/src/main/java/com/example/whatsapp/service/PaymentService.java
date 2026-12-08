package com.example.whatsapp.service;

import com.example.whatsapp.dto.paymentdto.PaymentOrderResponse;
import com.example.whatsapp.dto.paymentdto.PaymentVerifyRequest;
import com.example.whatsapp.dto.subscriptiondto.SubscriptionCreateRequest;
import com.example.whatsapp.dto.subscriptiondto.SubscriptionResponse;

public interface PaymentService {

    PaymentOrderResponse createOrder(SubscriptionCreateRequest request);

    SubscriptionResponse verifyPayment(PaymentVerifyRequest request);

    void handleWebhook(String payload, String signature);
}
