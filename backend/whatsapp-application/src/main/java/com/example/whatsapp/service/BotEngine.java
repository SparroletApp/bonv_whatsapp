package com.example.whatsapp.service;

import com.example.whatsapp.client.WhatsappClient;
import com.example.whatsapp.dto.inbox.InboxButtonDto;
import com.example.whatsapp.entity.BotFlowEntity;
import com.example.whatsapp.entity.BotSessionEntity;
import com.example.whatsapp.entity.Company;
import com.example.whatsapp.entity.WhatsappEntity;
import com.example.whatsapp.repository.BotFlowRepository;
import com.example.whatsapp.repository.BotSessionRepository;
import com.example.whatsapp.repository.CompanyRepository;
import com.example.whatsapp.repository.WhatsappRepository;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
@Slf4j
@RequiredArgsConstructor
public class BotEngine {

    private static final int MAX_STEPS = 40;
    private static final int MAX_DELAYS = 20; // stops endless Wait loops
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
    private final CompanyRepository companyRepo;
    private final BotMessageSender sender;
    private final WhatsappRepository whatsappRepo;
    private final WhatsappClient client;
    private final ObjectMapper mapper;
    private final KeywordMatchingService keywordMatcher;

    private record Graph(
            Map<String, JsonNode> nodes,
            List<JsonNode> edges
    ) {
    }

    private record TriggerMatch(
            String nodeId,
            String buttonId,
            String buttonTitle
    ) {
    }

    @Async
    public void processWebhook(JsonNode root, Company company) {

        if (root == null || company == null || company.getId() == null) {
            log.warn("Bot webhook ignored: root or company is missing");
            return;
        }

        Long companyId = company.getId();

        log.info("Bot webhook processing started for company {}", companyId);

        for (JsonNode entry : root.path("entry")) {

            for (JsonNode change : entry.path("changes")) {

                JsonNode messages = change.path("value").path("messages");

                if (!messages.isArray()) {
                    continue;
                }

                for (JsonNode msg : messages) {

                    try {
                        handleMessage(company, msg);

                    } catch (Exception e) {

                        log.error(
                                "Bot execution failed. Company={}, messageId={}, type={}",
                                companyId,
                                str(msg, "id"),
                                str(msg, "type"),
                                e
                        );
                    }
                }
            }
        }

        log.info("Bot webhook processing completed for company {}", companyId);
    }

    /**
     * Continues a flow after a Wait block. Called by BotDelayScheduler.
     */
    @Async
    public void resumeAfterDelay(Long sessionId) {

        try {

            BotSessionEntity session =
                    sessionRepo.findById(sessionId).orElse(null);

            // skip if a new trigger took over the session in the meantime
            if (session == null
                    || !"NONE".equals(session.getWaitingFor())
                    || session.getCurrentNodeId() == null) {
                return;
            }

            Company company =
                    companyRepo.findById(session.getCompanyId()).orElse(null);

            BotFlowEntity flow =
                    company == null ? null : activeFlow(company, session);

            // bot was paused or deleted while waiting
            if (flow == null) {
                endSession(session);
                return;
            }

            Graph graph = parse(flow.getGraphJson());

            String next = nextEdge(graph, session.getCurrentNodeId(), "out");

            if (next == null) {
                endSession(session);
                return;
            }

            run(company, graph, session, session.getPhone(), next);

        } catch (Exception e) {
            log.error("Could not resume delayed bot session {}", sessionId, e);
        }
    }

    private void handleMessage(Company company, JsonNode msg) throws Exception {

        String from = str(msg, "from").trim();
        String type = str(msg, "type").trim();

        if (from.isBlank()) {
            log.warn("Bot ignored incoming message because sender phone is empty");
            return;
        }

        log.info(
                "Bot received message. Company={}, phone={}, type={}",
                company.getId(),
                from,
                type
        );

        switch (type) {

            case "button" ->
                    onTemplateButton(company, from, msg);

            case "interactive" ->
                    onInteractive(company, from, msg);

            case "text" ->
                    onText(company, from, msg);

            default -> log.debug(
                    "Bot does not currently handle message type '{}' from {}",
                    type,
                    from
            );
        }
    }

