package com.example.whatsapp.dto.plandto;

import com.example.whatsapp.entity.PlanEntity;
import lombok.Builder;
import lombok.Getter;

import java.math.BigDecimal;
import java.util.List;

@Getter
@Builder
public class PlanResponse {

    private Long id;
    private String planName;
    private BigDecimal price;
    private Integer durationInDays;
    private List<String> features;
    private Boolean active;

    public static PlanResponse from(PlanEntity plan) {
        return PlanResponse.builder()
                .id(plan.getId())
                .planName(plan.getPlanName())
                .price(plan.getPrice())
                .durationInDays(plan.getDurationInDays())
                .features(plan.getFeatures())
                .active(plan.getActive())
                .build();
    }
}