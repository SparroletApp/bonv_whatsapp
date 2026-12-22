package com.example.whatsapp.controller;

import com.example.whatsapp.entity.UserEntity;
import com.example.whatsapp.repository.UserRepository;
import com.example.whatsapp.service.CallService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/companies/{companyId}/calls")
@RequiredArgsConstructor
public class CallController {

    private final CallService calls;
    private final UserRepository users;

    @GetMapping("/incoming")
    public List<CallService.IncomingCall> incoming(@PathVariable Long companyId,
                                                   Authentication auth) {
        return calls.incoming(companyId, currentUser(auth));
    }

    @PostMapping("/{phone}/{callId}/accept")
    public void accept(@PathVariable Long companyId,
                       @PathVariable String phone,
                       @PathVariable String callId,
                       @RequestBody Map<String, String> body,
                       Authentication auth) {
        calls.accept(companyId, phone, callId, body.get("sdp"), currentUser(auth));
    }

    @PostMapping("/{phone}/{callId}/reject")
    public void reject(@PathVariable Long companyId,
                       @PathVariable String phone,
                       @PathVariable String callId,
                       Authentication auth) {
        calls.reject(companyId, phone, callId, currentUser(auth));
    }

    @GetMapping("/{phone}/permission")
    public Map<String, Object> permission(@PathVariable Long companyId,
                                          @PathVariable String phone,
                                          Authentication auth) {
        return calls.permission(companyId, phone, currentUser(auth));
    }

    @PostMapping("/{phone}/permission")
    public Map<String, Object> requestPermission(@PathVariable Long companyId,
                                                 @PathVariable String phone,
                                                 Authentication auth) {
        return calls.requestPermission(companyId, phone, currentUser(auth));
    }

    @PostMapping("/{phone}")
    public Map<String, String> start(@PathVariable Long companyId,
                                     @PathVariable String phone,
                                     @RequestBody Map<String, String> body,
                                     Authentication auth) {
        return Map.of("callId",
                calls.start(companyId, phone, body.get("sdp"), currentUser(auth)));
    }

    @GetMapping("/{phone}/{callId}")
    public CallService.CallState state(@PathVariable Long companyId,
                                       @PathVariable String phone,
                                       @PathVariable String callId,
                                       Authentication auth) {
        return calls.state(companyId, phone, callId, currentUser(auth));
    }

    @DeleteMapping("/{phone}/{callId}")
    public void end(@PathVariable Long companyId,
                    @PathVariable String phone,
                    @PathVariable String callId,
                    Authentication auth) {
        calls.end(companyId, phone, callId, currentUser(auth));
    }

    private UserEntity currentUser(Authentication auth) {
        return users.findByEmail(auth.getName())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.UNAUTHORIZED,
                        "Logged-in user not found. Please login again."));
    }
}