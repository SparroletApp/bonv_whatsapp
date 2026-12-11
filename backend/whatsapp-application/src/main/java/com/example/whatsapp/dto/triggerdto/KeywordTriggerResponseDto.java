package com.example.whatsapp.dto.triggerdto;

import java.time.LocalDateTime;

public record KeywordTriggerResponseDto(
        Long id,
        Long companyId,
        String keyword,
        String matchType,
        Long botFlowId,
        String botFlowName,
        boolean botFlowActive,
        int priority,
        boolean active,
        LocalDateTime createdAt,
        LocalDateTime updatedAt
) {
}