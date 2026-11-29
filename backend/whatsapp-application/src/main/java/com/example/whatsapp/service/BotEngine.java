package com.example.whatsapp.service;

import com.example.whatsapp.entity.BotFlowEntity;
import com.example.whatsapp.entity.BotSessionEntity;
import com.example.whatsapp.entity.Company;
import com.example.whatsapp.entity.WhatsappEntity;
import com.example.whatsapp.repository.BotFlowRepository;
import com.example.whatsapp.repository.BotSessionRepository;
import com.example.whatsapp.repository.WhatsappRepository;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Runtime for the visual bot builder.
 *
 * Handles three kinds of inbound messages:
 *  - template Quick Reply tap  (type "button")      -> starts a flow
 *  - button / list reply       (type "interactive") -> continues a flow
 *  - typed text                (type "text")        -> answers an Input node
 */
@Service
@Slf4j
@RequiredArgsConstructor
public class BotEngine {

    private static final int MAX_STEPS = 40;
    private static final long SEND_GAP_MS = 400;

    private static final Pattern VAR =
            Pattern.compile("\\{\\{\\s*([a-zA-Z_][a-zA-Z0-9_]*)\\s*}}");

    private static final Pattern EMAIL =
            Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$");

    private static final Pattern PHONE =
            Pattern.compile("^\\+?[0-9]{8,15}$");

    private static final Pattern NUMBER =
            Pattern.compile("^-?\\d+(\\.\\d+)?$");

    private final BotFlowRepository flowRepo;
    private final BotSessionRepository sessionRepo;
    private final BotMessageSender sender;
    private final WhatsappRepository whatsappRepo;
    private final ObjectMapper mapper;

    private record Graph(Map<String, JsonNode> nodes, List<JsonNode> edges) {
    }

    // =====================================================================
    // ENTRY POINT (called from WebhookController)
    // =====================================================================

    @Async
    public void processWebhook(JsonNode root, Company company) {

        for (JsonNode entry : root.path("entry")) {
            for (JsonNode change : entry.path("changes")) {
                for (JsonNode msg : change.path("value").path("messages")) {

                    try {
                        handleMessage(company, msg);
                    } catch (Exception e) {
                        log.error(
                                "Bot failed for message {} (company {})",
                                msg.path("id").asText(),
                                company.getId(),
                                e
                        );
                    }
                }
            }
        }
    }

    private void handleMessage(Company company, JsonNode msg) throws Exception {

        String from = str(msg, "from");

        if (from.isBlank()) {
            return;
        }

        switch (str(msg, "type")) {
            case "button" -> onTemplateButton(company, from, msg);
            case "interactive" -> onInteractive(company, from, msg);
            case "text" -> onText(company, from, msg);
            default -> {
                // images, audio, etc. are ignored by the bot
            }
        }
    }

    // =====================================================================
    // 1) TEMPLATE QUICK REPLY TAP -> START FLOW
    // =====================================================================

    private void onTemplateButton(Company company, String from, JsonNode msg) throws Exception {

        String buttonText = str(msg.path("button"), "text").trim();

        if (buttonText.isEmpty()) {
            return;
        }

        String templateName = null;
        String contextId = str(msg.path("context"), "id");

        if (!contextId.isBlank()) {
            templateName = whatsappRepo.findFirstByWhatsappMessageId(contextId)
                    .map(WhatsappEntity::getTemplateName)
                    .orElse(null);
        }

        List<BotFlowEntity> flows =
                flowRepo.findByCompany_IdAndActiveTrueOrderByUpdatedAtDesc(company.getId());

        for (BotFlowEntity flow : flows) {

            if (templateName != null
                    && flow.getTemplateName() != null
                    && !templateName.equalsIgnoreCase(flow.getTemplateName())) {
                continue;
            }

            Graph graph = parse(flow.getGraphJson());

            String triggerId = findTrigger(graph, buttonText);

            if (triggerId == null) {
                continue;
            }

            BotSessionEntity session = session(company.getId(), from);

            Map<String, String> vars = new HashMap<>();
            vars.put("phone", from);
            vars.put("button", buttonText);

            session.setFlowId(flow.getId());
            session.setCurrentNodeId(null);
            session.setWaitingFor("NONE");
            putVars(session, vars);

            run(company, graph, session, from, triggerId);

            return;
        }

        log.debug("No active bot flow matches button '{}' for company {}", buttonText, company.getId());
    }

    private String findTrigger(Graph graph, String buttonText) {

        for (Map.Entry<String, JsonNode> e : graph.nodes().entrySet()) {

            JsonNode node = e.getValue();

            if ("trigger".equals(str(node, "type"))
                    && buttonText.equalsIgnoreCase(str(node.path("data"), "buttonText").trim())) {
                return e.getKey();
            }
        }

        return null;
    }

