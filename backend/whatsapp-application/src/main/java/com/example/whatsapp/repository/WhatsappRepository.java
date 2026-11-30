
package com.example.whatsapp.repository;

import com.example.whatsapp.entity.WhatsappEntity;
import jakarta.transaction.Transactional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface WhatsappRepository extends JpaRepository<WhatsappEntity, Long> {

    // =========================
    // GENERAL MESSAGE QUERIES
    // =========================

    List<WhatsappEntity> findByStatusOrderByCreatedAtDesc(String status);

    List<WhatsappEntity> findAllByOrderByCreatedAtDesc();

    Optional<WhatsappEntity> findFirstByWhatsappMessageId(String whatsappMessageId);

    Optional<WhatsappEntity> findByWhatsappMessageId(String whatsappMessageId);


    // =========================
    // CAMPAIGN QUERIES
    // =========================

    List<WhatsappEntity> findByCampaignIdOrderByIdAsc(Long campaignId);

    @EntityGraph(attributePaths = {"company"})
    List<WhatsappEntity> findByCampaignIdAndStatusOrderByIdAsc(
            Long campaignId,
            String status
    );

    @Query("""
        select m.status, count(m)
        from WhatsappEntity m
        where m.campaignId = :cid
        group by m.status
    """)
    List<Object[]> statusCounts(@Param("cid") Long campaignId);


    // =========================
    // COMPANY-WISE INBOX MESSAGES
    // =========================

    @EntityGraph(attributePaths = {"company"})
    List<WhatsappEntity> findByCompany_IdAndRecipientPhoneOrderByCreatedAtAsc(
            Long companyId,
            String recipientPhone
    );


    // Latest message for one company and contact
    Optional<WhatsappEntity>
    findFirstByCompany_IdAndRecipientPhoneOrderByCreatedAtDesc(
            Long companyId,
            String recipientPhone
    );


    // Latest inbound message for one company and contact
    Optional<WhatsappEntity>
    findFirstByCompany_IdAndRecipientPhoneAndDirectionOrderByCreatedAtDesc(
            Long companyId,
            String recipientPhone,
            String direction
    );


    // =========================
    // LATEST MESSAGE PER CONTACT
    // =========================

    @Query(
            value = """
            SELECT DISTINCT ON (recipient_phone) *
            FROM whatsapp_messages
            WHERE company_id = :companyId
            ORDER BY recipient_phone, created_at DESC, id DESC
        """,
            nativeQuery = true
    )
    List<WhatsappEntity> findLatestPerPhone(
            @Param("companyId") Long companyId
    );


    // =========================
    // UNREAD MESSAGE COUNTS
    // =========================

    @Query("""
        select m.recipientPhone, count(m)
        from WhatsappEntity m
        where m.company.id = :companyId
          and m.direction = 'INBOUND'
          and m.agentRead = false
        group by m.recipientPhone
    """)
    List<Object[]> unreadCounts(
            @Param("companyId") Long companyId
    );


    // =========================
    // MARK CONVERSATION AS READ
    // =========================

    @Transactional
    @Modifying(clearAutomatically = true)
    @Query("""
        update WhatsappEntity m
        set m.agentRead = true
        where m.company.id = :companyId
          and m.recipientPhone = :phone
          and m.direction = 'INBOUND'
          and m.agentRead = false
    """)
    int markConversationRead(
            @Param("companyId") Long companyId,
            @Param("phone") String phone
    );


    // =========================
    // LATEST INBOUND MESSAGE TIMES
    // =========================

    @Query("""
        select m.recipientPhone, max(m.createdAt)
        from WhatsappEntity m
        where m.company.id = :companyId
          and m.direction = 'INBOUND'
        group by m.recipientPhone
    """)
    List<Object[]> lastInboundTimes(
            @Param("companyId") Long companyId
    );


    // =========================
    // CAMPAIGN REPLIES
    // =========================

    @Query("""
        select count(distinct i.recipientPhone)
        from WhatsappEntity i
        where i.company.id = :companyId
          and i.direction = 'INBOUND'
          and i.createdAt >= :since
          and i.recipientPhone in (
              select m.recipientPhone
              from WhatsappEntity m
              where m.company.id = :companyId
                and m.campaignId = :cid
          )
    """)
    long countReplies(
            @Param("companyId") Long companyId,
            @Param("cid") Long cid,
            @Param("since") LocalDateTime since
    );

    @Transactional
    @Modifying(clearAutomatically = true)
    @Query("""
        update WhatsappEntity m
        set m.status = 'CANCELLED'
        where m.campaignId = :id
          and m.status = 'PENDING'
    """)
    void markCancelled(@Param("id") Long id);

}
