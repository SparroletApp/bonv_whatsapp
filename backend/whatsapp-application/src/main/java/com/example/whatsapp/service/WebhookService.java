package com.example.whatsapp.service;

import com.example.whatsapp.entity.Company;
import com.example.whatsapp.entity.WhatsappEntity;
import com.example.whatsapp.repository.WhatsappRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;

@Slf4j
@Service
@RequiredArgsConstructor
public class WebhookService {

    private static final Map<String, Integer> RANK = Map.of(
            "PENDING", 0,
            "PROCESSING", 1,
            "SENT", 2,
            "DELIVERED", 3,
            "READ", 4
    );

    private static final Set<String> MEDIA_TYPES = Set.of(
            "image", "video", "audio", "document", "sticker"
    );

    private final WhatsappRepository repo;
    private final TemplateService templateService;
    private final AutoReplyService autoReplyService;
    private final ObjectMapper mapper;
    private final BotEngine botEngine;
    private final CallService callService;
    private final PushService pushService;
    private final CallPushService callPushService;
    @Transactional
    public void handle(String rawBody, Company company) {
        try {
            JsonNode root = mapper.readTree(rawBody);

            log.info("Processing webhook for company: {}", company.getCompanyName());

            for (JsonNode entry : root.path("entry")) {

                String wabaId = entry.path("id").asText(null);

                for (JsonNode change : entry.path("changes")) {

                    JsonNode value = change.path("value");
                    String field = change.path("field").asText();

                    log.info("Webhook field: {}", field);

                    switch (field) {

                        case "messages" -> {
                            handleStatuses(value.path("statuses"));
                            handleInbound(value, company);
                            botEngine.processWebhook(root, company);
                        }

                        case "calls" -> {
                            callService.onWebhook(value, company);
                            notifyIncomingCalls(value, company);
                        }

                        case "message_template_status_update" ->
                                templateService.applyWebhookStatus(
                                        wabaId,
                                        value.path("message_template_id").asText(null),
                                        value.path("message_template_name").asText(null),
                                        value.path("event").asText(null),
                                        value.path("reason").asText(null)
                                );

                        default -> log.debug("Ignored webhook field: {}", field);
                    }
                }
            }

        } catch (Exception e) {
            log.error("Webhook processing failed", e);
            throw new RuntimeException("Webhook processing failed", e);
        }
    }

    // Push only for new calls from customers
    private void notifyIncomingCalls(JsonNode value, Company company) {

        for (JsonNode c : value.path("calls")) {

            if (!"connect".equals(c.path("event").asText())
                    || !"USER_INITIATED".equals(c.path("direction").asText())) {
                continue;
            }

            String from = c.path("from").asText();
            String name = value.path("contacts").path(0)
                    .path("profile").path("name").asText(from);

            callPushService.ring(company.getId(), c.path("id").asText(), from, name);
        }
    }

    private void handleStatuses(JsonNode statuses) {

        for (JsonNode s : statuses) {

            String wamid = s.path("id").asText();
            String status = s.path("status").asText();

            long ts = s.path("timestamp").asLong(0);

            LocalDateTime when = ts > 0 ? toLocal(ts) : LocalDateTime.now();

            log.info("WhatsApp status received: {} -> {}", wamid, status);

            repo.findByWhatsappMessageId(wamid).ifPresentOrElse(m -> {

                switch (status) {

                    case "sent" -> upgrade(m, "SENT");

                    case "delivered" -> {
                        upgrade(m, "DELIVERED");

                        if (m.getDeliveredAt() == null) {
                            m.setDeliveredAt(when);
                        }
                    }

                    case "read" -> {
                        upgrade(m, "READ");

                        if (m.getDeliveredAt() == null) {
                            m.setDeliveredAt(when);
                        }

                        m.setReadAt(when);
                    }

                    case "failed" -> {
                        m.setStatus("FAILED");

                        log.error("WhatsApp delivery failed for {}: {}",
                                wamid, s.toPrettyString());

                        m.setErrorMessage(buildFailureMessage(s));
                    }

                    default -> log.debug("Unknown message status: {}", status);
                }

                repo.save(m);

                log.info("Message status updated: {}", status);

            }, () -> log.warn("No outgoing message found for WhatsApp ID: {}", wamid));
        }
    }

    private String buildFailureMessage(JsonNode status) {

        JsonNode err = status.path("errors").path(0);

        String code = err.path("code").asText("");

        String title = err.path("title").asText(
                err.path("message").asText("Delivery failed")
        );

        String details = err.path("error_data").path("details").asText("");

        StringBuilder sb = new StringBuilder();

        if (!code.isBlank()) {
            sb.append(code).append(" ");
        }

        sb.append(title);

        if (!details.isBlank()) {
            sb.append(" - ").append(details);
        }

        return sb.toString();
    }

    private void upgrade(WhatsappEntity m, String next) {

        int current = RANK.getOrDefault(m.getStatus(), -1);

        if (RANK.get(next) > current) {
            m.setStatus(next);
        }
    }

