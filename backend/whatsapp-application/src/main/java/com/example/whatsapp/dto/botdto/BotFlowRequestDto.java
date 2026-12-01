package com.example.whatsapp.dto.botdto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record BotFlowRequestDto(
        @NotBlank String name,
        @NotNull Long templateId,
        @NotBlank String graphJson,
        Boolean active,
        @NotNull Long companyId
) {
}
