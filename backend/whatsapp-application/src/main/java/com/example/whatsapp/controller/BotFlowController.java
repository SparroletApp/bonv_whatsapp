
package com.example.whatsapp.controller;

import com.example.whatsapp.dto.botdto.BotCompanyIdDto;
import com.example.whatsapp.dto.botdto.BotFlowLimitDto;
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

    @PostMapping("/get-by-company")
    public ResponseEntity<List<BotFlowResponseDto>> list(
            @Valid @RequestBody BotCompanyIdDto request
    ) {
        return ResponseEntity.ok(service.list(request));
    }

    @PostMapping("/get-by-id")
    public ResponseEntity<BotFlowResponseDto> get(
            @Valid @RequestBody BotCompanyIdDto request,
            @RequestParam Long id
    ) {
        return ResponseEntity.ok(
                service.get(request.getCompanyId(), id)
        );
    }

    @PostMapping
    public ResponseEntity<BotFlowResponseDto> create(
            @Valid @RequestBody BotFlowRequestDto req
    ) {
        return ResponseEntity.ok(service.create(req));
    }

    @PutMapping("/{id}")
    public ResponseEntity<BotFlowResponseDto> update(
            @PathVariable Long id,
            @Valid @RequestBody BotFlowRequestDto req
    ) {
        return ResponseEntity.ok(service.update(id, req));
    }

    @PutMapping("/{id}/active")
    public ResponseEntity<BotFlowResponseDto> setActive(
            @RequestBody @Valid BotCompanyIdDto request,
            @PathVariable Long id,
            @RequestParam boolean active
    ) {
        return ResponseEntity.ok(
                service.setActive(request.getCompanyId(), id, active)
        );
    }

    @PostMapping("/{id}/delete")
    public ResponseEntity<Void> delete(
            @PathVariable Long id,
            @Valid @RequestBody BotCompanyIdDto request
    ) {
        service.delete(request.getCompanyId(), id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/limit")
    public BotFlowLimitDto limit(@RequestBody BotCompanyIdDto request) {
        return service.limitInfo(request.getCompanyId());
    }
}
