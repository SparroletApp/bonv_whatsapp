package com.example.whatsapp.service;

import com.example.whatsapp.dto.botdto.BotCompanyIdDto;
import com.example.whatsapp.dto.botdto.BotFlowLimitDto;
import com.example.whatsapp.dto.botdto.BotFlowRequestDto;
import com.example.whatsapp.dto.botdto.BotFlowResponseDto;
import com.example.whatsapp.entity.BotFlowEntity;
import com.example.whatsapp.entity.Company;
import com.example.whatsapp.entity.SubscriptionEntity;
import com.example.whatsapp.entity.TemplateEntity;
import com.example.whatsapp.repository.BotFlowRepository;
import com.example.whatsapp.repository.CompanyRepository;
import com.example.whatsapp.repository.SubscriptionRepository;
import com.example.whatsapp.repository.TemplateRepository;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
public class BotFlowService {

    private static final Set<String> NODE_TYPES = Set.of(
            "trigger",
            "template",
            "keyword",
            "text",
            "image",
            "video",
            "quickReply",
            "list",
            "input",
            "condition",
            "delay"
    );

    private static final long MAX_WAIT_SECONDS = 23 * 60 * 60;

    private static final Set<String> INPUT_TYPES =
            Set.of("text", "number", "email", "phone");

    private static final Set<String> OPERATORS =
            Set.of("equals", "not_equals", "contains", "gt", "lt");

    private static final Set<String> KEYWORD_MATCH =
            Set.of("CONTAINS", "EXACT", "STARTS_WITH");

    private static final Pattern VAR_NAME =
            Pattern.compile("^[a-zA-Z_][a-zA-Z0-9_]{0,39}$");

    private final BotFlowRepository flowRepo;
    private final CompanyRepository companyRepo;
    private final TemplateRepository templateRepo;
    private final SubscriptionRepository subscriptionRepository;
    private final ObjectMapper mapper;


    @Transactional(readOnly = true)
    public List<BotFlowResponseDto> list(BotCompanyIdDto request) {

        Long companyId = request.getCompanyId();

        return flowRepo.findByCompany_IdOrderByUpdatedAtDesc(companyId)
                .stream()
                .map(this::map)
                .toList();
    }

    @Transactional(readOnly = true)
    public BotFlowResponseDto get(Long companyId, Long id) {
        return map(load(companyId, id));
    }

    /**
     * Creates a bot.
     * - templateId given  -> template bot (starts from a template button)
     * - templateId null   -> keyword bot (must contain a "keyword" start node)
     */
    @Transactional
    public BotFlowResponseDto create(BotFlowRequestDto r) {
        Long companyId = r.companyId();
        Company company = companyRepo.findById(companyId)
                .orElseThrow(() ->
                        new IllegalArgumentException("Company not found: " + companyId));

        TemplateEntity template = null;

        if (r.templateId() != null) {
            template = templateRepo.findById(r.templateId())
                    .orElseThrow(() ->
                            new IllegalArgumentException("Template not found"));
            if (template.getCompany() == null
                    || !companyId.equals(template.getCompany().getId())) {
                throw new IllegalArgumentException(
                        "Template does not belong to this company"
                );
            }
        } else if (!hasKeywordNode(r.graphJson())) {
            throw new IllegalArgumentException(
                    "A bot without a template needs a keyword start block"
            );
        }

        validateBotFlowLimit(companyId);
        validateGraph(r.graphJson());

        BotFlowEntity flow = new BotFlowEntity();
        flow.setCompany(company);
        flow.setName(r.name().trim());
        flow.setTemplateId(template == null ? null : template.getId());
        flow.setTemplateName(template == null ? null : template.getName());
        flow.setGraphJson(r.graphJson());
        flow.setActive(r.active() == null || r.active());
        return map(flowRepo.save(flow));
    }

    @Transactional
    public BotFlowResponseDto update(Long id, BotFlowRequestDto r) {
        Long companyId = r.companyId();
        BotFlowEntity flow = load(companyId, id);
        validateGraph(r.graphJson());
        flow.setName(r.name().trim());
        flow.setGraphJson(r.graphJson());
        if (r.active() != null) {
            flow.setActive(r.active());
        }
        return map(flowRepo.save(flow));
    }

    @Transactional
    public BotFlowResponseDto setActive(Long companyId, Long id, boolean active) {
        BotFlowEntity flow = load(companyId, id);
        flow.setActive(active);
        return map(flowRepo.save(flow));
    }

    @Transactional
    public void delete(Long companyId, Long id) {
        flowRepo.delete(load(companyId, id));
    }


