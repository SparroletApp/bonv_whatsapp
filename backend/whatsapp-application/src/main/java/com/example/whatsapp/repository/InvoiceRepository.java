package com.example.whatsapp.repository;

import com.example.whatsapp.entity.Invoice;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface InvoiceRepository extends JpaRepository<Invoice, Long> {

    List<Invoice> findByCompanyIdOrderByPeriodStartDesc(Long companyId);
}

