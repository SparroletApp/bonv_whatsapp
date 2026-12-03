package com.example.whatsapp.controller;

import com.example.whatsapp.entity.PaymentOrder;
import com.example.whatsapp.repository.PaymentOrderRepository;

import com.example.whatsapp.service.CompanyAccess;
import com.example.whatsapp.service.PaymentService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

@RestController
@RequestMapping("/api/payments")
@RequiredArgsConstructor
public class PaymentController {

    private final PaymentService payments;
    private final PaymentOrderRepository orders;
    private final CompanyAccess access;

    public record CreateOrderRequest(Long companyId, BigDecimal amount) {}
    public record VerifyRequest(Long companyId, String razorpayOrderId,
                                String razorpayPaymentId, String razorpaySignature) {}
    public record OrderDto(Long id, String razorpayOrderId, String razorpayPaymentId,
                           BigDecimal amount, BigDecimal gstAmount, BigDecimal totalAmount,
                           String currency, String status, String failureReason,
                           Instant createdAt, Instant paidAt) {}

    @PostMapping("/create-order")
    public PaymentService.OrderResponse create(@RequestBody CreateOrderRequest request) {
        if (request == null || request.companyId() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Company ID is required");
        }
        access.assertMember(request.companyId());
        return payments.createOrder(request.companyId(), request.amount());
    }

    @PostMapping("/verify")
    public OrderDto verify(@RequestBody VerifyRequest request) {
        if (request == null || request.companyId() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Company ID is required");
        }
        access.assertMember(request.companyId());
        return map(payments.verify(request.companyId(), request.razorpayOrderId(),
                request.razorpayPaymentId(), request.razorpaySignature()));
    }

    @GetMapping("/history")
    public List<OrderDto> history(@RequestParam Long companyId) {
        if (companyId == null || companyId <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid company ID");
        }
        access.assertMember(companyId);
        return orders.findByCompanyIdOrderByCreatedAtDesc(companyId).stream().map(this::map).toList();
    }

    /** Called by Razorpay. Must be permitAll + CSRF-exempt in SecurityConfig. Auth is the HMAC signature. */
    @PostMapping("/webhook")
    public String webhook(@RequestBody String rawBody,
                          @RequestHeader(value = "X-Razorpay-Signature", required = false) String signature) {
        payments.handleWebhook(rawBody, signature);
        return "ok";
    }

    private OrderDto map(PaymentOrder o) {
        return new OrderDto(o.getId(), o.getRazorpayOrderId(), o.getRazorpayPaymentId(),
                o.getAmount(), o.getGstAmount(), o.getTotalAmount(), o.getCurrency(),
                o.getStatus() != null ? o.getStatus().name() : null,
                o.getFailureReason(), o.getCreatedAt(), o.getPaidAt());
    }
}