package com.example.whatsapp.repository;

import com.example.whatsapp.entity.ConversationAssignment;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ConversationAssignmentRepository
        extends JpaRepository<ConversationAssignment, Long> {

    Optional<ConversationAssignment> findByCompany_IdAndPhone(Long companyId, String phone);

    List<ConversationAssignment> findByCompany_Id(Long companyId);
}