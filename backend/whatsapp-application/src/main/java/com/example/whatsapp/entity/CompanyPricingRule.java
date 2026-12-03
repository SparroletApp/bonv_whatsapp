package com.example.whatsapp.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;


@Entity
@Table(name = "company_pricing_rule")
@Getter @Setter @NoArgsConstructor
public class CompanyPricingRule {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "company_id")
    private Long companyId;

    @Enumerated(EnumType.STRING)
    @Column(length = 40)
    private BillingEnums.MessageCategory category;

    @Enumerated(EnumType.STRING)
    @Column(name = "markup_type", nullable = false, length = 10)
    private BillingEnums.MarkupType markupType;

    @Column(name = "markup_value", nullable = false, precision = 12, scale = 4)
    private BigDecimal markupValue;

    @Column(nullable = false)
    private boolean active = true;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    @PreUpdate
    void touch() { this.updatedAt = Instant.now(); }
}
