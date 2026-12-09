package com.example.whatsapp.dto.featuredto;

import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class AssignPlanRequest {

    @NotNull(message = "Company ID is required")
    private Long companyId;

    @NotNull(message = "Plan ID is required")
    private Long planId;
}