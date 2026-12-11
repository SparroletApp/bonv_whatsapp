package com.example.whatsapp.controller;

import com.example.whatsapp.dto.botdto.BotCompanyIdDto;
import com.example.whatsapp.dto.triggerdto.KeywordTriggerRequestDto;
import com.example.whatsapp.dto.triggerdto.KeywordTriggerResponseDto;
import com.example.whatsapp.service.KeywordTriggerService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/keyword-triggers")
@RequiredArgsConstructor
public class KeywordTriggerController {

    private final KeywordTriggerService service;

    @PostMapping("/list")
    public List<KeywordTriggerResponseDto> list(@RequestBody BotCompanyIdDto request) {
        return service.list(request);
    }

    @GetMapping("/{id}")
    public KeywordTriggerResponseDto get(@PathVariable Long id, @RequestParam Long companyId) {
        return service.get(companyId, id);
    }

    @PostMapping
    public ResponseEntity<KeywordTriggerResponseDto> create(@RequestBody KeywordTriggerRequestDto request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(request));
    }

    @PostMapping("/{id}")
    public KeywordTriggerResponseDto update(@PathVariable Long id,
                                            @RequestBody KeywordTriggerRequestDto request) {
        return service.update(id, request);
    }

    @PostMapping("/{id}/active")
    public KeywordTriggerResponseDto setActive(@PathVariable Long id,
                                               @RequestParam Long companyId,
                                               @RequestParam boolean active) {
        return service.setActive(companyId, id, active);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id, @RequestParam Long companyId) {
        service.delete(companyId, id);
        return ResponseEntity.noContent().build();
    }
}