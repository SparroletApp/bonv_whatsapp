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

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

@Service
@RequiredArgsConstructor
public class CallService {

    public record CallState(String status, String sdpAnswer) {}

    public record IncomingCall(String callId, Long companyId, String phone,
                               String name, String sdpOffer, Instant receivedAt) {}

    private final CompanyRepository companyRepo;
    private final WhatsappCallingClient client;
    private final ConversationAssignmentService assignments;
    private final CallLogService callLogs;

   private final Map<String, CallState> states = new ConcurrentHashMap<>();
    private final Map<String, String> owners = new ConcurrentHashMap<>();
    private final Map<String, IncomingCall> ringing = new ConcurrentHashMap<>();
    private final Set<String> claimed = ConcurrentHashMap.newKeySet();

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
        requireSdp(sdp);

        String callId = client.connect(company, phone, sdp);
        owners.put(callId, companyId + ":" + phone);
        states.putIfAbsent(callId, new CallState("CALLING", null));
        callLogs.created(callId, companyId, phone, phone, "OUTBOUND", viewer);
        return callId;
    }

    public List<IncomingCall> incoming(Long companyId, UserEntity viewer) {
        // Drop old entries in case a "terminate" webhook never arrived.
        Instant cutoff = Instant.now().minusSeconds(90);
        ringing.values().removeIf(c -> c.receivedAt().isBefore(cutoff));

        return ringing.values().stream()
                .filter(c -> c.companyId().equals(companyId))
                .filter(c -> !claimed.contains(c.callId()))
                .filter(c -> assignments.canReceiveCall(viewer, companyId, c.phone()))
                .toList();
    }

    public void accept(Long companyId, String phone, String callId, String sdp, UserEntity viewer) {
        Company company = authorizeCall(companyId, phone, viewer);
        requireSdp(sdp);
        claim(companyId, phone, callId);

        try {
            client.answer(company, callId, "pre_accept", sdp);
            client.answer(company, callId, "accept", sdp);
        } catch (RuntimeException e) {
            claimed.remove(callId);
            throw e;
        }

        owners.put(callId, companyId + ":" + phone);
        states.putIfAbsent(callId, new CallState("ACCEPTED", null));
        callLogs.answered(callId, viewer);
        ringing.remove(callId);
    }

    public void reject(Long companyId, String phone, String callId, UserEntity viewer) {
        Company company = authorizeCall(companyId, phone, viewer);
        claim(companyId, phone, callId);

        try {
            client.reject(company, callId);
        } catch (RuntimeException e) {
            claimed.remove(callId);
            throw e;
        }

        ringing.remove(callId);
        callLogs.rejected(callId, viewer);
    }

    public CallState state(Long companyId, String phone, String callId, UserEntity viewer) {
        authorizeCall(companyId, phone, viewer);
        checkOwner(companyId, phone, callId);
        return states.get(callId);
    }

    public void end(Long companyId, String phone, String callId, UserEntity viewer) {
        Company company = authorizeCall(companyId, phone, viewer);
        checkOwner(companyId, phone, callId);
        client.terminate(company, callId);
    }

    public void onWebhook(JsonNode value, Company company) {

        for (JsonNode call : value.path("calls")) {
            String id = call.path("id").asText();
            String event = call.path("event").asText();
            String sdpType = call.path("session").path("sdp_type").asText();
            String sdp = call.path("session").path("sdp").asText(null);

            if ("connect".equals(event) && "offer".equals(sdpType)) {
                // The customer is calling us.
                String phone = call.path("from").asText();
                String name = value.path("contacts").path(0)
                        .path("profile").path("name").asText(phone);

                ringing.put(id, new IncomingCall(
                        id, company.getId(), phone, name, sdp, Instant.now()));
                callLogs.created(id, company.getId(), phone, name, "INBOUND", null);

            } else if ("connect".equals(event) && "answer".equals(sdpType)) {
                states.merge(id, new CallState("CALLING", sdp),
                        (old, now) -> new CallState(old.status(), sdp));

            } else if ("terminate".equals(event)) {
                ringing.remove(id);
                states.put(id, new CallState("ENDED", null));
                callLogs.ended(id);
            }
        }

        for (JsonNode s : value.path("statuses")) {
            String id = s.path("id").asText();
            String status = s.path("status").asText(); // RINGING, ACCEPTED, REJECTED

            states.merge(id, new CallState(status, null),
                    (old, now) -> "ENDED".equals(old.status())
                            ? old
                            : new CallState(status, old.sdpAnswer()));

            if ("ACCEPTED".equals(status)) {
                callLogs.answered(id, null);
            } else if ("REJECTED".equals(status)) {
                callLogs.rejected(id, null);
            }
        }
    }

    private void claim(Long companyId, String phone, String callId) {
        IncomingCall call = ringing.get(callId);

        if (call == null
                || !call.companyId().equals(companyId)
                || !call.phone().equals(phone)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Call is no longer ringing.");
        }

        if (!claimed.add(callId)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Another user took this call.");
        }
    }

    private void requireSdp(String sdp) {
        if (sdp == null || sdp.isBlank()) {
            throw new IllegalArgumentException("SDP is required.");
        }
    }

    private void checkOwner(Long companyId, String phone, String callId) {
        if (!(companyId + ":" + phone).equals(owners.get(callId))) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Call not found.");
        }
    }

    private Company authorize(Long companyId, String phone, UserEntity viewer) {
        assignments.assertCanReply(viewer, companyId, phone);
        return findCompany(companyId);
    }

    private Company authorizeCall(Long companyId, String phone, UserEntity viewer) {
        if (!assignments.canReceiveCall(viewer, companyId, phone)) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN, "This call is assigned to another user.");
        }
        return findCompany(companyId);
    }

    private Company findCompany(Long companyId) {
        return companyRepo.findById(companyId)
                .orElseThrow(() -> new IllegalArgumentException("Company not found."));
    }
}