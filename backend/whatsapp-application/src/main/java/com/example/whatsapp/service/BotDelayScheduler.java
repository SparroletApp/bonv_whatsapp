package com.example.whatsapp.service;

import com.example.whatsapp.entity.BotSessionEntity;
import com.example.whatsapp.repository.BotSessionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;

@Component
@RequiredArgsConstructor
public class BotDelayScheduler {

    private final BotSessionRepository sessionRepo;
    private final BotEngine engine;

    @Scheduled(fixedDelay = 2000)
    public void resumeDueSessions() {
        LocalDateTime now = LocalDateTime.now();

        for (BotSessionEntity s : sessionRepo
                .findTop50ByWaitingForAndResumeAtLessThanEqualOrderByResumeAtAsc("DELAY", now)) {

            if (sessionRepo.claimDelay(s.getId(), now) == 1) {
                engine.resumeAfterDelay(s.getId());
            }
        }
    }
}