    private void onTemplateButton(
            Company company,
            String from,
            JsonNode msg
    ) throws Exception {

        JsonNode button = msg.path("button");

        String buttonText = str(button, "text").trim();
        String buttonPayload = str(button, "payload").trim();

        if (buttonText.isBlank() && buttonPayload.isBlank()) {
            log.warn(
                    "Template button message has no text or payload. Company={}, phone={}",
                    company.getId(),
                    from
            );
            return;
        }

        log.info(
                "Template button received. Company={}, phone={}, text={}, payload={}",
                company.getId(),
                from,
                buttonText,
                buttonPayload
        );

        String templateName = findOriginalTemplateName(msg);

        log.info(
                "Template information resolved. Company={}, templateName={}",
                company.getId(),
                templateName
        );

        List<BotFlowEntity> flows =
                flowRepo.findByCompany_IdAndActiveTrueOrderByUpdatedAtDesc(
                        company.getId()
                );

        if (flows == null || flows.isEmpty()) {
            log.warn(
                    "No active bot flows found for company {}",
                    company.getId()
            );
            return;
        }

        log.info(
                "Found {} active bot flows for company {}",
                flows.size(),
                company.getId()
        );

        for (BotFlowEntity flow : flows) {

            try {

                // keyword bots have no template; they never start from a button
                if (flow.getTemplateId() == null) {
                    continue;
                }

                if (templateName != null
                        && flow.getTemplateName() != null
                        && !templateName.equalsIgnoreCase(flow.getTemplateName())) {

                    continue;
                }

                Graph graph = parse(flow.getGraphJson());

                TriggerMatch match = findTrigger(
                        graph,
                        buttonText,
                        buttonPayload
                );

                if (match == null) {
                    continue;
                }

                log.info(
                        "Matching bot flow found. Company={}, flowId={}, flowName={}, nodeId={}",
                        company.getId(),
                        flow.getId(),
                        flow.getName(),
                        match.nodeId()
                );

                BotSessionEntity session = session(
                        company.getId(),
                        from
                );

                Map<String, String> vars = new HashMap<>();

                vars.put("phone", from);
                vars.put("button", buttonText);
                vars.put("button_payload", buttonPayload);

                if (!match.buttonTitle().isBlank()) {
                    vars.put("last_choice", match.buttonTitle());
                }

                session.setFlowId(flow.getId());
                session.setCurrentNodeId(null);
                session.setWaitingFor("NONE");

                putVars(session, vars);

                String startNode = resolveTemplateStart(
                        graph,
                        match
                );

                if (startNode == null) {
                    log.warn(
                            "No outgoing connection found for flow {} and button '{}'",
                            flow.getId(),
                            buttonText
                    );
                    return;
                }

                run(
                        company,
                        graph,
                        session,
                        from,
                        startNode
                );

                return;

            } catch (Exception e) {

                log.error(
                        "Could not process flow {} for company {}",
                        flow.getId(),
                        company.getId(),
                        e
                );

                throw e;
            }
        }

        log.warn(
                "No active bot flow matched button '{}' / payload '{}' for company {}",
                buttonText,
                buttonPayload,
                company.getId()
        );
    }

    private void sendText(Company company, String to, String text) {
        String waId = client.sendText(company, to, text);
        record(company, to, "TEXT", text, null, null, null, waId);
    }

    private List<InboxButtonDto> asButtons(String type, List<BotMessageSender.Option> options) {
        return options.stream()
                .map(o -> new InboxButtonDto(type, o.title(), o.id()))
                .toList();
    }

    private void record(
            Company company,
            String to,
            String type,
            String text,
            List<InboxButtonDto> buttons,
            String headerType,
            String headerMediaUrl,
            String whatsappMessageId
    ) {
        try {
            WhatsappEntity out = new WhatsappEntity();

            out.setCompany(company);
            out.setRecipientPhone(to);
            out.setRecipientName(
                    whatsappRepo
                            .findFirstByRecipientPhoneAndDirectionOrderByCreatedAtDesc(to, "INBOUND")
                            .map(WhatsappEntity::getRecipientName)
                            .orElse(to));
            out.setDirection("OUTBOUND");
            out.setMessageType(type);
            out.setMessage(text);
            out.setStatus("SENT");
            out.setSentAt(LocalDateTime.now(ZoneId.of("Asia/Kolkata")));
            out.setWhatsappMessageId(whatsappMessageId);
            out.setHeaderType(headerType);
            out.setHeaderMediaUrl(headerMediaUrl);
            out.setMimeType("IMAGE".equals(headerType) ? "image/jpeg" : null);

            if (buttons != null && !buttons.isEmpty()) {
                out.setButtonsJson(mapper.writeValueAsString(buttons));
            }

            whatsappRepo.save(out);

        } catch (Exception e) {
            log.warn("Could not save bot message to inbox. phone={}", to, e);
        }
    }

    private String findOriginalTemplateName(JsonNode msg) {

        String contextId = str(msg.path("context"), "id").trim();

        if (contextId.isBlank()) {
            return null;
        }

        try {

            Optional<WhatsappEntity> original =
                    whatsappRepo.findFirstByWhatsappMessageId(contextId);

            return original
                    .map(WhatsappEntity::getTemplateName)
                    .filter(name -> !name.isBlank())
                    .orElse(null);

        } catch (Exception e) {

            log.warn(
                    "Could not resolve original template for WhatsApp message {}",
                    contextId,
                    e
            );

            return null;
        }
    }