    // =====================================================================
    // 2) BUTTON / LIST REPLY -> CONTINUE FLOW
    // =====================================================================

    private void onInteractive(Company company, String from, JsonNode msg) throws Exception {

        JsonNode interactive = msg.path("interactive");
        String kind = str(interactive, "type"); // button_reply | list_reply

        String choiceId = str(interactive.path(kind), "id");
        String choiceTitle = str(interactive.path(kind), "title");

        Optional<BotSessionEntity> opt = sessionRepo.findByCompanyIdAndPhone(company.getId(), from);

        if (opt.isEmpty() || !"CHOICE".equals(opt.get().getWaitingFor())) {
            return;
        }

        BotSessionEntity session = opt.get();
        BotFlowEntity flow = activeFlow(company, session);

        if (flow == null) {
            endSession(session);
            return;
        }

        Graph graph = parse(flow.getGraphJson());
        String current = session.getCurrentNodeId();

        String next = nextEdge(graph, current, choiceId);

        if (next == null) {
            next = nextEdge(graph, current, "default");
        }

        Map<String, String> vars = vars(session);
        vars.put("last_choice", choiceTitle);
        putVars(session, vars);

        if (next == null) {
            endSession(session);
            return;
        }

        run(company, graph, session, from, next);
    }

    // =====================================================================
    // 3) TYPED TEXT -> ANSWER INPUT NODE (or "Default" on a choice node)
    // =====================================================================

    private void onText(Company company, String from, JsonNode msg) throws Exception {

        String body = str(msg.path("text"), "body").trim();

        Optional<BotSessionEntity> opt = sessionRepo.findByCompanyIdAndPhone(company.getId(), from);

        if (opt.isEmpty() || "NONE".equals(opt.get().getWaitingFor())) {
            return;
        }

        BotSessionEntity session = opt.get();
        BotFlowEntity flow = activeFlow(company, session);

        if (flow == null) {
            endSession(session);
            return;
        }

        Graph graph = parse(flow.getGraphJson());
        String current = session.getCurrentNodeId();
        JsonNode node = graph.nodes().get(current);

        if (node == null) {
            endSession(session);
            return;
        }

        if ("CHOICE".equals(session.getWaitingFor())) {

            // Customer typed instead of tapping: follow the "Default" path if there is one.
            String next = nextEdge(graph, current, "default");

            if (next != null) {
                run(company, graph, session, from, next);
            }

            return;
        }

        // waiting for INPUT
        JsonNode data = node.path("data");
        String inputType = str(data, "inputType");

        if (!valid(inputType, body)) {
            sender.sendText(
                    company,
                    from,
                    "That doesn't look like a valid " + inputType + ". Please try again."
            );
            return;
        }

        Map<String, String> vars = vars(session);
        vars.put(str(data, "variable").trim(), body);
        putVars(session, vars);

        String next = nextEdge(graph, current, "out");

        if (next == null) {
            endSession(session);
            return;
        }

        run(company, graph, session, from, next);
    }

    private boolean valid(String inputType, String value) {

        if (value.isBlank()) {
            return false;
        }

        return switch (inputType) {
            case "number" -> NUMBER.matcher(value).matches();
            case "email" -> EMAIL.matcher(value).matches();
            case "phone" -> PHONE.matcher(value.replaceAll("[\\s-]", "")).matches();
            default -> true;
        };
    }

    // =====================================================================
    // FLOW EXECUTOR
    // =====================================================================

    /**
     * Executes nodes starting at startId until the flow ends or a node needs the
     * customer to answer (quick reply, list, input).
     */
    private void run(
            Company company,
            Graph graph,
            BotSessionEntity session,
            String to,
            String startId
    ) throws Exception {

        Map<String, String> vars = vars(session);

        String current = startId;
        int steps = 0;

        while (current != null && steps++ < MAX_STEPS) {

            JsonNode node = graph.nodes().get(current);

            if (node == null) {
                break;
            }

            JsonNode data = node.path("data");

            switch (str(node, "type")) {

                case "trigger" -> current = nextEdge(graph, current, "out");

                case "text" -> {
                    sender.sendText(company, to, render(str(data, "text"), vars));
                    pause();
                    current = nextEdge(graph, current, "out");
                }

                case "image" -> {
                    sender.sendImage(
                            company,
                            to,
                            str(data, "url"),
                            render(str(data, "caption"), vars)
                    );
                    pause();
                    current = nextEdge(graph, current, "out");
                }

                case "input" -> {
                    sender.sendText(company, to, render(str(data, "question"), vars));
                    park(session, vars, "INPUT", current);
                    return;
                }

                case "quickReply" -> {
                    sender.sendButtons(
                            company,
                            to,
                            render(str(data, "text"), vars),
                            options(data.path("buttons"))
                    );
                    park(session, vars, "CHOICE", current);
                    return;
                }

                case "list" -> {
                    sender.sendList(
                            company,
                            to,
                            render(str(data, "text"), vars),
                            str(data, "buttonLabel"),
                            options(data.path("rows"))
                    );
                    park(session, vars, "CHOICE", current);
                    return;
                }

                case "condition" -> current = nextEdge(
                        graph,
                        current,
                        test(data, vars) ? "true" : "false"
                );

                default -> current = null;
            }
        }

        // Reached the end of the path.
        putVars(session, vars);
        endSession(session);
    }

