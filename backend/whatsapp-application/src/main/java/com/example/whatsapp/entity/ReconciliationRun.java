package com.example.whatsapp.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

@Entity
@Table(name = "reconciliation_run")
@Getter @Setter @NoArgsConstructor
public class ReconciliationRun {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "period_start", nullable = false)
    private LocalDate periodStart;

    @Column(name = "period_end", nullable = false)
    private LocalDate periodEnd;

    @Column(name = "waba_id", nullable = false, length = 40)
    private String wabaId;

    @Column(length = 3)
    private String currency;

    @Column(name = "meta_cost", precision = 16, scale = 6)
    private BigDecimal metaCost;

    @Column(name = "our_cost", precision = 16, scale = 6)
    private BigDecimal ourCost;

    @Column(name = "meta_volume")
    private Long metaVolume;

    @Column(name = "our_volume")
    private Long ourVolume;

    @Column(name = "cost_difference", precision = 16, scale = 6)
    private BigDecimal costDifference;

    @Column(name = "volume_difference")
    private Long volumeDifference;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private BillingEnums.ReconStatus status;

    @Column(name = "raw_response", columnDefinition = "TEXT")
    private String rawResponse;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();
}
