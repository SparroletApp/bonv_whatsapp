package com.example.whatsapp.repository;

import com.example.whatsapp.entity.BotFlowEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface BotFlowRepository extends JpaRepository<BotFlowEntity, Long> {

    List<BotFlowEntity> findByCompany_IdOrderByUpdatedAtDesc(Long companyId);

    List<BotFlowEntity> findByCompany_IdAndActiveTrueOrderByUpdatedAtDesc(Long companyId);
    long countByCompany_Id(Long companyId);
    Optional<BotFlowEntity> findByIdAndCompany_Id(Long id, Long companyId);
}
