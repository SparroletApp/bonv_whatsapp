
package com.example.whatsapp.repository;

import com.example.whatsapp.entity.Company;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface CompanyRepository extends JpaRepository<Company, Long> {

    Optional<Company> findByWhatsappBusinessAccountId(
            String whatsappBusinessAccountId
    );

    Optional<Company> findByWhatsappVerifyToken(
            String whatsappVerifyToken
    );

    Optional<Company> findByWhatsappPhoneNumberId(
            String whatsappPhoneNumberId
    );

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT c FROM Company c WHERE c.id = :companyId")
    Optional<Company> findByIdForUpdate(
            @Param("companyId") Long companyId
    );
}
