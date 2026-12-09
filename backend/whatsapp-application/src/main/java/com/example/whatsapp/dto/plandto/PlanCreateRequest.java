package com.example.whatsapp.dto.plandto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.util.List;

@Getter
@Setter
public class PlanCreateRequest {

    @NotBlank(message = "Plan name is required")
    private String planName;

    @NotNull(message = "Price is required")
    @DecimalMin(value = "0.0", message = "Price cannot be negative")
    private BigDecimal price;

    @NotNull(message = "Duration is required")
    @Min(value = 1, message = "Duration must be at least 1 day")
    private Integer durationInDays;

    @NotNull(message = "Features are required")
    private List<String> features;

    @NotNull @Min(-1) private Integer userLimit;
    @NotNull @Min(-1) private Integer contactLimit;
    @NotNull @Min(-1) private Integer tagLimit;
    @NotNull @Min(-1) private Integer botFlowLimit;
    @NotNull @Min(-1) private Integer botReplyLimit;
    @NotNull @Min(-1) private Integer messageLimit;
    @NotNull @Min(-1) private Integer campaignLimit;
    @NotNull @Min(-1) private Integer templateLimit;
}