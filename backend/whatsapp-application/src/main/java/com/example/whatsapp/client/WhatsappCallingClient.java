package com.example.whatsapp.client;

import com.example.whatsapp.entity.Company;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;
import java.util.function.Supplier;

/** Graph API requests for WhatsApp Calling. Needs Spring Boot 3.2+ (RestClient). */
@Component
public class WhatsappCallingClient {

    private static final ParameterizedTypeReference<Map<String, Object>> JSON =
            new ParameterizedTypeReference<>() {};

    private final RestClient http = RestClient.create("https://graph.facebook.com");

    public Map<String, Object> permissionState(Company c, String phone) {
        return run(() -> http.get()
                .uri("/{v}/{id}/call_permissions?user_wa_id={phone}",
                        c.getWhatsappApiVersion(), c.getWhatsappPhoneNumberId(), phone)
                .headers(h -> h.setBearerAuth(c.getWhatsappAccessToken()))
                .retrieve()
                .body(JSON));
    }

    /** Free-form request: only works inside the 24-hour customer service window. */
    public Map<String, Object> requestPermission(Company c, String phone, String text) {
        return post(c, "messages", Map.of(
                "messaging_product", "whatsapp",
                "recipient_type", "individual",
                "to", phone,
                "type", "interactive",
                "interactive", Map.of(
                        "type", "call_permission_request",
                        "action", Map.of("name", "call_permission_request"),
                        "body", Map.of("text", text))));
    }

    /** Outgoing call. */
    public String connect(Company c, String phone, String sdpOffer) {
        Map<String, Object> response = post(c, "calls", Map.of(
                "messaging_product", "whatsapp",
                "to", phone,
                "action", "connect",
                "session", Map.of("sdp_type", "offer", "sdp", sdpOffer)));

        if (response != null
                && response.get("calls") instanceof List<?> calls
                && !calls.isEmpty()
                && calls.get(0) instanceof Map<?, ?> call
                && call.get("id") instanceof String id) {
            return id;
        }

        throw new ResponseStatusException(
                HttpStatus.BAD_GATEWAY, "Meta did not return a call ID.");
    }

    /** Incoming call: action is "pre_accept" or "accept". */
    public void answer(Company c, String callId, String action, String sdpAnswer) {
        post(c, "calls", Map.of(
                "messaging_product", "whatsapp",
                "call_id", callId,
                "action", action,
                "session", Map.of("sdp_type", "answer", "sdp", sdpAnswer)));
    }

    public void reject(Company c, String callId) {
        post(c, "calls", Map.of(
                "messaging_product", "whatsapp",
                "call_id", callId,
                "action", "reject"));
    }

    public void terminate(Company c, String callId) {
        post(c, "calls", Map.of(
                "messaging_product", "whatsapp",
                "call_id", callId,
                "action", "terminate"));
    }

    private Map<String, Object> post(Company c, String path, Object body) {
        return run(() -> http.post()
                .uri("/{v}/{id}/{path}",
                        c.getWhatsappApiVersion(), c.getWhatsappPhoneNumberId(), path)
                .headers(h -> h.setBearerAuth(c.getWhatsappAccessToken()))
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .retrieve()
                .body(JSON));
    }

    private Map<String, Object> run(Supplier<Map<String, Object>> call) {
        try {
            return call.get();
        } catch (RestClientResponseException e) {
            // Pass Meta's error through (for example 138006 = no call permission)
            throw new ResponseStatusException(
                    HttpStatus.BAD_GATEWAY, e.getResponseBodyAsString(), e);
        }
    }
}