package com.example.whatsapp.controller;

import com.example.whatsapp.dto.paymentdto.PaymentOrderResponse;
import com.example.whatsapp.dto.paymentdto.PaymentVerifyRequest;
import com.example.whatsapp.dto.subscriptiondto.SubscriptionCreateRequest;
import com.example.whatsapp.dto.subscriptiondto.SubscriptionResponse;
import com.example.whatsapp.service.PaymentService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/payments")
@RequiredArgsConstructor
public class PaymentController {

    private final PaymentService paymentService;

    @PostMapping("/subscriptions/order")
    public ResponseEntity<PaymentOrderResponse> createOrder(@Valid @RequestBody SubscriptionCreateRequest request) {
        return ResponseEntity.ok(paymentService.createOrder(request));
    }

    @PostMapping("/subscriptions/verify")
    public ResponseEntity<SubscriptionResponse> verifyPayment(@Valid @RequestBody PaymentVerifyRequest request) {
        return ResponseEntity.ok(paymentService.verifyPayment(request));
    }

    @PostMapping("/webhook")
    public ResponseEntity<String> webhook(@RequestBody String payload,
                                          @RequestHeader("X-Razorpay-Signature") String signature) {
        paymentService.handleWebhook(payload, signature);
        return ResponseEntity.ok("ok");
    }
}
