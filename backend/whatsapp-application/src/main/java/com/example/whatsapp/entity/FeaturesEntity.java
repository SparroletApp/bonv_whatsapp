package com.example.whatsapp.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

@Entity
@Table(
        name = "company_features",
        uniqueConstraints = {
                @UniqueConstraint(columnNames = {"company_id"})
        }
)
@Getter
@Setter
public class FeaturesEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "company_id", nullable = false, unique = true)
    private Company company;

    // The plan these limits were copied from (null = no plan assigned yet)
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "plan_id")
    private PlanEntity plan;

    // -1 = Unlimited

    // Users
    @Column(nullable = false)
    private Integer userLimit = 1;

    @Column(nullable = false)
    private Integer userCount = 0;

    // Contacts
    @Column(nullable = false)
    private Integer contactLimit = 1000;

    @Column(nullable = false)
    private Integer contactCount = 0;

    // Tags
    @Column(nullable = false)
    private Integer tagLimit = 20;

    @Column(nullable = false)
    private Integer tagCount = 0;

    // Bot Flows
    @Column(nullable = false)
    private Integer botFlowLimit = 5;

    @Column(nullable = false)
    private Integer botFlowCount = 0;

    // Bot Replies
    @Column(nullable = false)
    private Integer botReplyLimit = 1000;

    @Column(nullable = false)
    private Integer botReplyCount = 0;

    // WhatsApp Messages
    @Column(nullable = false)
    private Integer messageLimit = 10000;

    @Column(nullable = false)
    private Integer messageCount = 0;

    // Campaigns
    @Column(nullable = false)
    private Integer campaignLimit = 10;

    @Column(nullable = false)
    private Integer campaignCount = 0;

    // Templates
    @Column(nullable = false)
    private Integer templateLimit = 10;

    @Column(nullable = false)
    private Integer templateCount = 0;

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

    public boolean isUnlimited(Integer limit) {
        return limit != null && limit == -1;
    }

    public boolean isAllowed(Integer count, Integer limit) {
        return isUnlimited(limit) || count < limit;
    }
}