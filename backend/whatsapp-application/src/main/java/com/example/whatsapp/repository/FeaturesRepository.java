
package com.example.whatsapp.repository;

import com.example.whatsapp.entity.FeaturesEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface FeaturesRepository extends JpaRepository<FeaturesEntity, Long> {

    Optional<FeaturesEntity> findByCompanyId(Long companyId);

    boolean existsByCompanyId(Long companyId);
}
