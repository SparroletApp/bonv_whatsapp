package com.example.whatsapp.repository;

import com.example.whatsapp.entity.BotSessionEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface BotSessionRepository extends JpaRepository<BotSessionEntity, Long> {

    Optional<BotSessionEntity> findByCompanyIdAndPhone(Long companyId, String phone);
}
