package com.example.whatsapp.controller;

import com.example.whatsapp.entity.CallLogEntity;
import com.example.whatsapp.entity.UserEntity;
import com.example.whatsapp.repository.UserRepository;
import com.example.whatsapp.service.CallLogService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@RestController
@RequestMapping("/api/call-logs")
@RequiredArgsConstructor
public class CallLogController {

    private final CallLogService callLogs;
    private final UserRepository users;

    @GetMapping
    public List<CallLogEntity> history(
            @RequestParam Long companyId,
            Authentication authentication
    ) {
        if (authentication == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please login again.");
        }

        UserEntity viewer = users.findByEmail(authentication.getName())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.UNAUTHORIZED, "User not found."));

        return callLogs.history(companyId, viewer);
    }
}