    private TriggerMatch findTrigger(
            Graph graph,
            String buttonText,
            String buttonPayload
    ) {

        for (Map.Entry<String, JsonNode> entry : graph.nodes().entrySet()) {

            JsonNode node = entry.getValue();

            if (!"trigger".equals(nodeType(node))) {
                continue;
            }

            JsonNode data = node.path("data");

            String configuredText =
                    str(data, "buttonText").trim();

            String configuredPayload =
                    str(data, "buttonPayload").trim();

            boolean textMatches =
                    !configuredText.isBlank()
                            && configuredText.equalsIgnoreCase(buttonText);

            boolean payloadMatches =
                    !configuredPayload.isBlank()
                            && configuredPayload.equalsIgnoreCase(buttonPayload);

            if (textMatches || payloadMatches) {

                return new TriggerMatch(
                        entry.getKey(),
                        "",
                        configuredText
                );
            }
        }

        for (Map.Entry<String, JsonNode> entry : graph.nodes().entrySet()) {

            JsonNode node = entry.getValue();

            if (!"template".equals(nodeType(node))) {
                continue;
            }

            JsonNode buttons = node.path("data").path("buttons");

            if (!buttons.isArray()) {
                continue;
            }

            for (JsonNode b : buttons) {

                String id = str(b, "id").trim();
                String title = str(b, "title").trim();
                String payload = str(b, "payload").trim();

                boolean matches =
                        equalsIgnoreCase(buttonText, title)
                                || equalsIgnoreCase(buttonPayload, id)
                                || equalsIgnoreCase(buttonPayload, payload)
                                || equalsIgnoreCase(buttonText, id);

                if (matches) {

                    log.info(
                            "Template node button matched. nodeId={}, buttonId={}, title={}",
                            entry.getKey(),
                            id,
                            title
                    );

                    return new TriggerMatch(
                            entry.getKey(),
                            id.isBlank() ? payload : id,
                            title
                    );
                }
            }
        }

        return null;
    }


    private String resolveTemplateStart(
            Graph graph,
            TriggerMatch match
    ) {

        JsonNode node = graph.nodes().get(match.nodeId());

        if (node == null) {
            return null;
        }

        String type = nodeType(node);

        if ("trigger".equals(type)) {

            String next = nextEdge(graph, match.nodeId(), "out");

            if (next == null) {
                next = nextEdge(graph, match.nodeId(), "default");
            }

            return next;
        }

        if ("template".equals(type)) {

            if (!match.buttonId().isBlank()) {

                String next = nextEdge(
                        graph,
                        match.nodeId(),
                        match.buttonId()
                );

                if (next != null) {
                    return next;
                }

                next = nextEdge(
                        graph,
                        match.nodeId(),
                        "button-" + match.buttonId()
                );

                if (next != null) {
                    return next;
                }
            }

            String next = nextEdge(graph, match.nodeId(), "out");

            if (next == null) {
                next = nextEdge(graph, match.nodeId(), "default");
            }

            if (next != null) {
                return next;
            }

            return match.nodeId();
        }

        return match.nodeId();
    }

    private void onInteractive(
            Company company,
            String from,
            JsonNode msg
    ) throws Exception {

        JsonNode interactive = msg.path("interactive");

        String kind = str(interactive, "type").trim();

        if (kind.isBlank()) {
            log.warn("Interactive message has no type from {}", from);
            return;
        }

        JsonNode reply = interactive.path(kind);

        String choiceId = str(reply, "id").trim();
        String choiceTitle = str(reply, "title").trim();

        if (choiceId.isBlank() && choiceTitle.isBlank()) {
            log.warn(
                    "Interactive reply has no id or title. Company={}, phone={}",
                    company.getId(),
                    from
            );
            return;
        }

        Optional<BotSessionEntity> opt =
                sessionRepo.findByCompanyIdAndPhone(
                        company.getId(),
                        from
                );

        if (opt.isEmpty()) {

            log.debug(
                    "No bot session found for interactive reply from {}",
                    from
            );

            return;
        }

        BotSessionEntity session = opt.get();

        if (!"CHOICE".equals(session.getWaitingFor())) {

            log.debug(
                    "Bot session is not waiting for a choice. Company={}, phone={}, waitingFor={}",
                    company.getId(),
                    from,
                    session.getWaitingFor()
            );

            return;
        }

        BotFlowEntity flow = activeFlow(company, session);

        if (flow == null) {

            log.warn(
                    "Active flow not found for bot session {}",
                    session.getId()
            );

            endSession(session);
            return;
        }

        Graph graph = parse(flow.getGraphJson());

        String current = session.getCurrentNodeId();

        log.info(
                "Interactive reply received. Company={}, flowId={}, currentNode={}, choiceId={}, choiceTitle={}",
                company.getId(),
                flow.getId(),
                current,
                choiceId,
                choiceTitle
        );

        String next = nextEdge(
                graph,
                current,
                choiceId
        );

        if (next == null && !choiceTitle.isBlank()) {

            next = nextEdge(
                    graph,
                    current,
                    choiceTitle
            );
        }

        if (next == null) {
            next = nextEdge(
                    graph,
                    current,
                    "default"
            );
        }

        Map<String, String> vars = vars(session);

        vars.put("last_choice", choiceTitle);
        vars.put("last_choice_id", choiceId);

        putVars(session, vars);

        if (next == null) {

            log.warn(
                    "No outgoing edge found for choice '{}' in flow {} at node {}",
                    choiceId,
                    flow.getId(),
                    current
            );

            sendText(
                    company,
                    from,
                    "Please select one of the available options."
            );

            return;
        }

        run(
                company,
                graph,
                session,
                from,
                next
        );
    }

