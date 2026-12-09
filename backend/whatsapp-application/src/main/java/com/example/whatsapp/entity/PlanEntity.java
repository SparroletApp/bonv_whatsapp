package com.example.whatsapp.entity;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "plans")
@Getter
@Setter
public class PlanEntity extends BaseEntity {

    @Column(name = "plan_name", nullable = false, unique = true, length = 100)
    private String planName;

    @Column(name = "price", nullable = false, precision = 10, scale = 2)
    private BigDecimal price;

    @Column(name = "duration_in_days", nullable = false)
    private Integer durationInDays;

    // Display text shown on the pricing page (e.g. "Priority support")
    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "plan_features", joinColumns = @JoinColumn(name = "plan_id"))
    @Column(name = "feature", length = 255)
    private List<String> features = new ArrayList<>();

    @Column(name = "active", nullable = false)
    private Boolean active = true;


    @Column(name = "user_limit", nullable = false)
    private Integer userLimit = 1;

    @Column(name = "contact_limit", nullable = false)
    private Integer contactLimit = 1000;

    @Column(name = "tag_limit", nullable = false)
    private Integer tagLimit = 20;

    @Column(name = "bot_flow_limit", nullable = false)
    private Integer botFlowLimit = 5;

    @Column(name = "bot_reply_limit", nullable = false)
    private Integer botReplyLimit = 1000;

    @Column(name = "message_limit", nullable = false)
    private Integer messageLimit = 10000;

    @Column(name = "campaign_limit", nullable = false)
    private Integer campaignLimit = 10;

    @Column(name = "template_limit", nullable = false)
    private Integer templateLimit = 10;
}