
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

    private record Graph(
            Map<String, JsonNode> nodes,
            List<JsonNode> edges
    ) {
    }

    /**
     * The node where the flow should start after a template button is clicked.
     */
    private record TriggerMatch(
            String nodeId,
            String buttonId,
            String buttonTitle
    ) {
    }

    // ============================================================
    // WEBHOOK ENTRY POINT
    // ============================================================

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

    // ============================================================
    // INCOMING MESSAGE ROUTING
    // ============================================================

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

    // ============================================================
    // 1. TEMPLATE QUICK REPLY -> START FLOW
    // ============================================================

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

        // Find the template name using the original outgoing WhatsApp message.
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

                // If the original template is known, avoid starting a flow
                // belonging to another template.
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

                /*
                 * If a template node has a button-specific outgoing edge,
                 * start at its connected node.
                 *
                 * Otherwise start at the matching trigger/template node.
                 */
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

    /**
     * Finds the name of the template that originally generated the
     * customer's Quick Reply.
     */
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

    /**
     * Matches either:
     *
     * 1. A trigger node with data.buttonText.
     * 2. A template node with data.buttons.
     *
     * Incoming WhatsApp button text and payload are both considered.
     */
    private TriggerMatch findTrigger(
            Graph graph,
            String buttonText,
            String buttonPayload
    ) {

        // First check normal trigger nodes.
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

        // Then check template nodes and their Quick Reply buttons.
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

    /**
     * Resolves the first node to execute after the customer clicks a
     * template Quick Reply.
     */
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

            // First try the button-specific connection.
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

            // Then try the standard outgoing connection.
            String next = nextEdge(graph, match.nodeId(), "out");

            if (next == null) {
                next = nextEdge(graph, match.nodeId(), "default");
            }

            if (next != null) {
                return next;
            }

            // Allow the executor to process the template node itself.
            return match.nodeId();
        }

        return match.nodeId();
    }

    // ============================================================
    // 2. INTERACTIVE BUTTON / LIST REPLY -> CONTINUE FLOW
    // ============================================================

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

        // Match by WhatsApp reply ID first.
        String next = nextEdge(
                graph,
                current,
                choiceId
        );

        // Some graph builders use the displayed title as the handle.
        if (next == null && !choiceTitle.isBlank()) {

            next = nextEdge(
                    graph,
                    current,
                    choiceTitle
            );
        }

        // Fallback path.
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

            sender.sendText(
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

    // ============================================================
    // 3. TEXT MESSAGE -> INPUT NODE
    // ============================================================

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

        if (opt.isEmpty()) {
            log.debug(
                    "No active bot session for text message from {}",
                    from
            );
            return;
        }

        BotSessionEntity session = opt.get();

        String waitingFor = session.getWaitingFor();

        if (waitingFor == null || "NONE".equals(waitingFor)) {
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

        // If the customer types instead of selecting a button,
        // follow the default branch when one exists.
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

                sender.sendText(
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

        JsonNode data = node.path("data");

        String inputType = str(data, "inputType").trim();

        if (!valid(inputType, body)) {

            sender.sendText(
                    company,
                    from,
                    "That doesn't look like a valid "
                            + (inputType.isBlank() ? "value" : inputType)
                            + ". Please try again."
            );

            return;
        }

        String variable = str(data, "variable").trim();

        if (variable.isBlank()) {
            variable = "answer";
        }

        Map<String, String> vars = vars(session);

        vars.put(variable, body);

        putVars(session, vars);

        String next = nextEdge(
                graph,
                current,
                "out"
        );

        if (next == null) {

            log.info(
                    "Input node completed and no next node exists. Flow={}, node={}",
                    flow.getId(),
                    current
            );

            endSession(session);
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

    // ============================================================
    // INPUT VALIDATION
    // ============================================================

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

    // ============================================================
    // FLOW EXECUTOR
    // ============================================================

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

                // ------------------------------------------------
                // TRIGGER NODE
                // ------------------------------------------------

                case "trigger" -> {

                    current = nextEdge(
                            graph,
                            current,
                            "out"
                    );
                }

                // ------------------------------------------------
                // TEMPLATE NODE
                // ------------------------------------------------

                case "template" -> {

                    /*
                     * The customer already received this template.
                     * Do not send it again.
                     *
                     * Continue through its outgoing connection.
                     */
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

                // ------------------------------------------------
                // TEXT NODE
                // ------------------------------------------------

                case "text" -> {

                    String message = render(
                            str(data, "text"),
                            vars
                    );

                    if (!message.isBlank()) {

                        sender.sendText(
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

                // ------------------------------------------------
                // IMAGE NODE
                // ------------------------------------------------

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

                    pause();

                    current = nextEdge(
                            graph,
                            current,
                            "out"
                    );
                }
                
                case "input" -> {

                    String question = render(
                            str(data, "question"),
                            vars
                    );

                    sender.sendText(
                            company,
                            to,
                            question
                    );

                    park(
                            session,
                            vars,
                            "INPUT",
                            current
                    );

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

        session.setWaitingFor(waitingFor);
        session.setCurrentNodeId(nodeId);

        sessionRepo.save(session);
    }

    private void endSession(BotSessionEntity session) {

        session.setWaitingFor("NONE");
        session.setCurrentNodeId(null);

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
