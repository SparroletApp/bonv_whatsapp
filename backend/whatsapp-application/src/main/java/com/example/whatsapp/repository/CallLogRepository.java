package com.example.whatsapp.repository;

import com.example.whatsapp.entity.CallLogEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface CallLogRepository extends JpaRepository<CallLogEntity, Long> {

    Optional<CallLogEntity> findByCallId(String callId);

    List<CallLogEntity> findByCompanyIdOrderByStartedAtDesc(Long companyId);
}