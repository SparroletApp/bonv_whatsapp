
package com.example.whatsapp.repository;

import com.example.whatsapp.entity.CategoryEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface CategoryRepository
        extends JpaRepository<CategoryEntity, Long> {

    List<CategoryEntity> findByCompany_Id(Long companyId);

    long countByCompany_Id(Long companyId);

    long countByCompany_IdAndIdNot(Long companyId, Long id);
}
