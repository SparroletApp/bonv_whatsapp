package com.example.whatsapp.service;

import com.example.whatsapp.repository.PushTokenRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;

import java.util.Map;

@Slf4j
@Service
@RequiredArgsConstructor
public class PushService {

    private static final String EXPO_URL = "https://exp.host/--/api/v2/push/send";

    private final PushTokenRepository repository;
    private final RestTemplate http = new RestTemplate();

    // Incoming call: expires after 30 seconds
    @Async
    public void notifyCall(Long companyId, String callerName) {
        send(companyId, "Incoming WhatsApp call", callerName, "calls", 30);
    }

    // New message: kept for 1 day if the phone is offline
    @Async
    public void notifyMessage(Long companyId, String senderName, String text) {
        send(companyId, senderName, shorten(text), "messages", 86400);
    }

    private void send(Long companyId, String title, String body, String channelId, int ttl) {
        for (String token : repository.findTokensByCompany(companyId)) {
            try {
                String result = http.postForObject(EXPO_URL, Map.of(
                        "to", token,
                        "title", title,
                        "body", body,
                        "channelId", channelId,
                        "sound", "default",
                        "priority", "high",
                        "ttl", ttl
                ), String.class);
                log.info("Push result: {}", result);
            } catch (Exception e) {
                log.error("Push failed", e);
            }
        }
    }

    // Very long messages can exceed the push size limit
    private String shorten(String text) {
        if (text == null) {
            return "New message";
        }
        return text.length() > 200 ? text.substring(0, 200) + "..." : text;
    }
}