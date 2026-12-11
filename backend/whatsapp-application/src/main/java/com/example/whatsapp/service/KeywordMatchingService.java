package com.example.whatsapp.service;


import com.example.whatsapp.entity.BotFlowEntity;
import com.example.whatsapp.entity.KeywordTriggerEntity;
import com.example.whatsapp.repository.KeywordTriggerRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Pattern;

@Service
@Slf4j
@RequiredArgsConstructor
public class KeywordMatchingService {

    public record KeywordMatch(String keyword, BotFlowEntity flow) {
    }

    private final KeywordTriggerRepository triggerRepo;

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

        List<KeywordTriggerEntity> candidates =
                triggerRepo.findByCompany_IdAndActiveTrueAndBotFlow_ActiveTrue(companyId);

        return candidates.stream()
                .sorted(Comparator
                        .comparingInt(KeywordTriggerEntity::getPriority).reversed()
                        .thenComparing(t -> t.getKeyword().length(), Comparator.reverseOrder()))
                .filter(t -> matches(t, text))
                .findFirst()
                .map(t -> {
                    log.info("Keyword '{}' matched flow {} for company {}",
                            t.getKeyword(), t.getBotFlow().getId(), companyId);
                    return new KeywordMatch(t.getKeyword(), t.getBotFlow());
                });
    }

    private boolean matches(KeywordTriggerEntity t, String text) {

        String keyword = t.getKeyword();

        return switch (t.getMatchType()) {
            case EXACT -> stripEdges(text).equals(keyword);
            case STARTS_WITH -> text.startsWith(keyword);
            case CONTAINS -> wholeWord(keyword).matcher(text).find();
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