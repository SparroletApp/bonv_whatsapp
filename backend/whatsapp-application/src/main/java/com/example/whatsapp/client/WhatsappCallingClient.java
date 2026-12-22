package com.example.whatsapp.client;

import com.example.whatsapp.entity.Company;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;
import java.util.function.Supplier;

/** Graph API requests for WhatsApp Calling. Needs Spring Boot 3.2+ (RestClient). */
@Component
public class WhatsappCallingClient {

    private final RestClient http = RestClient.create("https://graph.facebook.com");

    public JsonNode permissionState(Company c, String phone) {
        return run(() -> http.get()
                .uri("/{v}/{id}/call_permissions?user_wa_id={phone}",
                        c.getWhatsappApiVersion(), c.getWhatsappPhoneNumberId(), phone)
                .headers(h -> h.setBearerAuth(c.getWhatsappAccessToken()))
                .retrieve()
                .body(JsonNode.class));
    }

    /** Free-form request: only works inside the 24-hour customer service window. */
    public JsonNode requestPermission(Company c, String phone, String text) {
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

    public String connect(Company c, String phone, String sdpOffer) {
        JsonNode response = post(c, "calls", Map.of(
                "messaging_product", "whatsapp",
                "to", phone,
                "action", "connect",
                "session", Map.of("sdp_type", "offer", "sdp", sdpOffer)));

        return response.path("calls").path(0).path("id").asText();
    }

    public void terminate(Company c, String callId) {
        post(c, "calls", Map.of(
                "messaging_product", "whatsapp",
                "call_id", callId,
                "action", "terminate"));
    }

    private JsonNode post(Company c, String path, Object body) {
        return run(() -> http.post()
                .uri("/{v}/{id}/{path}",
                        c.getWhatsappApiVersion(), c.getWhatsappPhoneNumberId(), path)
                .headers(h -> h.setBearerAuth(c.getWhatsappAccessToken()))
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .retrieve()
                .body(JsonNode.class));
    }

    private JsonNode run(Supplier<JsonNode> call) {
        try {
            return call.get();
        } catch (RestClientResponseException e) {
            // Pass Meta's error through (for example 138006 = no call permission)
            throw new ResponseStatusException(
                    HttpStatus.BAD_GATEWAY, e.getResponseBodyAsString(), e);
        }
    }
}