    private void onText(
            Company company,
            String from,
            JsonNode msg
    ) throws Exception {

        String body = str(msg.path("text"), "body").trim();

        if (body.isBlank()) {
            return;
        }

        Optional<BotSessionEntity> opt =
                sessionRepo.findByCompanyIdAndPhone(
                        company.getId(),
                        from
                );

        String waitingFor = opt
                .map(BotSessionEntity::getWaitingFor)
                .orElse("NONE");

        // ---- KEYWORD TRIGGER -------------------------------------------
        // Works with or without a template. Always starts the matching flow,
        // even if another flow is running, EXCEPT while the customer is
        // answering an "input" question (so e.g. an email isn't hijacked).
        if (!"INPUT".equals(waitingFor)
                && tryKeywordTrigger(company, from, body)) {
            return;
        }
        // -----------------------------------------------------------------

        if (opt.isEmpty()) {
            log.debug(
                    "No active bot session for text message from {}",
                    from
            );
            return;
        }

        BotSessionEntity session = opt.get();

        // a running Wait timer is not affected by ordinary text
        if (waitingFor == null
                || "NONE".equals(waitingFor)
                || "DELAY".equals(waitingFor)) {
            return;
        }

        BotFlowEntity flow = activeFlow(company, session);

        if (flow == null) {

            log.warn(
                    "Flow not found for text input. Session={}, company={}",
                    session.getId(),
                    company.getId()
            );

            endSession(session);
            return;
        }

        Graph graph = parse(flow.getGraphJson());

        String current = session.getCurrentNodeId();

        JsonNode node = graph.nodes().get(current);

        if (node == null) {

            log.error(
                    "Current node {} not found in flow {}",
                    current,
                    flow.getId()
            );

            endSession(session);
            return;
        }

        log.info(
                "Text received for bot session. Company={}, flowId={}, nodeId={}, waitingFor={}",
                company.getId(),
                flow.getId(),
                current,
                waitingFor
        );

        if ("CHOICE".equals(waitingFor)) {

            String next = nextEdge(
                    graph,
                    current,
                    "default"
            );

            if (next != null) {

                Map<String, String> vars = vars(session);

                vars.put("last_text", body);

                putVars(session, vars);

                run(
                        company,
                        graph,
                        session,
                        from,
                        next
                );

            } else {

                sendText(
                        company,
                        from,
                        "Please select one of the available options."
                );
            }

            return;
        }

        if (!"INPUT".equals(waitingFor)) {
            return;
        }

        if (!"input".equals(nodeType(node))) {

            log.error(
                    "Session expected INPUT but current node type is {}. Flow={}, node={}",
                    nodeType(node),
                    flow.getId(),
                    current
            );

            endSession(session);
            return;
        }

        List<JsonNode> fields = inputFields(node.path("data"));

        Map<String, String> vars = vars(session);

        int index = Math.min(
                Integer.parseInt(vars.getOrDefault("_field", "0")),
                fields.size() - 1
        );

        JsonNode field = fields.get(index);

        String inputType = str(field, "inputType").trim();

        if (!valid(inputType, body)) {

            sendText(
                    company,
                    from,
                    "That doesn't look like a valid "
                            + (inputType.isBlank() ? "value" : inputType)
                            + ". Please try again."
            );

            return;
        }

        String variable = str(field, "variable").trim();

        vars.put(variable.isBlank() ? "answer" : variable, body);

        // more questions left: ask the next one and keep waiting
        if (index + 1 < fields.size()) {

            vars.put("_field", String.valueOf(index + 1));

            sendText(
                    company,
                    from,
                    render(str(fields.get(index + 1), "question"), vars)
            );

            park(session, vars, "INPUT", current);
            return;
        }

        // all questions answered
        vars.remove("_field");
        putVars(session, vars);

        String next = nextEdge(graph, current, "out");

        if (next == null) {

            log.info(
                    "Input node completed and no next node exists. Flow={}, node={}",
                    flow.getId(),
                    current
            );

            endSession(session);
            return;
        }

        run(company, graph, session, from, next);
    }

