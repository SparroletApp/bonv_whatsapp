package com.example.whatsapp.service;

import com.example.whatsapp.dto.inbox.StaffOptionDto;
import com.example.whatsapp.entity.Company;
import com.example.whatsapp.entity.ConversationAssignment;
import com.example.whatsapp.entity.Roles;
import com.example.whatsapp.entity.UserEntity;
import com.example.whatsapp.repository.CompanyRepository;
import com.example.whatsapp.repository.ConversationAssignmentRepository;
import com.example.whatsapp.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
@Transactional
public class ConversationAssignmentService {

    private final ConversationAssignmentRepository repo;
    private final UserRepository userRepo;
    private final CompanyRepository companyRepo;

    private void assertSameCompany(UserEntity u, Long companyId) {

        if (u == null) {
            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Logged-in user not found. Please login again."
            );
        }

        if (companyId == null) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "companyId is required"
            );
        }

        if (u.getCompany() == null || u.getCompany().getId() == null
                || !u.getCompany().getId().equals(companyId)) {

            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Not your company"
            );
        }
    }

    @Transactional(readOnly = true)
    public Map<String, ConversationAssignment> mapForCompany(Long companyId) {

        Map<String, ConversationAssignment> map = new HashMap<>();

        repo.findByCompany_Id(companyId)
                .forEach(a -> map.put(a.getPhone(), a));

        return map;
    }

    @Transactional(readOnly = true)
    public void assertCanView(UserEntity u, Long companyId, String phone) {

        assertSameCompany(u, companyId);

        if (Roles.isManager(u)) {
            return;
        }

        repo.findByCompany_IdAndPhone(companyId, phone).ifPresent(a -> {
            if (!a.getAssignedTo().getId().equals(u.getId())) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                        "This conversation is assigned to another staff member");
            }
        });
    }

    @Transactional(readOnly = true)
    public void assertCanReply(UserEntity u, Long companyId, String phone) {

        assertSameCompany(u, companyId);

        if (Roles.isManager(u)) {
            return;
        }

        ConversationAssignment a = repo.findByCompany_IdAndPhone(companyId, phone)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN,
                        "Claim this conversation before replying"));

        if (!a.getAssignedTo().getId().equals(u.getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "This conversation is assigned to another staff member");
        }
    }

    public ConversationAssignment assign(UserEntity actor, Long companyId,
                                         String phone, Long staffId) {

        assertSameCompany(actor, companyId);

        if (staffId == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "staffId is required");
        }

        UserEntity staff = userRepo.findById(staffId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Staff not found"));

        if (staff.getCompany() == null
                || !staff.getCompany().getId().equals(companyId)
                || !Boolean.TRUE.equals(staff.getStatus())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Staff must be an active member of this company");
        }

        var existing = repo.findByCompany_IdAndPhone(companyId, phone);

        // staff may only hand over chats that are unassigned or already theirs
        if (!Roles.isManager(actor)) {
            existing.ifPresent(a -> {
                if (!a.getAssignedTo().getId().equals(actor.getId())) {
                    throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                            "This conversation is assigned to another staff member");
                }
            });
        }

        ConversationAssignment a = existing.orElseGet(() -> {
            ConversationAssignment n = new ConversationAssignment();
            n.setCompany(companyRepo.getReferenceById(companyId));
            n.setPhone(phone);
            return n;
        });

        a.setAssignedTo(staff);
        a.setAssignedBy(actor);
        a.setAssignedAt(LocalDateTime.now());

        try {
            return repo.saveAndFlush(a);
        } catch (DataIntegrityViolationException e) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Someone else just assigned this conversation");
        }
    }

    public ConversationAssignment claimByUserId(
            Long userId,
            Long companyId,
            String phone
    ) {

        UserEntity actor = userRepo.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.UNAUTHORIZED,
                        "User not found"
                ));

        return claim(actor, companyId, phone);
    }

    @Transactional(readOnly = true)
    public List<StaffOptionDto> staffOptions(UserEntity viewer, Long companyId) {
        assertSameCompany(viewer, companyId);
        return userRepo.findByCompany_Id(companyId).stream()
                .filter(u -> Boolean.TRUE.equals(u.getStatus()))
                .map(u -> new StaffOptionDto(u.getId(), u.getName(), u.getRole()))
                .toList();
    }

    public ConversationAssignment claim(UserEntity actor, Long companyId, String phone) {

        assertSameCompany(actor, companyId);

        if (repo.findByCompany_IdAndPhone(companyId, phone).isPresent()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Conversation is already assigned");
        }

        ConversationAssignment a = new ConversationAssignment();
        a.setCompany(companyRepo.getReferenceById(companyId));
        a.setPhone(phone);
        a.setAssignedTo(actor);
        a.setAssignedBy(actor);

        try {
            return repo.saveAndFlush(a);
        } catch (DataIntegrityViolationException e) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Someone else just claimed this conversation");
        }
    }

    public void unassign(UserEntity actor, Long companyId, String phone) {

        assertSameCompany(actor, companyId);

        repo.findByCompany_IdAndPhone(companyId, phone).ifPresent(a -> {

            if (!Roles.isManager(actor)
                    && !a.getAssignedTo().getId().equals(actor.getId())) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                        "You can only release your own conversations");
            }

            repo.delete(a);
        });
    }
}