    private boolean test(JsonNode data, Map<String, String> vars) {

        String left = vars.getOrDefault(str(data, "variable").trim(), "").trim();
        String right = render(str(data, "value"), vars).trim();

        return switch (str(data, "operator")) {
            case "equals" -> left.equalsIgnoreCase(right);
            case "not_equals" -> !left.equalsIgnoreCase(right);
            case "contains" -> left.toLowerCase().contains(right.toLowerCase());
            case "gt" -> num(left) > num(right);
            case "lt" -> num(left) < num(right);
            default -> false;
        };
    }

    private double num(String s) {
        try {
            return Double.parseDouble(s);
        } catch (Exception e) {
            return Double.NaN; // every comparison with NaN is false
        }
    }

    private List<BotMessageSender.Option> options(JsonNode array) {

        List<BotMessageSender.Option> list = new ArrayList<>();

        for (JsonNode o : array) {
            list.add(new BotMessageSender.Option(str(o, "id"), str(o, "title")));
        }

        return list;
    }

    private BotFlowEntity activeFlow(Company company, BotSessionEntity session) {

        if (session.getFlowId() == null) {
            return null;
        }

        return flowRepo.findByIdAndCompany_Id(session.getFlowId(), company.getId())
                .filter(BotFlowEntity::isActive)
                .orElse(null);
    }

    private BotSessionEntity session(Long companyId, String phone) {

        return sessionRepo.findByCompanyIdAndPhone(companyId, phone)
                .orElseGet(() -> {
                    BotSessionEntity s = new BotSessionEntity();
                    s.setCompanyId(companyId);
                    s.setPhone(phone);
                    return s;
                });
    }

    private void park(BotSessionEntity s, Map<String, String> vars, String waitingFor, String nodeId) {
        putVars(s, vars);
        s.setWaitingFor(waitingFor);
        s.setCurrentNodeId(nodeId);
        sessionRepo.save(s);
    }

    private void endSession(BotSessionEntity s) {
        s.setWaitingFor("NONE");
        s.setCurrentNodeId(null);
        sessionRepo.save(s);
    }

    private Map<String, String> vars(BotSessionEntity s) {
        try {
            return mapper.readValue(s.getVariablesJson(), new TypeReference<Map<String, String>>() {
            });
        } catch (Exception e) {
            return new HashMap<>();
        }
    }

    private void putVars(BotSessionEntity s, Map<String, String> vars) {
        try {
            s.setVariablesJson(mapper.writeValueAsString(vars));
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Could not store bot variables", e);
        }
    }

    private Graph parse(String json) throws JsonProcessingException {

        JsonNode root = mapper.readTree(json);

        Map<String, JsonNode> nodes = new HashMap<>();

        for (JsonNode n : root.path("nodes")) {
            nodes.put(str(n, "id"), n);
        }

        List<JsonNode> edges = new ArrayList<>();
        root.path("edges").forEach(edges::add);

        return new Graph(nodes, edges);
    }

    private String nextEdge(Graph graph, String source, String handle) {

        for (JsonNode e : graph.edges()) {

            if (!source.equals(str(e, "source"))) {
                continue;
            }

            String h = str(e, "sourceHandle");

            if (h.isEmpty()) {
                h = "out";
            }

            if (h.equals(handle)) {
                String target = str(e, "target");
                return target.isEmpty() ? null : target;
            }
        }

        return null;
    }

    /** Replaces {{variable}} with the value collected from the customer. */
    private String render(String text, Map<String, String> vars) {

        Matcher m = VAR.matcher(text);
        StringBuilder out = new StringBuilder();

        while (m.find()) {
            m.appendReplacement(
                    out,
                    Matcher.quoteReplacement(vars.getOrDefault(m.group(1), ""))
            );
        }

        m.appendTail(out);

        return out.toString();
    }

    private static String str(JsonNode n, String field) {
        JsonNode v = n.get(field);
        return v == null || v.isNull() ? "" : v.asText();
    }

    /** Small gap so consecutive messages arrive in order. */
    private void pause() {
        try {
            Thread.sleep(SEND_GAP_MS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }
}
