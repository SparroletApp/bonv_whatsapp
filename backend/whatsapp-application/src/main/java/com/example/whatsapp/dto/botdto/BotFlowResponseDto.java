package com.example.whatsapp.dto.botdto;

import jakarta.validation.constraints.NotNull;

import java.time.LocalDateTime;

public record BotFlowResponseDto(
        Long id,
        String name,
        Long templateId,
        String templateName,
        boolean active,
        String graphJson,
        LocalDateTime createdAt,
        LocalDateTime updatedAt,
        @NotNull Long companyId

) {
}
