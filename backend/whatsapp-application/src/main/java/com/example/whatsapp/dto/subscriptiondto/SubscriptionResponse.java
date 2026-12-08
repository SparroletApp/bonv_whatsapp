package com.example.whatsapp.dto.subscriptiondto;

import com.example.whatsapp.dto.plandto.PlanResponse;
import com.example.whatsapp.entity.SubscriptionEntity;
import lombok.Builder;
import lombok.Getter;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Getter
@Builder
public class SubscriptionResponse {

    private Long id;
    private Long companyId;
    private String companyName;
    private PlanResponse plan;
    private BigDecimal pricePaid;
    private String currency;
    private LocalDateTime startDate;
    private LocalDateTime endDate;
    private String status;
    private String paymentId;

    public static SubscriptionResponse from(SubscriptionEntity s) {
        return SubscriptionResponse.builder()
                .id(s.getId())
                .companyId(s.getCompany().getId())
                .companyName(s.getCompany().getCompanyName())
                .plan(PlanResponse.from(s.getPlan()))
                .pricePaid(s.getPricePaid())
                .currency(s.getCurrency())
                .startDate(s.getStartDate())
                .endDate(s.getEndDate())
                .status(s.getStatus().name())
                .paymentId(s.getPaymentId())
                .build();
    }
}