package com.example.whatsapp.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "wallet_transaction")
@Getter @Setter @NoArgsConstructor
public class WalletTransaction {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "wallet_id", nullable = false)
    private Long walletId;

    @Column(name = "company_id", nullable = false)
    private Long companyId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private BillingEnums.TxnType type;

    /** Always positive. The direction comes from {@link #type}. */
    @Column(nullable = false, precision = 16, scale = 6)
    private BigDecimal amount;

    @Column(name = "balance_after", nullable = false, precision = 16, scale = 6)
    private BigDecimal balanceAfter;

    /** Idempotency key: MSG:&lt;wamid&gt;, PAY:&lt;razorpayPaymentId&gt;, REFUND:&lt;id&gt; ... */
    @Column(nullable = false, unique = true, length = 160)
    private String reference;

    @Column(length = 255)
    private String description;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();
}

