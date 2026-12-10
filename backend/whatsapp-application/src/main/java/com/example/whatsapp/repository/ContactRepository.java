
package com.example.whatsapp.repository;

import com.example.whatsapp.entity.ContactEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;

@Repository
public interface ContactRepository extends JpaRepository<ContactEntity, Long> {

    boolean existsByPhoneAndCompany_Id(String phone, Long companyId);

    boolean existsByPhoneAndCompany_IdAndIdNot(
            String phone,
            Long companyId,
            Long id
    );

    List<ContactEntity> findAllByCompany_Id(Long companyId);

    @Query(
            value = """
            SELECT *
            FROM contacts c
            WHERE EXISTS (
                SELECT 1
                FROM unnest(c.category_ids) AS category_id
                WHERE category_id IN (:categoryIds)
            )
            """,
            nativeQuery = true
    )
    List<ContactEntity> findByCategoryIdIn(
            @Param("categoryIds") Collection<Long> categoryIds
    );

    @Query(
            value = """
            SELECT *
            FROM contacts
            WHERE :categoryId = ANY(category_ids)
            """,
            nativeQuery = true
    )
    List<ContactEntity> findByCategoryId(
            @Param("categoryId") Long categoryId
    );

    @Query(
            value = """
            SELECT COUNT(*)
            FROM contacts
            WHERE :categoryId = ANY(category_ids)
            """,
            nativeQuery = true
    )
    long countByCategoryId(
            @Param("categoryId") Long categoryId
    );

    List<ContactEntity> findAllByBroadcast_Id(Long broadcastId);

    @Query(
            value = """
            SELECT *
            FROM contacts
            WHERE :categoryId = ANY(category_ids)
            """,
            nativeQuery = true
    )
    List<ContactEntity> findAllByCategoryId(
            @Param("categoryId") Long categoryId
    );


    long countByCompany_Id(Long companyId);


}
