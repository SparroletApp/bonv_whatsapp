package com.example.whatsapp.controller;

import com.example.whatsapp.entity.CallLogEntity;
import com.example.whatsapp.entity.UserEntity;
import com.example.whatsapp.service.CallLogService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/call-logs")
@RequiredArgsConstructor
public class CallLogController {

    private final CallLogService callLogs;

    @GetMapping
    public List<CallLogEntity> history(
            @RequestParam Long companyId,
            @AuthenticationPrincipal UserEntity viewer
    ) {
        return callLogs.history(companyId, viewer);
    }
}