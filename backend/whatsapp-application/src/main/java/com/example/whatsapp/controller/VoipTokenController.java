package com.example.whatsapp.controller;

import com.example.whatsapp.entity.UserEntity;
import com.example.whatsapp.entity.VoipTokenEntity;
import com.example.whatsapp.repository.VoipTokenRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequiredArgsConstructor
public class VoipTokenController {

    public record TokenRequest(String token, String type) {}

    private final VoipTokenRepository tokens;

    @PostMapping("/users/{userId}/voip-token")
    public void save(@PathVariable Long userId, @RequestBody TokenRequest body,
                     @AuthenticationPrincipal UserEntity viewer) {
        if (viewer == null || !viewer.getId().equals(userId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
        Long id = tokens.findByToken(body.token())
                .map(VoipTokenEntity::getId)
                .orElse(null);

        tokens.save(new VoipTokenEntity(id, body.token(), userId, body.type(), java.time.Instant.now()));
    }
}