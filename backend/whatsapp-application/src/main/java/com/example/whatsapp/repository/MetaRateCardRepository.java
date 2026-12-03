package com.example.whatsapp.repository;

import com.example.whatsapp.entity.BillingEnums;
import com.example.whatsapp.entity.MetaRateCard;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;

public interface MetaRateCardRepository extends JpaRepository<MetaRateCard, Long> {

    @Query("""
           select r from MetaRateCard r
           where r.market = :market
             and r.category = :category
             and r.effectiveFrom <= :on
             and (r.effectiveTo is null or r.effectiveTo >= :on)
           order by r.effectiveFrom desc
           """)
    List<MetaRateCard> findEffective(@Param("market") String market,
                                     @Param("category") BillingEnums.MessageCategory category,
                                     @Param("on") LocalDate on,
                                     Pageable pageable);

    @Query("""
           select r from MetaRateCard r
           where r.market = :market and r.category = :category and r.currency = :currency
             and r.effectiveTo is null
           """)
    List<MetaRateCard> findOpenRates(@Param("market") String market,
                                     @Param("category") BillingEnums.MessageCategory category,
                                     @Param("currency") String currency);
}

