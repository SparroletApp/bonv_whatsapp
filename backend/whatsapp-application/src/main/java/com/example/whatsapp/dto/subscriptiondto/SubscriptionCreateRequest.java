package com.example.whatsapp.dto.subscriptiondto;

import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class SubscriptionCreateRequest {

    @NotNull(message = "Company id is required")
    private Long companyId;

    @NotNull(message = "Plan id is required")
    private Long planId;
}