package com.example.whatsapp.dto.triggerdto;

public record KeywordTriggerRequestDto(
        Long companyId,
        String keyword,
        String matchType,
        Long botFlowId,
        Integer priority,
        Boolean active
) {
}