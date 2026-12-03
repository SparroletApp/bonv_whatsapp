package com.example.whatsapp.repository;

import com.example.whatsapp.entity.WalletTransaction;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface WalletTransactionRepository extends JpaRepository<WalletTransaction, Long> {

    Optional<WalletTransaction> findByReference(String reference);

    Page<WalletTransaction> findByCompanyIdOrderByCreatedAtDesc(Long companyId, Pageable pageable);
}

