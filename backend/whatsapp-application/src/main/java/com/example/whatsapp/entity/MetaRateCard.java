package com.example.whatsapp.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

@Entity
@Table(name = "meta_rate_card",
        uniqueConstraints = @UniqueConstraint(columnNames = {"market", "category", "currency", "effective_from"}))
@Getter @Setter @NoArgsConstructor
public class MetaRateCard {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 60)
    private String market;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 40)
    private BillingEnums.MessageCategory category;

    @Column(nullable = false, length = 3)
    private String currency;

    @Column(nullable = false, precision = 14, scale = 6)
    private BigDecimal rate;

    @Column(name = "effective_from", nullable = false)
    private LocalDate effectiveFrom;

    /** null = still current. */
    @Column(name = "effective_to")
    private LocalDate effectiveTo;

    @Column(name = "source_file", length = 200)
    private String sourceFile;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();
}
