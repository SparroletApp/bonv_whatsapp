package com.example.whatsapp.service;

import com.example.whatsapp.repository.PushTokenRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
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

    public void notifyCompany(Long companyId, String callerName) {
        for (String token : repository.findTokensByCompany(companyId)) {
            try {
                String result = http.postForObject(EXPO_URL, Map.of(
                        "to", token,
                        "title", "Incoming WhatsApp call",
                        "body", callerName,
                        "channelId", "calls",
                        "sound", "default",
                        "priority", "high",
                        "ttl", 30
                ), String.class);
                log.info("Push result: {}", result);
            } catch (Exception e) {
                log.error("Push failed", e);
            }
        }
    }
}