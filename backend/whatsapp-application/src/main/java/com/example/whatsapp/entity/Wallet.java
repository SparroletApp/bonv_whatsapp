package com.example.whatsapp.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "wallet")
@Getter @Setter @NoArgsConstructor
public class Wallet {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "company_id", nullable = false, unique = true)
    private Long companyId;

    @Column(nullable = false, precision = 16, scale = 6)
    private BigDecimal balance = BigDecimal.ZERO;

    @Column(nullable = false, length = 3)
    private String currency = "INR";

    /** Allowed overdraft for postpaid customers. 0 = strictly prepaid. */
    @Column(name = "credit_limit", nullable = false, precision = 16, scale = 6)
    private BigDecimal creditLimit = BigDecimal.ZERO;

    @Column(name = "low_balance_threshold", nullable = false, precision = 16, scale = 6)
    private BigDecimal lowBalanceThreshold = new BigDecimal("100");

    @Column(name = "low_balance_alerted", nullable = false)
    private boolean lowBalanceAlerted = false;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    @Enumerated(EnumType.STRING)
    @Column(name = "billing_mode", nullable = false, length = 20)
    private BillingMode billingMode = BillingMode.WALLET;
}