    private List<JsonNode> inputFields(JsonNode data) {
        List<JsonNode> list = new ArrayList<>();
        data.path("fields").forEach(list::add);
        if (list.isEmpty()) {
            list.add(data);
        }
        return list;
    }

    /**
     * Starts the flow linked to a matching keyword.
     * Returns true when a flow was started (the message is consumed).
     */
    private boolean tryKeywordTrigger(
            Company company,
            String from,
            String body
    ) throws Exception {

        Optional<KeywordMatchingService.KeywordMatch> match =
                keywordMatcher.match(company.getId(), body);

        if (match.isEmpty()) {
            return false;
        }

        BotFlowEntity flow = match.get().flow();

        Graph graph = parse(flow.getGraphJson());

        String startNode = resolveKeywordStart(graph);

        if (startNode == null) {
            log.warn(
                    "Keyword flow {} has no node to start from",
                    flow.getId()
            );
            return false;
        }

        BotSessionEntity session = session(company.getId(), from);

        Map<String, String> vars = new HashMap<>();

        vars.put("phone", from);
        vars.put("keyword", match.get().keyword());
        vars.put("last_text", body);

        session.setFlowId(flow.getId());
        session.setCurrentNodeId(null);
        session.setWaitingFor("NONE");

        putVars(session, vars);

        log.info(
                "Keyword trigger started flow {} ({}) for {}",
                flow.getId(),
                flow.getName(),
                from
        );

        run(
                company,
                graph,
                session,
                from,
                startNode
        );

        return true;
    }

    /**
     * First node after the flow's trigger node; falls back to a node
     * that has no incoming edge.
     */
    private String resolveKeywordStart(Graph graph) {

        // Keyword bots start from their own "keyword" node.
        for (Map.Entry<String, JsonNode> e : graph.nodes().entrySet()) {

            if ("keyword".equals(nodeType(e.getValue()))) {

                String next = nextEdge(graph, e.getKey(), "out");

                if (next != null) {
                    return next;
                }
            }
        }

        // Flows built in the canvas start from a "template" node whose edges
        // leave from the button handles (button-0, button-1 ...), so there is
        // no plain "out" edge. Start from the first connected button.
        for (Map.Entry<String, JsonNode> e : graph.nodes().entrySet()) {

            if (!"template".equals(nodeType(e.getValue()))) {
                continue;
            }

            JsonNode buttons = e.getValue().path("data").path("buttons");

            if (buttons.isArray()) {
                for (JsonNode b : buttons) {

                    String next = nextEdge(
                            graph,
                            e.getKey(),
                            str(b, "id").trim()
                    );

                    if (next != null) {
                        return next;
                    }
                }
            }

            String next = nextEdge(graph, e.getKey(), "out");

            if (next == null) {
                next = nextEdge(graph, e.getKey(), "default");
            }

            if (next != null) {
                return next;
            }
        }

        for (Map.Entry<String, JsonNode> e : graph.nodes().entrySet()) {

            if ("trigger".equals(nodeType(e.getValue()))) {

                String next = nextEdge(graph, e.getKey(), "out");

                if (next == null) {
                    next = nextEdge(graph, e.getKey(), "default");
                }

                if (next != null) {
                    return next;
                }
            }
        }

        Set<String> targets = new HashSet<>();

        for (JsonNode edge : graph.edges()) {
            targets.add(str(edge, "target").trim());
        }

        for (String id : graph.nodes().keySet()) {
            if (!targets.contains(id)) {
                return id;
            }
        }

        return null;
    }

    private boolean valid(String inputType, String value) {

        if (value == null || value.isBlank()) {
            return false;
        }

        return switch (inputType) {

            case "number" ->
                    NUMBER.matcher(value).matches();

            case "email" ->
                    EMAIL.matcher(value).matches();

            case "phone" ->
                    PHONE.matcher(
                            value.replaceAll("[\\s-]", "")
                    ).matches();

            default -> true;
        };
    }

