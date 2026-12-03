package com.example.whatsapp.repository;

import com.example.whatsapp.entity.ExchangeRate;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;

public interface ExchangeRateRepository extends JpaRepository<ExchangeRate, Long> {

    @Query("""
           select e from ExchangeRate e
           where e.fromCurrency = :from and e.toCurrency = :to and e.effectiveDate <= :on
           order by e.effectiveDate desc
           """)
    List<ExchangeRate> findLatest(@Param("from") String from,
                                  @Param("to") String to,
                                  @Param("on") LocalDate on,
                                  Pageable pageable);
}
