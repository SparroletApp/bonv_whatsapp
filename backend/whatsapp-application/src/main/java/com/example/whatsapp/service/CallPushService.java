package com.example.whatsapp.service;

import com.example.whatsapp.entity.VoipToken;
import com.example.whatsapp.repository.UserRepository;
import com.example.whatsapp.repository.VoipTokenRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.google.auth.oauth2.GoogleCredentials;
import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;
import com.google.firebase.messaging.AndroidConfig;
import com.google.firebase.messaging.FirebaseMessaging;
import com.google.firebase.messaging.Message;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@Slf4j
@Service
@RequiredArgsConstructor
public class CallPushService {

    private final VoipTokenRepository tokens;
    private final UserRepository users;
    private final ConversationAssignmentService assignments;
    private final ObjectMapper json;

    // One thread keeps "incoming" before "ended" and does not block the webhook
    private final ExecutorService sender = Executors.newSingleThreadExecutor();

    @PostConstruct
    void init() throws IOException {
        // Reads the file path from GOOGLE_APPLICATION_CREDENTIALS
        if (FirebaseApp.getApps().isEmpty()) {
            FirebaseApp.initializeApp(FirebaseOptions.builder()
                    .setCredentials(GoogleCredentials.getApplicationDefault())
                    .build());
        }
    }

    public void incoming(CallService.IncomingCall call) {
        send(allowed(call, null), "incomingCall", Map.of(
                "eventId", UUID.randomUUID().toString(),
                "serverCallId", call.callId(),
                "hasVideo", false,
                "caller", Map.of(
                        "id", call.phone(),
                        "displayName", call.name(),
                        "phoneNumber", "+" + call.phone())));
    }

    /** Stops ringing. exceptUserId is the agent who answered or declined, or null. */
    public void ended(CallService.IncomingCall call, Long exceptUserId) {
        send(allowed(call, exceptUserId), "callEnded", Map.of(
                "eventId", UUID.randomUUID().toString(),
                "serverCallId", call.callId()));
    }

    private List<String> allowed(CallService.IncomingCall call, Long exceptUserId) {
        return tokens.findAll().stream()
                .filter(t -> !t.getUserId().equals(exceptUserId))
                .filter(t -> users.findById(t.getUserId()).map(user -> {
                    try {
                        assignments.assertCanReply(user, call.companyId(), call.phone());
                        return true;
                    } catch (RuntimeException e) {
                        return false;
                    }
                }).orElse(false))
                .map(VoipToken::getToken)
                .toList();
    }

    private void send(List<String> targets, String type, Map<String, Object> payload) {
        for (String token : targets) {
            sender.execute(() -> {
                try {
                    FirebaseMessaging.getInstance().send(Message.builder()
                            .setToken(token)
                            .setAndroidConfig(AndroidConfig.builder()
                                    .setPriority(AndroidConfig.Priority.HIGH)
                                    .setTtl(30_000)
                                    .build())
                            .putData("messageType", type)
                            .putData(type, json.writeValueAsString(payload))
                            .build());
                } catch (Exception e) {
                    log.warn("Call push failed", e);
                }
            });
        }
    }
}