    private void run(
            Company company,
            Graph graph,
            BotSessionEntity session,
            String to,
            String startId
    ) throws Exception {

        // cancels any older timer for this customer
        session.setWaitingFor("NONE");
        session.setResumeAt(null);
        session = sessionRepo.save(session);

        Map<String, String> vars = vars(session);

        String current = startId;

        int steps = 0;

        log.info(
                "Bot flow execution started. Company={}, flowId={}, startNode={}",
                company.getId(),
                session.getFlowId(),
                startId
        );

        while (current != null && steps < MAX_STEPS) {

            steps++;

            JsonNode node = graph.nodes().get(current);

            if (node == null) {

                log.error(
                        "Bot flow node not found. Flow={}, nodeId={}",
                        session.getFlowId(),
                        current
                );

                break;
            }

            String type = nodeType(node);

            JsonNode data = node.path("data");

            log.info(
                    "Executing bot node. Flow={}, nodeId={}, type={}, step={}",
                    session.getFlowId(),
                    current,
                    type,
                    steps
            );

            switch (type) {

                case "trigger", "keyword" -> {

                    current = nextEdge(
                            graph,
                            current,
                            "out"
                    );
                }

                case "template" -> {

                    String next = nextEdge(
                            graph,
                            current,
                            "out"
                    );

                    if (next == null) {
                        next = nextEdge(
                                graph,
                                current,
                                "default"
                        );
                    }

                    current = next;
                }

                case "text" -> {

                    String message = render(
                            str(data, "text"),
                            vars
                    );

                    if (!message.isBlank()) {

                        sendText(
                                company,
                                to,
                                message
                        );

                        pause();
                    }

                    current = nextEdge(
                            graph,
                            current,
                            "out"
                    );
                }

                case "delay" -> {

                    int count = Integer.parseInt(
                            vars.getOrDefault("_delays", "0")
                    ) + 1;

                    if (count > MAX_DELAYS) {
                        log.warn(
                                "Too many Wait blocks executed. Flow={}",
                                session.getFlowId()
                        );
                        current = null;
                        break;
                    }

                    vars.put("_delays", String.valueOf(count));

                    long seconds = delaySeconds(data);

                    if (seconds <= 0) {
                        current = nextEdge(graph, current, "out");
                        break;
                    }

                    session.setResumeAt(
                            LocalDateTime.now().plusSeconds(seconds)
                    );

                    park(
                            session,
                            vars,
                            "DELAY",
                            current
                    );

                    log.info(
                            "Bot session waiting {} seconds. Flow={}, node={}, phone={}",
                            seconds,
                            session.getFlowId(),
                            current,
                            to
                    );

                    return;
                }

                case "image" -> {

                    String url = str(data, "url").trim();

                    String caption = render(
                            str(data, "caption"),
                            vars
                    );

                    if (url.isBlank()) {

                        log.error(
                                "Image node has no URL. Flow={}, node={}",
                                session.getFlowId(),
                                current
                        );

                        current = null;
                        break;
                    }

                    sender.sendImage(
                            company,
                            to,
                            url,
                            caption
                    );

                    record(company, to, "IMAGE", caption, null, "IMAGE", url, null);

                    pause();

                    current = nextEdge(
                            graph,
                            current,
                            "out"
                    );
                }

                case "video" -> {

                    String url = str(data, "url").trim();

                    String caption = render(
                            str(data, "caption"),
                            vars
                    );

                    if (url.isBlank()) {

                        log.error(
                                "Video node has no URL. Flow={}, node={}",
                                session.getFlowId(),
                                current
                        );

                        current = null;
                        break;
                    }

                    sender.sendVideo(
                            company,
                            to,
                            url,
                            caption
                    );

                    record(
                            company,
                            to,
                            "VIDEO",
                            caption,
                            null,
                            "VIDEO",
                            url,
                            null
                    );

                    pause();

                    current = nextEdge(
                            graph,
                            current,
                            "out"
                    );
                }

                case "input" -> {

                    // always start from the first question
                    vars.put("_field", "0");

                    String question = render(
                            str(inputFields(data).get(0), "question"),
                            vars
                    );

                    sendText(company, to, question);

                    park(session, vars, "INPUT", current);

                    log.info(
                            "Bot session waiting for input. Flow={}, node={}, phone={}",
                            session.getFlowId(),
                            current,
                            to
                    );

                    return;
                }

                case "quickReply" -> {

                    String message = render(
                            str(data, "text"),
                            vars
                    );

                    List<BotMessageSender.Option> options =
                            options(data.path("buttons"));

                    if (options.isEmpty()) {

                        log.error(
                                "Quick reply node has no buttons. Flow={}, node={}",
                                session.getFlowId(),
                                current
                        );

                        current = null;
                        break;
                    }

                    sender.sendButtons(
                            company,
                            to,
                            message,
                            options
                    );

                    record(company, to, "INTERACTIVE", message,
                            asButtons("QUICK_REPLY", options), null, null, null);

                    park(
                            session,
                            vars,
                            "CHOICE",
                            current
                    );

                    log.info(
                            "Bot session waiting for quick reply. Flow={}, node={}, phone={}",
                            session.getFlowId(),
                            current,
                            to
                    );

                    return;
                }

                case "list" -> {

                    String message = render(
                            str(data, "text"),
                            vars
                    );

                    String buttonLabel =
                            str(data, "buttonLabel");

                    List<BotMessageSender.Option> options =
                            options(data.path("rows"));

                    if (options.isEmpty()) {

                        log.error(
                                "List node has no rows. Flow={}, node={}",
                                session.getFlowId(),
                                current
                        );

                        current = null;
                        break;
                    }

                    sender.sendList(
                            company,
                            to,
                            message,
                            buttonLabel,
                            options
                    );

                    record(company, to, "INTERACTIVE", message,
                            asButtons("LIST_ROW", options), null, null, null);

                    park(
                            session,
                            vars,
                            "CHOICE",
                            current
                    );

                    log.info(
                            "Bot session waiting for list selection. Flow={}, node={}, phone={}",
                            session.getFlowId(),
                            current,
                            to
                    );

                    return;
                }

                case "condition" -> {

                    boolean result = test(
                            data,
                            vars
                    );

                    String handle = result ? "true" : "false";

                    log.info(
                            "Bot condition evaluated. Flow={}, node={}, result={}, handle={}",
                            session.getFlowId(),
                            current,
                            result,
                            handle
                    );

                    current = nextEdge(
                            graph,
                            current,
                            handle
                    );
                }

                default -> {

                    log.error(
                            "Unsupported bot node type '{}'. Flow={}, node={}",
                            type,
                            session.getFlowId(),
                            current
                    );

                    current = null;
                }
            }
        }

        if (steps >= MAX_STEPS && current != null) {

            log.error(
                    "Bot flow stopped because maximum execution steps ({}) were reached. Flow={}",
                    MAX_STEPS,
                    session.getFlowId()
            );
        }

        putVars(session, vars);

        endSession(session);

        log.info(
                "Bot flow execution finished. Company={}, flowId={}, phone={}, steps={}",
                company.getId(),
                session.getFlowId(),
                to,
                steps
        );
    }

