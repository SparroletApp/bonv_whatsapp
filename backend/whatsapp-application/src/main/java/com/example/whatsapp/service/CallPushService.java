package com.example.whatsapp.service;

import com.example.whatsapp.entity.UserEntity;
import com.example.whatsapp.entity.VoipTokenEntity;
import com.example.whatsapp.repository.UserRepository;
import com.example.whatsapp.repository.VoipTokenRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.google.auth.oauth2.GoogleCredentials;
import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;
import com.google.firebase.messaging.AndroidConfig;
import com.google.firebase.messaging.FirebaseMessaging;
import com.google.firebase.messaging.FirebaseMessagingException;
import com.google.firebase.messaging.Message;
import com.google.firebase.messaging.MessagingErrorCode;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Map;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class CallPushService {

    private final VoipTokenRepository tokens;
    private final UserRepository users;
    private final ConversationAssignmentService assignments;
    private final ObjectMapper mapper;

    @Value("${firebase.type}")           private String type;
    @Value("${firebase.project-id}")     private String projectId;
    @Value("${firebase.private-key-id}") private String privateKeyId;
    @Value("${firebase.private-key}")    private String privateKey;
    @Value("${firebase.client-email}")   private String clientEmail;
    @Value("${firebase.client-id}")      private String clientId;

    // Builds the Firebase key from environment variables
    @PostConstruct
    void init() throws IOException {
        if (!FirebaseApp.getApps().isEmpty()) return;

        byte[] json = mapper.writeValueAsBytes(Map.of(
                "type", type,
                "project_id", projectId,
                "private_key_id", privateKeyId,
                "private_key", privateKey.replace("\\n", "\n"),
                "client_email", clientEmail,
                "client_id", clientId));

        FirebaseApp.initializeApp(FirebaseOptions.builder()
                .setCredentials(GoogleCredentials.fromStream(new ByteArrayInputStream(json)))
                .setProjectId(projectId)
                .build());
    }

    @Async
    public void ring(Long companyId, String callId, String phone, String name) {
        try {
            String call = mapper.writeValueAsString(Map.of(
                    "eventId", UUID.randomUUID().toString(),
                    "serverCallId", callId,
                    "hasVideo", false,
                    "caller", Map.of("id", phone, "displayName", name)));

            for (VoipTokenEntity t : tokens.findAndroidByCompany(companyId)) {
                if (canAnswer(t.getUserId(), companyId, phone)) {
                    send(t, call);
                }
            }
        } catch (Exception e) {
            log.error("Call push failed for call {}", callId, e);
        }
    }

    // Unassigned: everyone. Assigned: managers and the assigned staff member.
    private boolean canAnswer(Long userId, Long companyId, String phone) {
        try {
            UserEntity user = users.findById(userId).orElseThrow();
            boolean allowed = assignments.canReceiveCall(user, companyId, phone);
            if (!allowed) {
                log.info("Not ringing user {}", userId);
            }
            return allowed;
        } catch (RuntimeException e) {
            log.warn("Not ringing user {}: {}", userId, e.getMessage());
            return false;
        }
    }

    private void send(VoipTokenEntity t, String call) {
        Message message = Message.builder()
                .setToken(t.getToken())
                .putData("messageType", "incomingCall")
                .putData("incomingCall", call)
                .setAndroidConfig(AndroidConfig.builder()
                        .setPriority(AndroidConfig.Priority.HIGH)
                        .setTtl(30_000)
                        .build())
                .build();
        try {
            log.info("Call push sent: {}", FirebaseMessaging.getInstance().send(message));
        } catch (FirebaseMessagingException e) {
            if (e.getMessagingErrorCode() == MessagingErrorCode.UNREGISTERED) {
                tokens.delete(t); // app was uninstalled or the token expired
            }
            log.error("FCM send failed", e);
        }
    }
}