package com.example.whatsapp.service;

import com.example.whatsapp.entity.BotFlowEntity;
import com.example.whatsapp.repository.BotFlowRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Pattern;

/**
 * Finds which keyword bot an incoming text message should start.
 * The keywords live inside each bot's own graph, on its "keyword" start node:
 *   data.keywords   "japan, all packages, price"   (comma separated)
 *   data.matchType  CONTAINS | EXACT | STARTS_WITH
 * Pure matching - it never sends anything.
 */
@Service
@Slf4j
@RequiredArgsConstructor
public class KeywordMatchingService {

    public record KeywordMatch(String keyword, BotFlowEntity flow) {
    }

    private final BotFlowRepository flowRepo;
    private final ObjectMapper mapper;

    /** lower-case, trim, collapse whitespace. */
    public static String normalize(String text) {
        if (text == null) {
            return "";
        }
        return text.trim().toLowerCase(Locale.ROOT).replaceAll("\\s+", " ");
    }

    @Transactional(readOnly = true)
    public Optional<KeywordMatch> match(Long companyId, String incomingText) {

        String text = normalize(incomingText);

        if (text.isEmpty()) {
            return Optional.empty();
        }

        List<BotFlowEntity> flows =
                flowRepo.findByCompany_IdAndActiveTrueOrderByUpdatedAtDesc(companyId);

        KeywordMatch best = null;

        for (BotFlowEntity flow : flows) {

            JsonNode node = keywordNode(flow);

            if (node == null) {
                continue;
            }

            String matchType = node.path("data").path("matchType").asText("CONTAINS");
            String raw = node.path("data").path("keywords").asText("");

            for (String keyword : raw.split("[,;|\\n]")) {

                String k = normalize(keyword);

                if (k.isEmpty() || !matches(matchType, k, text)) {
                    continue;
                }

                if (best == null || k.length() > best.keyword().length()) {
                    best = new KeywordMatch(k, flow);
                }
            }
        }

        if (best != null) {
            log.info("Keyword '{}' matched flow {} for company {}",
                    best.keyword(), best.flow().getId(), companyId);
        }

        return Optional.ofNullable(best);
    }

    private JsonNode keywordNode(BotFlowEntity flow) {

        try {
            String json = flow.getGraphJson();

            if (json == null || json.isBlank()) {
                return null;
            }

            for (JsonNode n : mapper.readTree(json).path("nodes")) {
                if ("keyword".equals(n.path("type").asText())) {
                    return n;
                }
            }

        } catch (Exception e) {
            log.warn("Could not read graph of flow {}", flow.getId(), e);
        }

        return null;
    }

    private boolean matches(String matchType, String keyword, String text) {

        return switch (matchType == null ? "CONTAINS" : matchType.toUpperCase(Locale.ROOT)) {
            case "EXACT" -> stripEdges(text).equals(keyword);
            case "STARTS_WITH" -> text.startsWith(keyword);
            default -> wholeWord(keyword).matcher(text).find();
        };
    }

    private Pattern wholeWord(String keyword) {
        return Pattern.compile(
                "(?<![\\p{L}\\p{N}])" + Pattern.quote(keyword) + "(?![\\p{L}\\p{N}])"
        );
    }

    private String stripEdges(String text) {
        return text.replaceAll("^[^\\p{L}\\p{N}]+|[^\\p{L}\\p{N}]+$", "");
    }
}