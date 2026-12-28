package com.example.whatsapp.dto.userdto;

import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class AuthResponseDto {

    private Long userId;

    private String accessToken;
    private String pushToken;
    private UserResponseDto user;
}