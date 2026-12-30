package com.example.whatsapp.repository;

import com.example.whatsapp.entity.BotSessionEntity;
import jakarta.transaction.Transactional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface BotSessionRepository extends JpaRepository<BotSessionEntity, Long> {

    Optional<BotSessionEntity> findByCompanyIdAndPhone(Long companyId, String phone);

    List<BotSessionEntity> findTop50ByWaitingForAndResumeAtLessThanEqualOrderByResumeAtAsc(
            String waitingFor, LocalDateTime now);

    @Modifying
    @Transactional
    @Query("update BotSessionEntity s set s.waitingFor = 'NONE', s.resumeAt = null " +
            "where s.id = :id and s.waitingFor = 'DELAY' and s.resumeAt <= :now")
    int claimDelay(@Param("id") Long id, @Param("now") LocalDateTime now);
}