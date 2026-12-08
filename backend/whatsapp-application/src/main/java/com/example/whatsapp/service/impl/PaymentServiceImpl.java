package com.example.whatsapp.service.impl;

import com.example.whatsapp.dto.paymentdto.PaymentOrderResponse;
import com.example.whatsapp.dto.paymentdto.PaymentVerifyRequest;
import com.example.whatsapp.dto.subscriptiondto.SubscriptionCreateRequest;
import com.example.whatsapp.dto.subscriptiondto.SubscriptionResponse;
import com.example.whatsapp.entity.Company;
import com.example.whatsapp.entity.PlanEntity;
import com.example.whatsapp.entity.SubscriptionEntity;
import com.example.whatsapp.repository.CompanyRepository;
import com.example.whatsapp.repository.PlanRepository;
import com.example.whatsapp.repository.SubscriptionRepository;
import com.example.whatsapp.service.PaymentService;
import com.example.whatsapp.service.SubscriptionService;
import com.razorpay.Order;
import com.razorpay.RazorpayClient;
import com.razorpay.RazorpayException;
import com.razorpay.Utils;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.json.JSONObject;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.math.RoundingMode;

@Slf4j
@Service
@RequiredArgsConstructor
public class PaymentServiceImpl implements PaymentService {

    private final CompanyRepository companyRepository;
    private final PlanRepository planRepository;
    private final SubscriptionRepository subscriptionRepository;
    private final SubscriptionService subscriptionService;

    @Value("${razorpay.key-id:}")
    private String keyId;

    @Value("${razorpay.key-secret:}")
    private String keySecret;

    @Value("${razorpay.webhook-secret:}")
    private String webhookSecret;

    @Value("${billing.wallet-currency:INR}")
    private String defaultCurrency;

    @Override
    @Transactional
    public PaymentOrderResponse createOrder(SubscriptionCreateRequest request) {
        Company company = companyRepository.findById(request.getCompanyId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Company not found"));
        PlanEntity plan = planRepository.findById(request.getPlanId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Plan not found"));

        if (!Boolean.TRUE.equals(plan.getActive())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Plan is not available");
        }

        String currency = company.getBillingCurrency() != null && !company.getBillingCurrency().isBlank()
                ? company.getBillingCurrency()
                : defaultCurrency;
        long amount = toSubunits(plan.getPrice());

        try {
            JSONObject notes = new JSONObject();
            notes.put("companyId", company.getId());
            notes.put("planId", plan.getId());

            JSONObject options = new JSONObject();
            options.put("amount", amount);
            options.put("currency", currency);
            options.put("receipt", "sub_" + company.getId() + "_" + System.currentTimeMillis());
            options.put("notes", notes);

            Order order = client().orders.create(options);
            String orderId = order.get("id");

            SubscriptionEntity subscription = subscriptionRepository.save(
                    SubscriptionEntity.pending(company, plan, currency, orderId));

            return PaymentOrderResponse.builder()
                    .subscriptionId(subscription.getId())
                    .razorpayOrderId(orderId)
                    .amount(amount)
                    .currency(currency)
                    .razorpayKeyId(keyId)
                    .planName(plan.getPlanName())
                    .build();
        } catch (RazorpayException e) {
            log.error("Razorpay order creation failed", e);
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Could not create payment order");
        }
    }

    @Override
    @Transactional
    public SubscriptionResponse verifyPayment(PaymentVerifyRequest request) {
        boolean valid;
        try {
            JSONObject attributes = new JSONObject();
            attributes.put("razorpay_order_id", request.getRazorpayOrderId());
            attributes.put("razorpay_payment_id", request.getRazorpayPaymentId());
            attributes.put("razorpay_signature", request.getRazorpaySignature());
            valid = Utils.verifyPaymentSignature(attributes, requireSecret(keySecret, "razorpay.key-secret"));
        } catch (RazorpayException e) {
            valid = false;
        }

        if (!valid) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid payment signature");
        }

        return subscriptionService.activate(request.getRazorpayOrderId(), request.getRazorpayPaymentId());
    }

    @Override
    @Transactional
    public void handleWebhook(String payload, String signature) {
        boolean valid;
        try {
            valid = Utils.verifyWebhookSignature(
                    payload, signature, requireSecret(webhookSecret, "razorpay.webhook-secret"));
        } catch (RazorpayException e) {
            valid = false;
        }
        if (!valid) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid webhook signature");
        }

        JSONObject body = new JSONObject(payload);
        String event = body.optString("event");

        // Both events carry payload.payment.entity
        if (!"payment.captured".equals(event) && !"order.paid".equals(event)) {
            return;
        }

        JSONObject payment = body.getJSONObject("payload")
                .getJSONObject("payment")
                .getJSONObject("entity");
        String orderId = payment.optString("order_id");
        String paymentId = payment.optString("id");

        try {
            subscriptionService.activate(orderId, paymentId);
        } catch (ResponseStatusException e) {
            // Unknown order or cancelled subscription: acknowledge so Razorpay stops retrying
            log.warn("Webhook for order {} not applied: {}", orderId, e.getReason());
        }
    }

    private RazorpayClient client() throws RazorpayException {
        if (keyId == null || keyId.isBlank() || keySecret == null || keySecret.isBlank()) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Razorpay is not configured");
        }
        return new RazorpayClient(keyId, keySecret);
    }

    private String requireSecret(String value, String name) {
        if (value == null || value.isBlank()) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, name + " is not configured");
        }
        return value;
    }

    // 499.00 -> 49900 (paise)
    private long toSubunits(BigDecimal price) {
        return price.multiply(BigDecimal.valueOf(100)).setScale(0, RoundingMode.HALF_UP).longValueExact();
    }
}
