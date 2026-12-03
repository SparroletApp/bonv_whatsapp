package com.example.whatsapp.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "message_usage")
@Getter @Setter @NoArgsConstructor
public class MessageUsage {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "company_id", nullable = false)
    private Long companyId;

    @Column(nullable = false, unique = true, length = 128)
    private String wamid;

    @Column(name = "campaign_id")
    private Long campaignId;

    @Column(name = "template_name", length = 200)
    private String templateName;

    @Column(name = "recipient_phone", length = 30)
    private String recipientPhone;

    @Column(name = "recipient_country_code", length = 2)
    private String recipientCountryCode;

    @Column(length = 60)
    private String market;

    @Enumerated(EnumType.STRING)
    @Column(length = 40)
    private BillingEnums.MessageCategory category;

    @Enumerated(EnumType.STRING)
    @Column(name = "number_mode", nullable = false, length = 10)
    private BillingEnums.NumberMode numberMode;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private BillingEnums.MessageStatus status = BillingEnums.MessageStatus.SENT;

    private Boolean billable;

    @Column(name = "meta_cost", precision = 14, scale = 6)
    private BigDecimal metaCost;

    @Column(name = "meta_currency", length = 3)
    private String metaCurrency;

    @Column(name = "fx_rate", precision = 18, scale = 8)
    private BigDecimal fxRate;

    @Column(name = "meta_cost_wallet", precision = 14, scale = 6)
    private BigDecimal metaCostWallet;

    @Column(name = "markup_amount", precision = 14, scale = 6)
    private BigDecimal markupAmount;

    @Column(name = "charged_amount", precision = 14, scale = 6)
    private BigDecimal chargedAmount;

    @Column(nullable = false)
    private boolean charged = false;

    @Column(name = "charged_at")
    private Instant chargedAt;

    @Column(name = "billing_error", length = 255)
    private String billingError;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "delivered_at")
    private Instant deliveredAt;
}

