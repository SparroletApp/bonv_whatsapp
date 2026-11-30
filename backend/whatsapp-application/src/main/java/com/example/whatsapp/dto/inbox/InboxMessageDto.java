package com.example.whatsapp.dto.inbox;
import java.time.LocalDateTime;
import java.util.List;

public record InboxMessageDto(
        Long id,
        String direction,
        String text,
        String status,
        String templateName,
        String messageType,
        String errorMessage,
        LocalDateTime createdAt,
        String mediaId,
        String mimeType,
        String headerType,
        String headerMediaUrl,
        String headerText,
        String footerText,
        List<InboxButtonDto> buttons
) {}