    private void handleInbound(JsonNode value, Company company) {

        Map<String, String> names = new HashMap<>();

        for (JsonNode c : value.path("contacts")) {

            names.put(
                    c.path("wa_id").asText(),
                    c.path("profile").path("name").asText(null)
            );
        }

        for (JsonNode msg : value.path("messages")) {

            String wamid = msg.path("id").asText();

            if (wamid.isBlank()) {
                log.warn("Incoming message has no WhatsApp message ID");
                continue;
            }

            if (repo.findByWhatsappMessageId(wamid).isPresent()) {
                log.info("Duplicate webhook message ignored: {}", wamid);
                continue;
            }

            String from = msg.path("from").asText();
            String type = msg.path("type").asText("unknown");

            if (from.isBlank()) {
                log.warn("Incoming message has no sender number");
                continue;
            }

            WhatsappEntity m = new WhatsappEntity();

            m.setCompany(company);
            m.setDirection("INBOUND");
            m.setStatus("RECEIVED");
            m.setAgentRead(false);
            m.setWhatsappMessageId(wamid);
            m.setRecipientPhone(from);

            String profile = names.get(from);

            m.setRecipientName(
                    profile == null || profile.isBlank() ? from : profile
            );

            m.setMessageType(type.toUpperCase());

            m.setMessage(extractText(msg, type));

            if (MEDIA_TYPES.contains(type)) {

                JsonNode media = msg.path(type);

                m.setMediaId(media.path("id").asText(null));
                m.setMimeType(media.path("mime_type").asText(null));
            }

            long ts = msg.path("timestamp").asLong(0);

            if (ts > 0) {
                m.setSentAt(toLocal(ts));
            }

            WhatsappEntity saved = repo.save(m);

            log.info("Incoming WhatsApp message saved. ID={}, company={}, sender={}",
                    saved.getId(), company.getCompanyName(), from);

            // Notify staff about the new message
            pushService.notifyMessage(company.getId(), m.getRecipientName(), m.getMessage());

            if ("button".equals(type)) {
                try {
                    autoReplyService.onButtonClick(company, msg);

                } catch (Exception e) {
                    log.error("Auto-reply failed for message {}", wamid, e);
                }
            }
        }
    }
    private String extractText(JsonNode msg, String type) {

        return switch (type) {

            case "text" -> msg.path("text").path("body").asText();

            case "button" -> msg.path("button").path("text").asText();

            case "interactive" -> {
                JsonNode i = msg.path("interactive");

                if ("call_permission_reply".equals(i.path("type").asText())) {
                    String response = i.path("call_permission_reply")
                            .path("response").asText();

                    yield "accept".equals(response)
                            ? "[call permission accepted]"
                            : "[call permission declined]";
                }

                yield i.path("button_reply").path("title")
                        .asText(i.path("list_reply").path("title")
                                .asText("[interactive]"));
            }

            case "image", "video", "audio", "sticker" -> {
                String caption = msg.path(type).path("caption").asText("");
                yield "[" + type + "]" + (caption.isEmpty() ? "" : " " + caption);
            }

            case "document" -> {
                JsonNode d = msg.path("document");
                String file = d.path("filename").asText("file");
                String caption = d.path("caption").asText("");
                yield "[document] " + file + (caption.isEmpty() ? "" : "\n" + caption);
            }

            case "contacts" -> formatContacts(msg.path("contacts"));

            case "location" -> formatLocation(msg.path("location"));

            case "unsupported" -> {
                String kind = msg.path("unsupported").path("type").asText("unknown");

                yield switch (kind) {
                    case "poll_creation" -> "[Poll received - cannot be shown here]";
                    case "poll_update" -> "[Poll vote received - cannot be shown here]";
                    default -> "[Unsupported message: " + kind + "]";
                };
            }

            default -> "[" + type + " message]";
        };
    }

    private String formatContacts(JsonNode contacts) {

        StringBuilder sb = new StringBuilder("[contact]");

        for (JsonNode c : contacts) {
            sb.append("\nName: ")
                    .append(c.path("name").path("formatted_name").asText("Unknown"));

            for (JsonNode p : c.path("phones")) {
                sb.append("\nPhone: ")
                        .append(p.path("phone").asText(p.path("wa_id").asText("")));
            }

            for (JsonNode e : c.path("emails")) {
                sb.append("\nEmail: ").append(e.path("email").asText(""));
            }

            String org = c.path("org").path("company").asText("");
            if (!org.isBlank()) {
                sb.append("\nCompany: ").append(org);
            }
        }

        return sb.toString();
    }

    private String formatLocation(JsonNode loc) {

        StringBuilder sb = new StringBuilder("[location]");

        String name = loc.path("name").asText("");
        String address = loc.path("address").asText("");

        if (!name.isBlank()) sb.append("\n").append(name);
        if (!address.isBlank()) sb.append("\n").append(address);

        if (loc.has("latitude") && loc.has("longitude")) {
            sb.append("\nhttps://maps.google.com/?q=")
                    .append(loc.path("latitude").asDouble())
                    .append(",")
                    .append(loc.path("longitude").asDouble());
        }

        return sb.toString();
    }
    private LocalDateTime toLocal(long epochSeconds) {

        return LocalDateTime.ofInstant(
                Instant.ofEpochSecond(epochSeconds),
                ZoneId.systemDefault()
        );
    }
}