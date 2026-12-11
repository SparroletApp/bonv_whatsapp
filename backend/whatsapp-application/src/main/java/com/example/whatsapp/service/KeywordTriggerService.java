package com.example.whatsapp.service;

import com.example.whatsapp.dto.botdto.BotCompanyIdDto;
import com.example.whatsapp.dto.triggerdto.KeywordTriggerRequestDto;
import com.example.whatsapp.dto.triggerdto.KeywordTriggerResponseDto;
import com.example.whatsapp.entity.BotFlowEntity;
import com.example.whatsapp.entity.Company;
import com.example.whatsapp.entity.KeywordTriggerEntity;
import com.example.whatsapp.entity.KeywordTriggerEntity.MatchType;
import com.example.whatsapp.repository.BotFlowRepository;
import com.example.whatsapp.repository.CompanyRepository;
import com.example.whatsapp.repository.KeywordTriggerRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/** CRUD for keyword triggers. Matching lives in KeywordMatchingService. */
@Service
@RequiredArgsConstructor
public class KeywordTriggerService {

    private final KeywordTriggerRepository triggerRepo;
    private final BotFlowRepository flowRepo;
    private final CompanyRepository companyRepo;

    @Transactional(readOnly = true)
    public List<KeywordTriggerResponseDto> list(BotCompanyIdDto request) {
        return triggerRepo.findByCompany_IdOrderByPriorityDescIdAsc(request.getCompanyId())
                .stream()
                .map(this::map)
                .toList();
    }

    @Transactional(readOnly = true)
    public KeywordTriggerResponseDto get(Long companyId, Long id) {
        return map(load(companyId, id));
    }

    @Transactional
    public KeywordTriggerResponseDto create(KeywordTriggerRequestDto r) {
        Long companyId = r.companyId();

        Company company = companyRepo.findById(companyId)
                .orElseThrow(() -> new IllegalArgumentException("Company not found: " + companyId));

        String keyword = KeywordMatchingService.normalize(r.keyword());
        validateKeyword(keyword);
        MatchType type = parseType(r.matchType());
        BotFlowEntity flow = loadFlow(companyId, r.botFlowId());

        if (triggerRepo.existsByCompany_IdAndKeywordAndMatchType(companyId, keyword, type)) {
            throw new IllegalArgumentException("This keyword already exists with the same match type");
        }

        KeywordTriggerEntity t = new KeywordTriggerEntity();
        t.setCompany(company);
        t.setKeyword(keyword);
        t.setMatchType(type);
        t.setBotFlow(flow);
        t.setPriority(r.priority() == null ? 0 : r.priority());
        t.setActive(r.active() == null || r.active());

        return map(triggerRepo.save(t));
    }

    @Transactional
    public KeywordTriggerResponseDto update(Long id, KeywordTriggerRequestDto r) {
        Long companyId = r.companyId();
        KeywordTriggerEntity t = load(companyId, id);

        String keyword = KeywordMatchingService.normalize(r.keyword());
        validateKeyword(keyword);
        MatchType type = parseType(r.matchType());
        BotFlowEntity flow = loadFlow(companyId, r.botFlowId());

        if (triggerRepo.existsByCompany_IdAndKeywordAndMatchTypeAndIdNot(companyId, keyword, type, id)) {
            throw new IllegalArgumentException("This keyword already exists with the same match type");
        }

        t.setKeyword(keyword);
        t.setMatchType(type);
        t.setBotFlow(flow);
        if (r.priority() != null) {
            t.setPriority(r.priority());
        }
        if (r.active() != null) {
            t.setActive(r.active());
        }

        return map(triggerRepo.save(t));
    }

    @Transactional
    public KeywordTriggerResponseDto setActive(Long companyId, Long id, boolean active) {
        KeywordTriggerEntity t = load(companyId, id);
        t.setActive(active);
        return map(triggerRepo.save(t));
    }

    @Transactional
    public void delete(Long companyId, Long id) {
        triggerRepo.delete(load(companyId, id));
    }


    private KeywordTriggerEntity load(Long companyId, Long id) {
        return triggerRepo.findByIdAndCompany_Id(id, companyId)
                .orElseThrow(() -> new IllegalArgumentException("Keyword trigger not found: " + id));
    }

    private BotFlowEntity loadFlow(Long companyId, Long flowId) {
        if (flowId == null) {
            throw new IllegalArgumentException("Select a bot flow for this keyword");
        }
        return flowRepo.findByIdAndCompany_Id(flowId, companyId)
                .orElseThrow(() -> new IllegalArgumentException("Bot flow not found: " + flowId));
    }

    private void validateKeyword(String keyword) {
        if (keyword.isEmpty()) {
            throw new IllegalArgumentException("Keyword is required");
        }
        if (keyword.length() > 100) {
            throw new IllegalArgumentException("Keyword is too long (max 100 characters)");
        }
    }

    private MatchType parseType(String value) {
        if (value == null || value.isBlank()) {
            return MatchType.CONTAINS;
        }
        try {
            return MatchType.valueOf(value.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Unsupported match type: " + value);
        }
    }

    private KeywordTriggerResponseDto map(KeywordTriggerEntity t) {
        return new KeywordTriggerResponseDto(
                t.getId(),
                t.getCompany().getId(),
                t.getKeyword(),
                t.getMatchType().name(),
                t.getBotFlow().getId(),
                t.getBotFlow().getName(),
                t.getBotFlow().isActive(),
                t.getPriority(),
                t.isActive(),
                t.getCreatedAt(),
                t.getUpdatedAt()
        );
    }
}