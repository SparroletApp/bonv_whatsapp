
package com.example.whatsapp.dto.featuredto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class FeatureUsageUpdateRequest {

    @NotNull(message = "Company ID is required")
    private Long companyId;

    @Min(0)
    private Integer userCount;

    @Min(0)
    private Integer contactCount;

    @Min(0)
    private Integer tagCount;

    @Min(0)
    private Integer botFlowCount;

    @Min(0)
    private Integer botReplyCount;

    @Min(0)
    private Integer messageCount;

    @Min(0)
    private Integer campaignCount;

    @Min(0)
    private Integer templateCount;
}
