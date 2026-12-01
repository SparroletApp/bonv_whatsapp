package com.example.whatsapp.service;

import com.example.whatsapp.config.WhatsappConfig;
import com.example.whatsapp.entity.Company;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;


@Service
@Slf4j
@RequiredArgsConstructor
public class BotMessageSender {

    public record Option(String id, String title) {
    }

    private final WhatsappConfig config;
    private final ObjectMapper mapper;

    private final HttpClient http = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(15))
            .build();

    public void sendText(Company company, String to, String body) {
        ObjectNode p = base(to, "text");
        ObjectNode text = p.putObject("text");
        text.put("preview_url", false);
        text.put("body", body);
        post(company, p);
    }

    public void sendImage(Company company, String to, String url, String caption) {
        ObjectNode p = base(to, "image");
        ObjectNode image = p.putObject("image");
        image.put("link", url);
        if (caption != null && !caption.isBlank()) {
            image.put("caption", caption);
        }
        post(company, p);
    }

    /** Up to 3 reply buttons, 20 characters each. */
    public void sendButtons(Company company, String to, String body, List<Option> options) {
        ObjectNode p = base(to, "interactive");
        ObjectNode interactive = p.putObject("interactive");
        interactive.put("type", "button");
        interactive.putObject("body").put("text", body);

        ArrayNode buttons = interactive.putObject("action").putArray("buttons");

        for (Option o : options) {
            ObjectNode b = buttons.addObject();
            b.put("type", "reply");
            ObjectNode reply = b.putObject("reply");
            reply.put("id", o.id());
            reply.put("title", o.title());
        }

        post(company, p);
    }

    /** Up to 10 rows, 24 characters each. */
    public void sendList(Company company, String to, String body, String buttonLabel, List<Option> rows) {
        ObjectNode p = base(to, "interactive");
        ObjectNode interactive = p.putObject("interactive");
        interactive.put("type", "list");
        interactive.putObject("body").put("text", body);

        ObjectNode action = interactive.putObject("action");
        action.put("button", buttonLabel);

        ArrayNode rowArray = action.putArray("sections")
                .addObject()
                .put("title", "Options")
                .putArray("rows");

        for (Option o : rows) {
            ObjectNode row = rowArray.addObject();
            row.put("id", o.id());
            row.put("title", o.title());
        }

        post(company, p);
    }

    public void sendVideo(
            Company company,
            String to,
            String url,
            String caption
    ) {
        ObjectNode p = base(to, "video");

        ObjectNode video = p.putObject("video");
        video.put("link", url);

        if (caption != null && !caption.isBlank()) {
            video.put("caption", caption);
        }

        post(company, p);
    }
    private ObjectNode base(String to, String type) {
        ObjectNode p = mapper.createObjectNode();
        p.put("messaging_product", "whatsapp");
        p.put("recipient_type", "individual");
        p.put("to", to.replaceAll("[^0-9]", ""));
        p.put("type", type);
        return p;
    }

    private void post(Company company, ObjectNode payload) {

        try {

            // NOTE: getter names below must match your Company entity.
            String url = config.getBaseUrl()
                    + "/" + config.getApiVersion()
                    + "/" + company.getWhatsappPhoneNumberId()
                    + "/messages";

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(30))
                    .header("Authorization", "Bearer " + company.getWhatsappAccessToken())
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(payload)))
                    .build();

            HttpResponse<String> response =
                    http.send(request, HttpResponse.BodyHandlers.ofString());

            if (response.statusCode() < 200 || response.statusCode() >= 300) {

                String message = response.body();

                try {
                    JsonNode json = mapper.readTree(response.body());
                    message = json.path("error").path("message").asText(response.body());
                } catch (Exception ignored) {
                    // keep raw body
                }

                throw new IllegalStateException("WhatsApp send failed: " + message);
            }

        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("WhatsApp send interrupted", e);
        } catch (IllegalStateException e) {
            throw e;
        } catch (Exception e) {
            throw new IllegalStateException("WhatsApp send failed: " + e.getMessage(), e);
        }
    }
}
