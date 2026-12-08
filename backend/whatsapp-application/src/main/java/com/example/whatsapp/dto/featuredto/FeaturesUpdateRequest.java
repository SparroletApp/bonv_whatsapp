package com.example.whatsapp.dto.featuredto;


import jakarta.validation.constraints.Min;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class FeaturesUpdateRequest {


    @Min(-1)
    private Integer userLimit;

    @Min(-1)
    private Integer contactLimit;

    @Min(-1)
    private Integer tagLimit;

    @Min(-1)
    private Integer botFlowLimit;

    @Min(-1)
    private Integer botReplyLimit;

    @Min(-1)
    private Integer messageLimit;

    @Min(-1)
    private Integer campaignLimit;

    @Min(-1)
    private Integer templateLimit;
}
