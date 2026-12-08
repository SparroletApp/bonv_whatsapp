package com.example.whatsapp.dto.featuredto;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@AllArgsConstructor
public class FeatureCheckResponse {

    private String feature;
    private Integer currentCount;
    private Integer limit;
    private boolean unlimited;
    private boolean allowed;
}
