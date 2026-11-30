package com.example.whatsapp.dto.inbox;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

@JsonIgnoreProperties(ignoreUnknown = true)
public record InboxButtonDto(
        String type,
        @JsonAlias("text") String title,
        String id
) {}