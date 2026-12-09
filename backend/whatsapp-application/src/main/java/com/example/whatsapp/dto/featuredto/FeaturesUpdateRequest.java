
package com.example.whatsapp.dto.featuredto;

import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class FeaturesUpdateRequest {

    @NotNull(message = "Company ID is required")
    private Long companyId;

    private Integer userLimit;
    private Integer contactLimit;
    private Integer tagLimit;
    private Integer botFlowLimit;
    private Integer botReplyLimit;
    private Integer messageLimit;
    private Integer campaignLimit;
    private Integer templateLimit;
}
