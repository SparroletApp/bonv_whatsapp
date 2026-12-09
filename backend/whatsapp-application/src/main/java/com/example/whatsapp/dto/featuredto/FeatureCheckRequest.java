
package com.example.whatsapp.dto.featuredto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class FeatureCheckRequest {

    @NotNull(message = "Company ID is required")
    private Long companyId;

    @NotBlank(message = "Feature name is required")
    private String feature;
}
