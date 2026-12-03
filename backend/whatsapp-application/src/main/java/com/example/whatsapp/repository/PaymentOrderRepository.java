
package com.example.whatsapp.repository;

import com.example.whatsapp.entity.PaymentOrder;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface PaymentOrderRepository
        extends JpaRepository<PaymentOrder, Long> {

    Optional<PaymentOrder> findByRazorpayOrderId(String razorpayOrderId);

    List<PaymentOrder> findByCompanyIdOrderByCreatedAtDesc(Long companyId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
        SELECT p
        FROM PaymentOrder p
        WHERE p.razorpayOrderId = :orderId
    """)
    Optional<PaymentOrder> findByRazorpayOrderIdForUpdate(
            @Param("orderId") String orderId
    );
}
