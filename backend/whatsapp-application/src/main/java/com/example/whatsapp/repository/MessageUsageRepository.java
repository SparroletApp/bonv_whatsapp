package com.example.whatsapp.repository;

import com.example.whatsapp.entity.MessageUsage;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface MessageUsageRepository extends JpaRepository<MessageUsage, Long> {

    boolean existsByWamid(String wamid);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from MessageUsage u where u.wamid = :wamid")
    Optional<MessageUsage> lockByWamid(@Param("wamid") String wamid);

    @Query("""
           select u from MessageUsage u
           where u.charged = false
             and u.billingError is not null
             and u.status in (com.example.whatsapp.entity.BillingEnums$MessageStatus.DELIVERED,
                              com.example.whatsapp.entity.BillingEnums$MessageStatus.READ)
             and (u.billable is null or u.billable = true)
           order by u.id
           """)
    List<MessageUsage> findRetryable(Pageable pageable);

    @Query("""
           select coalesce(sum(u.metaCost), 0) from MessageUsage u
           where u.numberMode = com.example.whatsapp.entity.BillingEnums$NumberMode.SHARED
             and u.billable = true and u.deliveredAt >= :from and u.deliveredAt < :to
           """)
    BigDecimal sumSharedMetaCost(@Param("from") Instant from, @Param("to") Instant to);

    @Query("""
           select count(u) from MessageUsage u
           where u.numberMode = com.example.whatsapp.entity.BillingEnums$NumberMode.SHARED
             and u.billable = true and u.deliveredAt >= :from and u.deliveredAt < :to
           """)
    long countSharedBillable(@Param("from") Instant from, @Param("to") Instant to);

    /** All companies: companyId, market, category, count, sum(charged). */
    @Query("""
           select u.companyId, u.market, u.category, count(u), coalesce(sum(u.chargedAmount), 0)
           from MessageUsage u
           where u.charged = true and u.chargedAt >= :from and u.chargedAt < :to
           group by u.companyId, u.market, u.category
           order by u.companyId
           """)
    List<Object[]> usageSummary(@Param("from") Instant from, @Param("to") Instant to);

    @Query("""
       select coalesce(sum(u.metaCost), 0) from MessageUsage u
       where u.companyId in :ids
         and u.billable = true and u.deliveredAt >= :from and u.deliveredAt < :to
       """)
    BigDecimal sumMetaCostForCompanies(@Param("ids") java.util.Collection<Long> ids,
                                       @Param("from") Instant from, @Param("to") Instant to);

    @Query("""
       select count(u) from MessageUsage u
       where u.companyId in :ids
         and u.billable = true and u.deliveredAt >= :from and u.deliveredAt < :to
       """)
    long countBillableForCompanies(@Param("ids") java.util.Collection<Long> ids,
                                   @Param("from") Instant from, @Param("to") Instant to);
    @Query("""
           select u.market, u.category, count(u), coalesce(sum(u.chargedAmount), 0)
           from MessageUsage u
           where u.companyId = :companyId and u.charged = true
             and u.chargedAt >= :from and u.chargedAt < :to
           group by u.market, u.category
           order by u.market
           """)
    List<Object[]> companyUsage(@Param("companyId") Long companyId,
                                @Param("from") Instant from, @Param("to") Instant to);
}