package com.example.whatsapp.repository;

import com.example.whatsapp.entity.PushTokenEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface PushTokenRepository extends JpaRepository<PushTokenEntity, Long> {  // Long, not String

    Optional<PushTokenEntity> findByToken(String token);

    @Query("""
            select p.token from PushTokenEntity p, UserEntity u
            where p.userId = u.id and u.company.id = :companyId and u.status = true
            """)
    List<String> findTokensByCompany(@Param("companyId") Long companyId);
    Optional<PushTokenEntity> findFirstByUserIdOrderByIdDesc(Long userId);
    @Query("select count(u) > 0 from UserEntity u where u.id = :userId and u.email = :email")
    boolean isOwnUser(@Param("userId") Long userId, @Param("email") String email);
}