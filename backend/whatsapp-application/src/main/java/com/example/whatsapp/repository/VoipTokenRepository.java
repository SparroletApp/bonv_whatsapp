package com.example.whatsapp.repository;

import com.example.whatsapp.entity.VoipTokenEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

public interface VoipTokenRepository extends JpaRepository<VoipTokenEntity, Long> {

    Optional<VoipTokenEntity> findByToken(String token);

    List<VoipTokenEntity> findByUserId(Long userId);

    @Transactional
    void deleteByTokenAndUserId(String token, Long userId);

    @Query(value = """
        SELECT v.* FROM voip_tokens v JOIN users u ON u.id = v.user_id
        WHERE u.company_id = :companyId AND v.type = 'android'
        """, nativeQuery = true)
    List<VoipTokenEntity> findAndroidByCompany(@Param("companyId") Long companyId);
}