    private long delaySeconds(JsonNode data) {

        long duration = data.path("duration").asLong(0);

        return switch (str(data, "unit")) {
            case "minutes" -> duration * 60;
            case "hours" -> duration * 3600;
            default -> duration;
        };
    }

    private boolean test(
            JsonNode data,
            Map<String, String> vars
    ) {

        String variable =
                str(data, "variable").trim();

        String left =
                vars.getOrDefault(variable, "").trim();

        String right = render(
                str(data, "value"),
                vars
        ).trim();

        String operator =
                str(data, "operator").trim();

        return switch (operator) {

            case "equals" ->
                    left.equalsIgnoreCase(right);

            case "not_equals" ->
                    !left.equalsIgnoreCase(right);

            case "contains" ->
                    left.toLowerCase().contains(
                            right.toLowerCase()
                    );

            case "gt" ->
                    num(left) > num(right);

            case "lt" ->
                    num(left) < num(right);

            default -> false;
        };
    }

    private double num(String value) {

        try {
            return Double.parseDouble(value);

        } catch (Exception e) {
            return Double.NaN;
        }
    }

    private List<BotMessageSender.Option> options(JsonNode array) {

        List<BotMessageSender.Option> result =
                new ArrayList<>();

        if (array == null || !array.isArray()) {
            return result;
        }

        Set<String> ids = new HashSet<>();

        for (JsonNode option : array) {

            String id = str(option, "id").trim();
            String title = str(option, "title").trim();

            if (id.isBlank() || title.isBlank()) {
                continue;
            }

            if (!ids.add(id)) {
                continue;
            }

            result.add(
                    new BotMessageSender.Option(
                            id,
                            title
                    )
            );
        }

        return result;
    }

    private BotFlowEntity activeFlow(
            Company company,
            BotSessionEntity session
    ) {

        if (session.getFlowId() == null) {
            return null;
        }

        return flowRepo.findByIdAndCompany_Id(
                        session.getFlowId(),
                        company.getId()
                )
                .filter(BotFlowEntity::isActive)
                .orElse(null);
    }

    private BotSessionEntity session(
            Long companyId,
            String phone
    ) {

        return sessionRepo.findByCompanyIdAndPhone(
                        companyId,
                        phone
                )
                .orElseGet(() -> {

                    BotSessionEntity session =
                            new BotSessionEntity();

                    session.setCompanyId(companyId);
                    session.setPhone(phone);
                    session.setWaitingFor("NONE");
                    session.setVariablesJson("{}");

                    return session;
                });
    }

    private void park(
            BotSessionEntity session,
            Map<String, String> vars,
            String waitingFor,
            String nodeId
    ) {

        putVars(session, vars);

        if (!"DELAY".equals(waitingFor)) {
            session.setResumeAt(null);
        }

        session.setWaitingFor(waitingFor);
        session.setCurrentNodeId(nodeId);

        sessionRepo.save(session);
    }

