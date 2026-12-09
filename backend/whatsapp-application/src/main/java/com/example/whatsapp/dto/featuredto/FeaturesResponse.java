package com.example.whatsapp.dto.featuredto;

import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

@Getter
@Setter
public class FeaturesResponse {

    private Long id;
    private Long companyId;

    // Plan these limits came from (null if no plan assigned)
    private Long planId;
    private String planName;

    private Integer userLimit;
    private Integer userCount;

    private Integer contactLimit;
    private Integer contactCount;

    private Integer tagLimit;
    private Integer tagCount;

    private Integer botFlowLimit;
    private Integer botFlowCount;

    private Integer botReplyLimit;
    private Integer botReplyCount;

    private Integer messageLimit;
    private Integer messageCount;

    private Integer campaignLimit;
    private Integer campaignCount;

    private Integer templateLimit;
    private Integer templateCount;

    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}