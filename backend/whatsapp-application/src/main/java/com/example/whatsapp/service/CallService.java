package com.example.whatsapp.service;

import com.example.whatsapp.client.WhatsappCallingClient;
import com.example.whatsapp.entity.Company;
import com.example.whatsapp.entity.UserEntity;
import com.example.whatsapp.repository.CompanyRepository;
import com.fasterxml.jackson.databind.JsonNode;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Service
@RequiredArgsConstructor
public class CallService {

    public record CallState(String status, String sdpAnswer) {}

    private final CompanyRepository companyRepo;
    private final WhatsappCallingClient client;
    private final ConversationAssignmentService assignments;

    // In memory: fine for one server instance. Use a DB table or Redis for more.
    private final Map<String, CallState> states = new ConcurrentHashMap<>();
    private final Map<String, String> owners = new ConcurrentHashMap<>();

    public Map<String, Object> permission(Long companyId, String phone, UserEntity viewer) {
        return client.permissionState(authorize(companyId, phone, viewer), phone);
    }

    public Map<String, Object> requestPermission(Long companyId, String phone, UserEntity viewer) {
        return client.requestPermission(
                authorize(companyId, phone, viewer),
                phone,
                "We would like to call you about your enquiry.");
    }

    public String start(Long companyId, String phone, String sdp, UserEntity viewer) {
        Company company = authorize(companyId, phone, viewer);

        if (sdp == null || sdp.isBlank()) {
            throw new IllegalArgumentException("SDP offer is required.");
        }

        String callId = client.connect(company, phone, sdp);
        owners.put(callId, companyId + ":" + phone);
        states.putIfAbsent(callId, new CallState("CALLING", null));
        return callId;
    }

    public CallState state(Long companyId, String phone, String callId, UserEntity viewer) {
        authorize(companyId, phone, viewer);
        checkOwner(companyId, phone, callId);
        return states.get(callId);
    }

    public void end(Long companyId, String phone, String callId, UserEntity viewer) {
        Company company = authorize(companyId, phone, viewer);
        checkOwner(companyId, phone, callId);
        client.terminate(company, callId);
    }

    /** Handles the "value" object of a "calls" webhook. */
    public void onWebhook(JsonNode value) {

        for (JsonNode call : value.path("calls")) {
            String id = call.path("id").asText();
            String event = call.path("event").asText();

            // Only an "answer" belongs to a call we started.
            if ("connect".equals(event)
                    && "answer".equals(call.path("session").path("sdp_type").asText())) {

                String sdp = call.path("session").path("sdp").asText(null);
                states.merge(id, new CallState("CALLING", sdp),
                        (old, now) -> new CallState(old.status(), sdp));

            } else if ("terminate".equals(event)) {
                states.put(id, new CallState("ENDED", null));
            }
        }

        for (JsonNode s : value.path("statuses")) {
            String id = s.path("id").asText();
            String status = s.path("status").asText(); // RINGING, ACCEPTED, REJECTED

            states.merge(id, new CallState(status, null),
                    (old, now) -> "ENDED".equals(old.status())
                            ? old
                            : new CallState(status, old.sdpAnswer()));
        }
    }

    private void checkOwner(Long companyId, String phone, String callId) {
        if (!(companyId + ":" + phone).equals(owners.get(callId))) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Call not found.");
        }
    }

    private Company authorize(Long companyId, String phone, UserEntity viewer) {
        assignments.assertCanReply(viewer, companyId, phone);

        return companyRepo.findById(companyId)
                .orElseThrow(() -> new IllegalArgumentException("Company not found."));
    }
}