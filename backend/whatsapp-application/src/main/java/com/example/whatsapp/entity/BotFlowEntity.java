package com.example.whatsapp.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

/**
 * One bot flow = one trigger template + a visual graph (nodes/edges as JSON).
 */
@Entity
@Table(name = "bot_flows")
@Getter
@Setter
public class BotFlowEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "company_id", nullable = false)
    private Company company;

    @Column(nullable = false, length = 150)
    private String name;

    /** Template whose Quick Reply buttons start this flow. Plain column (no FK) so template sync/delete never blocks. */
    @Column(nullable = false)
    private Long templateId;

    @Column(length = 150)
    private String templateName;

    @Column(nullable = false)
    private boolean active = true;

    /** {"nodes":[...],"edges":[...]} exactly as drawn in the canvas. */
    @Column(nullable = false, columnDefinition = "TEXT")
    private String graphJson;

    @Column(nullable = false, updatable = false)
    private LocalDateTime createdAt;

    private LocalDateTime updatedAt;

    @PrePersist
    public void onCreate() {
        createdAt = LocalDateTime.now();
        updatedAt = createdAt;
    }

    @PreUpdate
    public void onUpdate() {
        updatedAt = LocalDateTime.now();
    }
}
