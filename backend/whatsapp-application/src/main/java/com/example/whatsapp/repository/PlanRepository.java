package com.example.whatsapp.repository;

import com.example.whatsapp.entity.PlanEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface PlanRepository extends JpaRepository<PlanEntity, Long> {

    boolean existsByPlanNameIgnoreCase(String planName);

    List<PlanEntity> findByActiveTrueOrderByPriceAsc();
}