    private void endSession(BotSessionEntity session) {

        session.setWaitingFor("NONE");
        session.setCurrentNodeId(null);
        session.setResumeAt(null);

        sessionRepo.save(session);
    }

    private Map<String, String> vars(BotSessionEntity session) {

        try {

            String json = session.getVariablesJson();

            if (json == null || json.isBlank()) {
                return new HashMap<>();
            }

            Map<String, String> values = mapper.readValue(
                    json,
                    new TypeReference<Map<String, String>>() {
                    }
            );

            return values != null
                    ? new HashMap<>(values)
                    : new HashMap<>();

        } catch (Exception e) {

            log.warn(
                    "Could not read variables for bot session {}",
                    session.getId(),
                    e
            );

            return new HashMap<>();
        }
    }

    private void putVars(
            BotSessionEntity session,
            Map<String, String> vars
    ) {

        try {

            session.setVariablesJson(
                    mapper.writeValueAsString(vars)
            );

        } catch (JsonProcessingException e) {

            throw new IllegalStateException(
                    "Could not store bot variables",
                    e
            );
        }
    }

    private Graph parse(String json) throws JsonProcessingException {

        if (json == null || json.isBlank()) {
            throw new IllegalArgumentException(
                    "Bot flow graph JSON is empty"
            );
        }

        JsonNode root = mapper.readTree(json);

        JsonNode nodesArray = root.path("nodes");
        JsonNode edgesArray = root.path("edges");

        if (!nodesArray.isArray() || !edgesArray.isArray()) {
            throw new IllegalArgumentException(
                    "Bot flow graph must contain nodes and edges arrays"
            );
        }

        Map<String, JsonNode> nodes =
                new HashMap<>();

        for (JsonNode node : nodesArray) {

            String id = str(node, "id").trim();

            if (id.isBlank()) {
                continue;
            }

            nodes.put(id, node);
        }

        List<JsonNode> edges =
                new ArrayList<>();

        edgesArray.forEach(edges::add);

        log.debug(
                "Bot graph parsed. Nodes={}, edges={}",
                nodes.size(),
                edges.size()
        );

        return new Graph(
                nodes,
                edges
        );
    }

    private String nextEdge(
            Graph graph,
            String source,
            String handle
    ) {

        if (source == null || source.isBlank()) {
            return null;
        }

        if (handle == null || handle.isBlank()) {
            handle = "out";
        }

        for (JsonNode edge : graph.edges()) {

            String edgeSource =
                    str(edge, "source");

            if (!source.equals(edgeSource)) {
                continue;
            }

            String sourceHandle =
                    str(edge, "sourceHandle").trim();

            if (sourceHandle.isBlank()) {
                sourceHandle = "out";
            }

            if (handleMatches(sourceHandle, handle)) {

                String target =
                        str(edge, "target").trim();

                if (!target.isBlank()) {

                    log.debug(
                            "Bot edge matched. source={}, handle={}, target={}",
                            source,
                            handle,
                            target
                    );

                    return target;
                }
            }
        }

        return null;
    }

    private boolean handleMatches(
            String actual,
            String expected
    ) {

        if (actual.equalsIgnoreCase(expected)) {
            return true;
        }

        return actual.equalsIgnoreCase("button-" + expected)
                || actual.equalsIgnoreCase("button_" + expected)
                || actual.equalsIgnoreCase("option-" + expected)
                || actual.equalsIgnoreCase("option_" + expected);
    }

    private String nodeType(JsonNode node) {

        String type = str(node, "type").trim();

        if (!type.isBlank()) {
            return type;
        }

        return str(node.path("data"), "type").trim();
    }

    private String render(
            String text,
            Map<String, String> vars
    ) {

        if (text == null || text.isBlank()) {
            return "";
        }

        Matcher matcher = VAR.matcher(text);

        StringBuilder output =
                new StringBuilder();

        while (matcher.find()) {

            String variable =
                    matcher.group(1);

            String value =
                    vars.getOrDefault(variable, "");

            matcher.appendReplacement(
                    output,
                    Matcher.quoteReplacement(value)
            );
        }

        matcher.appendTail(output);

        return output.toString();
    }

    private static String str(
            JsonNode node,
            String field
    ) {

        if (node == null || node.isMissingNode() || node.isNull()) {
            return "";
        }

        JsonNode value = node.get(field);

        if (value == null || value.isNull()) {
            return "";
        }

        return value.asText("");
    }

    private boolean equalsIgnoreCase(
            String first,
            String second
    ) {

        return first != null
                && second != null
                && !first.isBlank()
                && first.equalsIgnoreCase(second);
    }

    private void pause() {

        try {

            Thread.sleep(SEND_GAP_MS);

        } catch (InterruptedException e) {

            Thread.currentThread().interrupt();

            log.warn("Bot execution delay interrupted");
        }
    }
}