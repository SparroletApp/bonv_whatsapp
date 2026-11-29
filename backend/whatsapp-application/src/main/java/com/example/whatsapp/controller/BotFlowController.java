package com.example.whatsapp.controller;

import com.example.whatsapp.dto.botdto.BotFlowRequestDto;
import com.example.whatsapp.dto.botdto.BotFlowResponseDto;
import com.example.whatsapp.service.BotFlowService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/bot-flows")
@RequiredArgsConstructor
public class BotFlowController {

    private final BotFlowService service;

    @GetMapping
    public ResponseEntity<List<BotFlowResponseDto>> list(
            @RequestHeader("X-Company-Id") Long companyId
    ) {
        return ResponseEntity.ok(service.list(companyId));
    }

    @GetMapping("/{id}")
    public ResponseEntity<BotFlowResponseDto> get(
            @RequestHeader("X-Company-Id") Long companyId,
            @PathVariable Long id
    ) {
        return ResponseEntity.ok(service.get(companyId, id));
    }

    @PostMapping
    public ResponseEntity<BotFlowResponseDto> create(
            @RequestHeader("X-Company-Id") Long companyId,
            @Valid @RequestBody BotFlowRequestDto req
    ) {
        return ResponseEntity.ok(service.create(companyId, req));
    }

    @PutMapping("/{id}")
    public ResponseEntity<BotFlowResponseDto> update(
            @RequestHeader("X-Company-Id") Long companyId,
            @PathVariable Long id,
            @Valid @RequestBody BotFlowRequestDto req
    ) {
        return ResponseEntity.ok(service.update(companyId, id, req));
    }
    @PutMapping("/{id}/active")
    public ResponseEntity<BotFlowResponseDto> setActive(
            @RequestHeader("X-Company-Id") Long companyId,
            @PathVariable Long id,
            @RequestParam boolean active
    ) {
        return ResponseEntity.ok(service.setActive(companyId, id, active));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(
            @RequestHeader("X-Company-Id") Long companyId,
            @PathVariable Long id
    ) {
        service.delete(companyId, id);
        return ResponseEntity.noContent().build();
    }
}
