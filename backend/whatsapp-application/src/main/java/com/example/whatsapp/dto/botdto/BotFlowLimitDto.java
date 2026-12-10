package com.example.whatsapp.dto.botdto;

public record BotFlowLimitDto(
        String planName,
        int limit,
        long used,
        boolean unlimited,
        boolean reached
) {
}