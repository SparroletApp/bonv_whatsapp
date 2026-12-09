package com.example.whatsapp.dto.plandto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.util.List;

@Getter
@Setter
public class PlanUpdateRequest {

    private String planName;

    @DecimalMin(value = "0.0", message = "Price cannot be negative")
    private BigDecimal price;

    @Min(value = 1, message = "Duration must be at least 1 day")
    private Integer durationInDays;

    private List<String> features;

    private Boolean active;

    @Min(-1) private Integer userLimit;
    @Min(-1) private Integer contactLimit;
    @Min(-1) private Integer tagLimit;
    @Min(-1) private Integer botFlowLimit;
    @Min(-1) private Integer botReplyLimit;
    @Min(-1) private Integer messageLimit;
    @Min(-1) private Integer campaignLimit;
    @Min(-1) private Integer templateLimit;
}