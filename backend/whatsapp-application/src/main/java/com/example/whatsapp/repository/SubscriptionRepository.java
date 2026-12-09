package com.example.whatsapp.repository;

import com.example.whatsapp.entity.SubscriptionEntity;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface SubscriptionRepository extends JpaRepository<SubscriptionEntity, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from SubscriptionEntity s where s.razorpayOrderId = :orderId")
    Optional<SubscriptionEntity> findByRazorpayOrderIdForUpdate(@Param("orderId") String orderId);

    List<SubscriptionEntity> findByCompanyIdOrderByIdDesc(Long companyId);

    Optional<SubscriptionEntity> findFirstByCompanyIdAndStatusAndEndDateAfterOrderByEndDateDesc(
            Long companyId, SubscriptionEntity.Status status, LocalDateTime now);

    List<SubscriptionEntity> findByStatusAndEndDateBefore(
            SubscriptionEntity.Status status, LocalDateTime now);

    List<SubscriptionEntity> findByCompanyIdAndStatus(Long companyId, SubscriptionEntity.Status status);

    List<SubscriptionEntity> findByStatusAndStartDateLessThanEqualOrderByStartDateAsc(
            SubscriptionEntity.Status status, LocalDateTime now);

    Optional<SubscriptionEntity> findFirstByCompanyIdAndStatusOrderByStartDateAsc(
            Long companyId, SubscriptionEntity.Status status);

    List<SubscriptionEntity>
    findByCompany_IdAndStatusAndStartDateLessThanEqualAndEndDateGreaterThanOrderByStartDateDesc(
            Long companyId,
            SubscriptionEntity.Status status,
            LocalDateTime startDate,
            LocalDateTime endDate
    );
}