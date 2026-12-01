package com.example.whatsapp.repository;

import com.example.whatsapp.entity.UserEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface UserRepository extends JpaRepository<UserEntity, Long> {

    Optional<UserEntity> findByEmail(String email);

    boolean existsByEmail(String email);
    List<UserEntity> findByCompany_Id(Long companyId);
    long countByStatus(Boolean status);
    List<UserEntity> findByCompany_IdAndRoleIgnoreCaseAndStatusTrue(
            Long companyId,
            String role
    );
    Optional<UserEntity> findByEmailAndStatusTrue(String email);
}