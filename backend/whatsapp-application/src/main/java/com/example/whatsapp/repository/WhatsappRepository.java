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

    List<WhatsappEntity> findByStatusOrderByCreatedAtDesc(String status);

    List<WhatsappEntity> findAllByOrderByCreatedAtDesc();
    Optional<WhatsappEntity> findFirstByWhatsappMessageId(String whatsappMessageId);
    Optional<WhatsappEntity> findByWhatsappMessageId(String whatsappMessageId);

    List<WhatsappEntity> findByCampaignIdOrderByIdAsc(Long campaignId);
    @EntityGraph(attributePaths = {"company"})
    List<WhatsappEntity> findByCompany_IdAndRecipientPhoneOrderByCreatedAtAsc(
            Long companyId,
            String recipientPhone
    );

    long deleteByCompany_IdAndRecipientPhone(Long companyId, String recipientPhone);

    Optional<WhatsappEntity> findFirstByCompany_IdAndRecipientPhoneAndDirectionOrderByCreatedAtDesc(
            Long companyId,
            String recipientPhone,
            String direction
    );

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
    int markConversationReadByCompany(
            @Param("companyId") Long companyId,
            @Param("phone") String phone
    );
    @EntityGraph(attributePaths = {"company"})
    List<WhatsappEntity> findByCampaignIdAndStatusOrderByIdAsc(
            Long campaignId,
            String status
    );

    List<WhatsappEntity> findByRecipientPhoneOrderByCreatedAtAsc(String recipientPhone);

    Optional<WhatsappEntity> findFirstByRecipientPhoneAndDirectionOrderByCreatedAtDesc(
            String recipientPhone, String direction);

    @Query("select m.status, count(m) from WhatsappEntity m where m.campaignId = :cid group by m.status")
    List<Object[]> statusCounts(@Param("cid") Long campaignId);

    @Query(value = "SELECT DISTINCT ON (recipient_phone) * FROM whatsapp_messages " +
            "ORDER BY recipient_phone, created_at DESC", nativeQuery = true)
    List<WhatsappEntity> findLatestPerPhone();

    @Query("select m.recipientPhone, count(m) from WhatsappEntity m " +
            "where m.direction = 'INBOUND' and m.agentRead = false group by m.recipientPhone")
    List<Object[]> unreadCounts();

    @Modifying
    @Query("update WhatsappEntity m set m.agentRead = true " +
            "where m.recipientPhone = :phone and m.direction = 'INBOUND' and m.agentRead = false")
    int markConversationRead(@Param("phone") String phone);

    @Query("""
       select count(distinct i.recipientPhone) from WhatsappEntity i
       where i.direction = 'INBOUND'
         and i.createdAt >= :since
         and i.recipientPhone in (select m.recipientPhone from WhatsappEntity m
                                  where m.campaignId = :cid)
       """)
    long countReplies(@Param("cid") Long cid, @Param("since") LocalDateTime since);

    @Query("""
        select m.recipientPhone, max(m.createdAt)
        from WhatsappEntity m
        where m.direction = 'INBOUND'
        group by m.recipientPhone
        """)

    List<Object[]> lastInboundTimes();
    @Transactional
    @Modifying(clearAutomatically = true)
    @Query("update WhatsappEntity m set m.status = 'CANCELLED' " +
            "where m.campaignId = :id and m.status in ('PENDING', 'SCHEDULED')")
    void markCancelled(@Param("id") Long id);


    @Query("""
    select m.recipientPhone, count(m)
    from WhatsappEntity m
    where m.company.id = :companyId
      and m.direction = 'INBOUND'
      and m.agentRead = false
    group by m.recipientPhone
""")
    List<Object[]> unreadCounts(@Param("companyId") Long companyId);

    @Query("""
    select m.recipientPhone, max(m.createdAt)
    from WhatsappEntity m
    where m.company.id = :companyId
      and m.direction = 'INBOUND'
    group by m.recipientPhone
""")
    List<Object[]> lastInboundTimes(@Param("companyId") Long companyId);

    @Query("""
    select m from WhatsappEntity m
    where m.company.id = :companyId
      and m.id = (
          select max(m2.id) from WhatsappEntity m2
          where m2.company.id = :companyId
            and m2.recipientPhone = m.recipientPhone
      )
""")
    List<WhatsappEntity> findLatestPerPhone(@Param("companyId") Long companyId);

    @Modifying(clearAutomatically = true)
    @Query("""
    update WhatsappEntity m set m.agentRead = true
    where m.company.id = :companyId
      and m.recipientPhone = :phone
      and m.direction = 'INBOUND'
      and m.agentRead = false
""")
    void markConversationRead(@Param("companyId") Long companyId,
                              @Param("phone") String phone);

    Optional<WhatsappEntity> findFirstByCompany_IdAndMediaId(Long companyId, String mediaId);
    @Transactional
    @Modifying(clearAutomatically = true)
    @Query("update WhatsappEntity m set m.status = 'PENDING' " +
            "where m.campaignId = :id and m.status = 'SCHEDULED'")
    int markPending(@Param("id") Long id);

}