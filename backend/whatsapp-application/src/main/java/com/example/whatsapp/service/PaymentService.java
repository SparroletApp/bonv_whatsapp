
package com.example.whatsapp.service;

import com.example.whatsapp.entity.BillingEnums;
import com.example.whatsapp.entity.PaymentOrder;
import com.example.whatsapp.repository.PaymentOrderRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.server.ResponseStatusException;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Map;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class PaymentService {

    private static final BigDecimal MIN =
            new BigDecimal("100.00");

    private static final BigDecimal MAX =
            new BigDecimal("500000.00");

    private static final BigDecimal GST_RATE =
            new BigDecimal("0.18");

    private final PaymentOrderRepository orders;
    private final WalletService wallets;
    private final ObjectMapper mapper;

    private final RestClient http =
            RestClient.create("https://api.razorpay.com");

    @Value("${razorpay.key-id:}")
    private String keyId;

    @Value("${razorpay.key-secret:}")
    private String keySecret;

    @Value("${razorpay.webhook-secret:}")
    private String webhookSecret;

    @Value("${billing.wallet-currency:INR}")
    private String currency;

    public record OrderResponse(
            String keyId,
            String orderId,
            long amountPaise,
            String currency
    ) {}

    public OrderResponse createOrder(
            Long companyId,
            BigDecimal requestedAmount
    ) {

        validateApiConfiguration();

        if (companyId == null || companyId <= 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Invalid company ID"
            );
        }

        if (requestedAmount == null) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Amount is required"
            );
        }

        BigDecimal walletAmount;

        try {
            walletAmount = requestedAmount.setScale(
                    2,
                    RoundingMode.UNNECESSARY
            );
        } catch (ArithmeticException ex) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Amount cannot have more than 2 decimal places"
            );
        }

        if (walletAmount.compareTo(MIN) < 0 ||
                walletAmount.compareTo(MAX) > 0) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Wallet recharge amount must be between "
                            + MIN + " and " + MAX
            );
        }

        BigDecimal gstAmount = walletAmount
                .multiply(GST_RATE)
                .setScale(2, RoundingMode.HALF_UP);

        BigDecimal totalAmount = walletAmount
                .add(gstAmount)
                .setScale(2, RoundingMode.HALF_UP);

        long totalAmountPaise;

        try {
            totalAmountPaise = totalAmount
                    .movePointRight(2)
                    .longValueExact();
        } catch (ArithmeticException ex) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Invalid payment amount"
            );
        }

        String paymentCurrency = currency == null
                ? "INR"
                : currency.trim().toUpperCase();

        if (!paymentCurrency.matches("[A-Z]{3}")) {
            throw new ResponseStatusException(
                    HttpStatus.INTERNAL_SERVER_ERROR,
                    "Invalid wallet currency configuration"
            );
        }

        JsonNode response;

        try {
            response = http.post()
                    .uri("/v1/orders")
                    .headers(headers ->
                            headers.setBasicAuth(keyId, keySecret))
                    .body(Map.of(
                            "amount", totalAmountPaise,
                            "currency", paymentCurrency,
                            "receipt", "w" + companyId + "-"
                                    + UUID.randomUUID()
                                    .toString()
                                    .substring(0, 8),
                            "notes", Map.of(
                                    "companyId",
                                    String.valueOf(companyId),
                                    "walletAmount",
                                    walletAmount.toPlainString(),
                                    "gstAmount",
                                    gstAmount.toPlainString()
                            )
                    ))
                    .retrieve()
                    .body(JsonNode.class);

        } catch (RestClientException ex) {

            log.error("Razorpay order creation failed", ex);

            throw new ResponseStatusException(
                    HttpStatus.BAD_GATEWAY,
                    "Unable to create Razorpay order. Please try again."
            );
        }

        String orderId = response == null
                ? null
                : response.path("id").asText(null);

        if (orderId == null || orderId.isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_GATEWAY,
                    "Razorpay did not return an order ID"
            );
        }

        PaymentOrder order = new PaymentOrder();

        order.setCompanyId(companyId);
        order.setRazorpayOrderId(orderId);
        order.setAmount(walletAmount);
        order.setGstAmount(gstAmount);
        order.setTotalAmount(totalAmount);
        order.setCurrency(paymentCurrency);
        order.setStatus(BillingEnums.PaymentStatus.CREATED);

        orders.save(order);

        return new OrderResponse(
                keyId,
                orderId,
                totalAmountPaise,
                paymentCurrency
        );
    }

    @Transactional
    public PaymentOrder verify(
            Long companyId,
            String orderId,
            String paymentId,
            String signature
    ) {

        validateApiConfiguration();

        if (companyId == null || companyId <= 0 ||
                isBlank(orderId) ||
                isBlank(paymentId) ||
                isBlank(signature)) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Company ID, order ID, payment ID and signature are required"
            );
        }

        PaymentOrder order = orders
                .findByRazorpayOrderIdForUpdate(orderId)
                .orElseThrow(() ->
                        new ResponseStatusException(
                                HttpStatus.NOT_FOUND,
                                "Payment order not found"
                        )
                );

        if (!order.getCompanyId().equals(companyId)) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Order belongs to another company"
            );
        }

        String expectedSignature = hmac(
                orderId + "|" + paymentId,
                keySecret
        );

        if (!safeEquals(expectedSignature, signature)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Invalid payment signature"
            );
        }

        if (order.getStatus() == BillingEnums.PaymentStatus.PAID) {
            if (paymentId.equals(order.getRazorpayPaymentId())) {
                return order;
            }

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "This order has already been paid with another payment"
            );
        }

        JsonNode payment = fetchPayment(paymentId);

        if (!orderId.equals(payment.path("order_id").asText())) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Payment does not belong to this order"
            );
        }

        validatePaymentAmountAndCurrency(payment, order);

        String paymentStatus = payment.path("status").asText("");

        if (!"captured".equalsIgnoreCase(paymentStatus)) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Payment is not captured. Current status: "
                            + paymentStatus
            );
        }

        return markPaid(order, paymentId);
    }

    @Transactional
    public void handleWebhook(
            String rawBody,
            String signature
    ) {

        if (webhookSecret == null || webhookSecret.isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "Razorpay webhook is not configured"
            );
        }

        if (isBlank(rawBody) || isBlank(signature) ||
                !safeEquals(hmac(rawBody, webhookSecret), signature)) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Invalid Razorpay webhook signature"
            );
        }

        try {
            JsonNode root = mapper.readTree(rawBody);

            String event = root.path("event").asText("");

            JsonNode payment = root.path("payload")
                    .path("payment")
                    .path("entity");

            String paymentId = payment.path("id").asText(null);
            String orderId = payment.path("order_id").asText(null);

            if ("payment.failed".equals(event)) {
                handleFailedPayment(
                        orderId,
                        paymentId,
                        payment
                );
                return;
            }

            if (!"payment.captured".equals(event)) {
                log.info("Ignoring Razorpay webhook event: {}", event);
                return;
            }

            if (isBlank(orderId) || isBlank(paymentId)) {
                log.warn(
                        "Razorpay captured webhook missing payment/order ID"
                );
                return;
            }

            PaymentOrder order = orders
                    .findByRazorpayOrderIdForUpdate(orderId)
                    .orElse(null);

            if (order == null) {
                log.warn(
                        "Webhook received for unknown order {}",
                        orderId
                );
                return;
            }

            validatePaymentAmountAndCurrency(payment, order);

            String status = payment.path("status").asText("");

            if (!"captured".equalsIgnoreCase(status)) {
                log.warn(
                        "Payment {} is not captured. Status: {}",
                        paymentId,
                        status
                );
                return;
            }

            markPaid(order, paymentId);

        } catch (ResponseStatusException ex) {
            throw ex;

        } catch (Exception ex) {

            log.error("Razorpay webhook processing failed", ex);

            throw new ResponseStatusException(
                    HttpStatus.INTERNAL_SERVER_ERROR,
                    "Webhook processing failed"
            );
        }
    }

    private void handleFailedPayment(
            String orderId,
            String paymentId,
            JsonNode payment
    ) {

        if (isBlank(orderId)) {
            log.warn(
                    "Failed payment webhook does not contain an order ID"
            );
            return;
        }

        PaymentOrder order = orders
                .findByRazorpayOrderIdForUpdate(orderId)
                .orElse(null);

        if (order == null) {
            log.warn(
                    "Failed payment for unknown order {}",
                    orderId
            );
            return;
        }
        if (order.getStatus() == BillingEnums.PaymentStatus.PAID) {
            return;
        }

        String reason = payment.path("error_description").asText("");

        if (isBlank(reason)) {
            reason = payment.path("error_reason").asText("");
        }

        if (isBlank(reason)) {
            reason = "Payment failed";
        }

        order.setStatus(BillingEnums.PaymentStatus.FAILED);
        order.setFailureReason(truncate(reason, 255));

        orders.save(order);

        log.warn(
                "Razorpay payment failed. Order: {}, Payment: {}, Reason: {}",
                orderId,
                paymentId,
                reason
        );
    }

    private PaymentOrder markPaid(
            PaymentOrder order,
            String paymentId
    ) {

        if (order.getStatus() == BillingEnums.PaymentStatus.PAID) {
            return order;
        }

        if (!wallets.hasWallet(order.getCompanyId())) {
            wallets.createWallet(
                    order.getCompanyId(),
                    order.getCurrency()
            );
        }

        wallets.credit(
                order.getCompanyId(),
                order.getAmount(),
                BillingEnums.TxnType.TOPUP,
                "PAY:" + paymentId,
                "Razorpay wallet top-up " + paymentId
        );

        order.setRazorpayPaymentId(paymentId);
        order.setStatus(BillingEnums.PaymentStatus.PAID);
        order.setFailureReason(null);
        order.setPaidAt(Instant.now());

        return orders.save(order);
    }

    private JsonNode fetchPayment(String paymentId) {

        try {
            JsonNode response = http.get()
                    .uri("/v1/payments/{id}", paymentId)
                    .headers(headers ->
                            headers.setBasicAuth(keyId, keySecret))
                    .retrieve()
                    .body(JsonNode.class);

            if (response == null) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_GATEWAY,
                        "Empty response from Razorpay"
                );
            }

            return response;

        } catch (RestClientException ex) {

            log.error(
                    "Unable to fetch Razorpay payment {}",
                    paymentId,
                    ex
            );

            throw new ResponseStatusException(
                    HttpStatus.BAD_GATEWAY,
                    "Unable to verify payment with Razorpay"
            );
        }
    }

    /**
     * Razorpay amount is in paise.
     * Compare it with totalAmount (wallet amount + GST).
     */
    private void validatePaymentAmountAndCurrency(
            JsonNode payment,
            PaymentOrder order
    ) {

        long paidAmount = payment.path("amount").asLong(-1);

        long expectedAmount;

        try {
            expectedAmount = order.getTotalAmount()
                    .movePointRight(2)
                    .longValueExact();
        } catch (Exception ex) {
            throw new ResponseStatusException(
                    HttpStatus.INTERNAL_SERVER_ERROR,
                    "Invalid total amount stored for payment order"
            );
        }

        String paidCurrency = payment.path("currency").asText("");

        if (paidAmount != expectedAmount) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Payment amount mismatch"
            );
        }

        if (order.getCurrency() == null ||
                !order.getCurrency().equalsIgnoreCase(paidCurrency)) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Payment currency mismatch"
            );
        }
    }

    private void validateApiConfiguration() {

        if (keyId == null || keyId.isBlank() ||
                keySecret == null || keySecret.isBlank()) {

            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "Razorpay payments are not configured"
            );
        }
    }

    private static String hmac(
            String data,
            String secret
    ) {

        try {
            Mac mac = Mac.getInstance("HmacSHA256");

            mac.init(new SecretKeySpec(
                    secret.getBytes(StandardCharsets.UTF_8),
                    "HmacSHA256"
            ));

            return HexFormat.of().formatHex(
                    mac.doFinal(data.getBytes(StandardCharsets.UTF_8))
            );

        } catch (Exception ex) {

            throw new IllegalStateException(
                    "Unable to generate HMAC signature",
                    ex
            );
        }
    }

    private static boolean safeEquals(
            String expected,
            String actual
    ) {

        return expected != null &&
                actual != null &&
                MessageDigest.isEqual(
                        expected.getBytes(StandardCharsets.UTF_8),
                        actual.getBytes(StandardCharsets.UTF_8)
                );
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    private static String truncate(
            String value,
            int maxLength
    ) {
        if (value == null || value.length() <= maxLength) {
            return value;
        }

        return value.substring(0, maxLength);
    }
}
