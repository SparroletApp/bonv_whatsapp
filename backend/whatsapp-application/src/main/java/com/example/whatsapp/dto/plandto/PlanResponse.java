package com.example.whatsapp.dto.plandto;

import com.example.whatsapp.entity.PlanEntity;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

@Getter
@Setter
public class PlanResponse {

    private Long id;
    private String planName;
    private BigDecimal price;
    private Integer durationInDays;
    private List<String> features;
    private Boolean active;

    private Integer userLimit;
    private Integer contactLimit;
    private Integer tagLimit;
    private Integer botFlowLimit;
    private Integer botReplyLimit;
    private Integer messageLimit;
    private Integer campaignLimit;
    private Integer templateLimit;

    public static PlanResponse from(PlanEntity plan) {
        PlanResponse r = new PlanResponse();

        r.setId(plan.getId());
        r.setPlanName(plan.getPlanName());
        r.setPrice(plan.getPrice());
        r.setDurationInDays(plan.getDurationInDays());
        r.setFeatures(new ArrayList<>(plan.getFeatures()));
        r.setActive(plan.getActive());

        r.setUserLimit(plan.getUserLimit());
        r.setContactLimit(plan.getContactLimit());
        r.setTagLimit(plan.getTagLimit());
        r.setBotFlowLimit(plan.getBotFlowLimit());
        r.setBotReplyLimit(plan.getBotReplyLimit());
        r.setMessageLimit(plan.getMessageLimit());
        r.setCampaignLimit(plan.getCampaignLimit());
        r.setTemplateLimit(plan.getTemplateLimit());

        return r;
    }
}