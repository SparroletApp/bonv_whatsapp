package com.example.whatsapp.dto.companydto;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class EmbeddedSignupRequestDto {
    @NotBlank private String code;
    @NotBlank private String wabaId;
    @NotBlank private String phoneNumberId;
}