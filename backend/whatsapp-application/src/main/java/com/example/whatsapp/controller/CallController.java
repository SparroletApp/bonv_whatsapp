package com.example.whatsapp.controller;

import com.example.whatsapp.entity.UserEntity;
import com.example.whatsapp.service.CallService;
import com.fasterxml.jackson.databind.JsonNode;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/companies/{companyId}/calls/{phone}")
@RequiredArgsConstructor
public class CallController {

    private final CallService calls;

    @GetMapping("/permission")
    public JsonNode permission(@PathVariable Long companyId,
                               @PathVariable String phone,
                               @AuthenticationPrincipal UserEntity user) {
        return calls.permission(companyId, phone, user);
    }

    @PostMapping("/permission")
    public JsonNode requestPermission(@PathVariable Long companyId,
                                      @PathVariable String phone,
                                      @AuthenticationPrincipal UserEntity user) {
        return calls.requestPermission(companyId, phone, user);
    }

    @PostMapping
    public Map<String, String> start(@PathVariable Long companyId,
                                     @PathVariable String phone,
                                     @RequestBody Map<String, String> body,
                                     @AuthenticationPrincipal UserEntity user) {
        return Map.of("callId",
                calls.start(companyId, phone, body.get("sdp"), user));
    }

    @GetMapping("/{callId}")
    public CallService.CallState state(@PathVariable Long companyId,
                                       @PathVariable String phone,
                                       @PathVariable String callId,
                                       @AuthenticationPrincipal UserEntity user) {
        return calls.state(companyId, phone, callId, user);
    }

    @DeleteMapping("/{callId}")
    public void end(@PathVariable Long companyId,
                    @PathVariable String phone,
                    @PathVariable String callId,
                    @AuthenticationPrincipal UserEntity user) {
        calls.end(companyId, phone, callId, user);
    }
}