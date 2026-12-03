package com.example.whatsapp.repository;

import com.example.whatsapp.entity.ReconciliationRun;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ReconciliationRunRepository extends JpaRepository<ReconciliationRun, Long> {

    List<ReconciliationRun> findTop30ByOrderByPeriodStartDesc();
}

