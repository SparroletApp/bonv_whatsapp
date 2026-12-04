package com.example.whatsapp.controller;

import com.example.whatsapp.dto.companydto.EmbeddedSignupRequestDto;
import com.example.whatsapp.service.impl.EmbeddedSignupService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;


@RestController
@RequestMapping("/api/whatsapp/embedded-signup")
@RequiredArgsConstructor
public class EmbeddedSignupController {

    private final EmbeddedSignupService service;

    @PostMapping("/connect")
    public ResponseEntity<Map<String, String>> connect(
            @RequestHeader("X-Company-Id") Long companyId,
            @Valid @RequestBody EmbeddedSignupRequestDto dto) {
        try {
            return ResponseEntity.ok(Map.of("message", service.connect(companyId, dto)));
        } catch (ResponseStatusException e) {
            return ResponseEntity.status(e.getStatusCode())
                    .body(Map.of("message", String.valueOf(e.getReason())));
        } catch (IllegalStateException e) {
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY)
                    .body(Map.of("message", e.getMessage()));
        }
    }


}