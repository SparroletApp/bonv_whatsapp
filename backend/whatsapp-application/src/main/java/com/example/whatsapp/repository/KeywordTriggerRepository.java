package com.example.whatsapp.repository;

import com.example.whatsapp.entity.KeywordTriggerEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface KeywordTriggerRepository extends JpaRepository<KeywordTriggerEntity, Long> {

    List<KeywordTriggerEntity> findByCompany_IdOrderByPriorityDescIdAsc(Long companyId);

    Optional<KeywordTriggerEntity> findByIdAndCompany_Id(Long id, Long companyId);

    List<KeywordTriggerEntity> findByCompany_IdAndActiveTrueAndBotFlow_ActiveTrue(Long companyId);

    boolean existsByCompany_IdAndKeywordAndMatchType(
            Long companyId,
            String keyword,
            KeywordTriggerEntity.MatchType matchType
    );

    boolean existsByCompany_IdAndKeywordAndMatchTypeAndIdNot(
            Long companyId,
            String keyword,
            KeywordTriggerEntity.MatchType matchType,
            Long id
    );
}