    private void validateBotFlowLimit(Long companyId) {

        SubscriptionEntity subscription = subscriptionRepository
                .findFirstByCompanyIdAndStatusAndEndDateAfterOrderByEndDateDesc(
                        companyId,
                        SubscriptionEntity.Status.ACTIVE,
                        LocalDateTime.now()
                )
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.FORBIDDEN,
                        "You do not have an active subscription. Please subscribe to a plan."
                ));

        if (subscription.getPlan() == null) {
            throw new ResponseStatusException(
                    HttpStatus.INTERNAL_SERVER_ERROR,
                    "No plan is associated with your active subscription."
            );
        }
        Integer botFlowLimit = subscription.getPlan().getBotFlowLimit();
        if (botFlowLimit == null) {
            throw new ResponseStatusException(
                    HttpStatus.INTERNAL_SERVER_ERROR,
                    "Bot flow limit is not configured for your subscription plan."
            );
        }
        if (botFlowLimit == -1) {
            return;
        }
        if (botFlowLimit < -1) {
            throw new ResponseStatusException(
                    HttpStatus.INTERNAL_SERVER_ERROR,
                    "Invalid bot flow limit configuration."
            );
        }
        long currentFlowCount = flowRepo.countByCompany_Id(companyId);
        if (currentFlowCount >= botFlowLimit) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "You have reached your bot flow limit of "
                            + botFlowLimit
                            + ". Please upgrade your subscription to create more bot flows."
            );
        }
    }

    @Transactional(readOnly = true)
    public BotFlowLimitDto limitInfo(Long companyId) {

        SubscriptionEntity subscription = subscriptionRepository
                .findFirstByCompanyIdAndStatusAndEndDateAfterOrderByEndDateDesc(
                        companyId,
                        SubscriptionEntity.Status.ACTIVE,
                        LocalDateTime.now()
                )
                .orElse(null);

        long used = flowRepo.countByCompany_Id(companyId);

        if (subscription == null
                || subscription.getPlan() == null
                || subscription.getPlan().getBotFlowLimit() == null) {
            return new BotFlowLimitDto("No active plan", 0, used, false, true);
        }

        int limit = subscription.getPlan().getBotFlowLimit();
        boolean unlimited = limit == -1;

        return new BotFlowLimitDto(
                subscription.getPlan().getPlanName(),
                limit,
                used,
                unlimited,
                !unlimited && used >= limit
        );
    }


    private BotFlowEntity load(Long companyId, Long id) {
        return flowRepo.findByIdAndCompany_Id(id, companyId)
                .orElseThrow(() -> new IllegalArgumentException("Bot flow not found: " + id));
    }

    private BotFlowResponseDto map(BotFlowEntity f) {
        return new BotFlowResponseDto(
                f.getId(),
                f.getName(),
                f.getTemplateId(),
                f.getTemplateName(),
                f.isActive(),
                f.getGraphJson(),
                f.getCreatedAt(),
                f.getUpdatedAt(),
                f.getCompany().getId()
        );
    }

    private static String str(JsonNode n, String field) {
        JsonNode v = n.get(field);
        return v == null || v.isNull() ? "" : v.asText();
    }

    private static String need(JsonNode data, String field, int max, String label) {
        String v = str(data, field).trim();
        if (v.isEmpty()) {
            throw new IllegalArgumentException(label + " is required");
        }
        if (v.length() > max) {
            throw new IllegalArgumentException(label + " is too long (max " + max + " characters)");
        }
        return v;
    }

    private boolean hasKeywordNode(String json) {
        try {
            for (JsonNode n : mapper.readTree(json).path("nodes")) {
                if ("keyword".equals(n.path("type").asText())) {
                    return true;
                }
            }
        } catch (Exception ignored) {
        }
        return false;
    }

    private void validateGraph(String json) {

        JsonNode root;

        try {
            root = mapper.readTree(json);
        } catch (JsonProcessingException e) {
            throw new IllegalArgumentException("Flow data is not valid JSON");
        }

        JsonNode nodes = root.path("nodes");
        JsonNode edges = root.path("edges");

        if (!nodes.isArray() || !edges.isArray()) {
            throw new IllegalArgumentException("Flow must contain nodes and edges");
        }

        if (nodes.size() > 100) {
            throw new IllegalArgumentException("A flow can have at most 100 nodes");
        }

        Set<String> ids = new HashSet<>();

        for (JsonNode node : nodes) {

            String id = str(node, "id");
            String type = str(node, "type");
            JsonNode data = node.path("data");

            if (id.isBlank() || !ids.add(id)) {
                throw new IllegalArgumentException("Every node needs a unique id");
            }

            if (!NODE_TYPES.contains(type)) {
                throw new IllegalArgumentException("Unsupported node type: " + type);
            }

            switch (type) {

                case "template" -> {
                    need(data, "templateName", 255, "Template name");

                    JsonNode buttons = data.path("buttons");

                    if (!buttons.isArray() || buttons.isEmpty()) {
                        throw new IllegalArgumentException(
                                "Template must contain at least one Quick Reply button"
                        );
                    }

                    if (buttons.size() > 10) {
                        throw new IllegalArgumentException(
                                "Template can have at most 10 buttons"
                        );
                    }

                    Set<String> buttonIds = new HashSet<>();

                    for (JsonNode button : buttons) {

                        String buttonId = str(button, "id").trim();

                        if (buttonId.isEmpty() || !buttonIds.add(buttonId)) {
                            throw new IllegalArgumentException(
                                    "Template button has an invalid or duplicate id"
                            );
                        }

                        need(button, "title", 20, "Template button title");
                    }
                }

                case "trigger" ->
                        need(data, "buttonText", 100, "Trigger button text");

                case "keyword" -> {
                    need(data, "keywords", 500, "Keywords");
                    String matchType = str(data, "matchType");
                    if (!matchType.isBlank() && !KEYWORD_MATCH.contains(matchType)) {
                        throw new IllegalArgumentException("Unsupported keyword match type");
                    }
                }

                case "text" ->
                        need(data, "text", 4096, "Text message");

                case "image" -> {
                    String url = need(data, "url", 1000, "Image URL");
                    if (!url.toLowerCase().startsWith("https://")) {
                        throw new IllegalArgumentException("Image URL must start with https://");
                    }
                    if (str(data, "caption").length() > 1024) {
                        throw new IllegalArgumentException("Image caption is too long (max 1024)");
                    }
                }

                case "video" -> {
                    String url = need(data, "url", 1000, "Video URL");

                    if (!url.toLowerCase().startsWith("https://")) {
                        throw new IllegalArgumentException(
                                "Video URL must start with https://"
                        );
                    }

                    if (str(data, "caption").length() > 1024) {
                        throw new IllegalArgumentException(
                                "Video caption is too long (max 1024)"
                        );
                    }
                }

                case "quickReply" -> {
                    need(data, "text", 1024, "Quick reply message");
                    validateOptions(data.path("buttons"), 3, 20, "Quick reply button");
                }

                case "list" -> {
                    need(data, "text", 1024, "List message");
                    need(data, "buttonLabel", 20, "List button label");
                    validateOptions(data.path("rows"), 10, 24, "List row");
                }

                case "input" -> {
                    need(data, "question", 4096, "Question");
                    String variable = str(data, "variable").trim();
                    if (!VAR_NAME.matcher(variable).matches()) {
                        throw new IllegalArgumentException(
                                "Variable name must use letters, numbers and underscores only"
                        );
                    }
                    if (!INPUT_TYPES.contains(str(data, "inputType"))) {
                        throw new IllegalArgumentException("Unsupported input type");
                    }
                }

                case "condition" -> {
                    String variable = str(data, "variable").trim();
                    if (!VAR_NAME.matcher(variable).matches()) {
                        throw new IllegalArgumentException("Condition needs a valid variable name");
                    }
                    if (!OPERATORS.contains(str(data, "operator"))) {
                        throw new IllegalArgumentException("Unsupported condition operator");
                    }
                    if (str(data, "value").length() > 200) {
                        throw new IllegalArgumentException("Condition value is too long");
                    }
                }

                case "delay" -> validateDelay(data);

                default -> throw new IllegalArgumentException("Unsupported node type: " + type);
            }
        }

        for (JsonNode edge : edges) {
            if (!ids.contains(str(edge, "source")) || !ids.contains(str(edge, "target"))) {
                throw new IllegalArgumentException("A connection points to a node that does not exist");
            }
        }
    }


    private void validateDelay(JsonNode data) {

        JsonNode duration = data.path("duration");

        if (!duration.isIntegralNumber() || duration.asLong() < 1) {
            throw new IllegalArgumentException("Wait time must be a whole number, at least 1");
        }

        long multiplier = switch (str(data, "unit")) {
            case "seconds" -> 1;
            case "minutes" -> 60;
            case "hours" -> 3600;
            default -> throw new IllegalArgumentException("Unsupported wait unit");
        };

        if (duration.asLong() > MAX_WAIT_SECONDS / multiplier) {
            throw new IllegalArgumentException("Wait time can be at most 23 hours");
        }
    }


    private void validateOptions(JsonNode options, int maxCount, int maxTitle, String label) {

        if (!options.isArray() || options.isEmpty()) {
            throw new IllegalArgumentException(label + "s are required");
        }

        if (options.size() > maxCount) {
            throw new IllegalArgumentException(
                    "At most " + maxCount + " " + label.toLowerCase() + "s are allowed"
            );
        }

        Set<String> optionIds = new HashSet<>();

        for (JsonNode option : options) {

            String id = str(option, "id").trim();

            if (id.isEmpty() || id.length() > 200 || !optionIds.add(id)) {
                throw new IllegalArgumentException(label + " has an invalid id");
            }

            need(option, "title", maxTitle, label + " title");
        }
    }
}