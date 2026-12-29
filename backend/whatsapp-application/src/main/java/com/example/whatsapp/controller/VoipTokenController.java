package com.example.whatsapp.controller;

import com.example.whatsapp.entity.UserEntity;
import com.example.whatsapp.entity.VoipTokenEntity;
import com.example.whatsapp.repository.UserRepository;
import com.example.whatsapp.repository.VoipTokenRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;

@RestController
@RequiredArgsConstructor
public class VoipTokenController {

    public record TokenRequest(String token, String type) {}

    private final VoipTokenRepository tokens;
    private final UserRepository users;

    @PostMapping("/api/users/{userId}/voip-token")
    public void save(@PathVariable Long userId, @RequestBody TokenRequest body,
                     @AuthenticationPrincipal String email) {
        checkOwner(userId, email);

        if (body.token() == null || body.token().isBlank()
                || !("ios".equals(body.type()) || "android".equals(body.type()))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }

        // reuse the id if this phone's token is already saved
        Long id = tokens.findByToken(body.token())
                .map(VoipTokenEntity::getId)
                .orElse(null);

        tokens.save(new VoipTokenEntity(id, body.token(), userId, body.type(), Instant.now()));
    }

    @PostMapping("/api/users/{userId}/voip-token/delete")
    public void delete(@PathVariable Long userId, @RequestBody TokenRequest body,
                       @AuthenticationPrincipal String email) {
        checkOwner(userId, email);
        tokens.deleteByTokenAndUserId(body.token(), userId);
    }

    // The JWT filter stores the email as the logged-in principal
    private void checkOwner(Long userId, String email) {
        UserEntity viewer = email == null ? null : users.findByEmail(email).orElse(null);
        if (viewer == null || !viewer.getId().equals(userId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
    }
}