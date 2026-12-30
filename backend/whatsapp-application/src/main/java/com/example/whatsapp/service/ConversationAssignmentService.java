
package com.example.whatsapp.service;

import com.example.whatsapp.dto.inbox.StaffOptionDto;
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

    private void assertSameCompany(UserEntity user, Long companyId) {

        if (user == null) {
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

        if (user.getCompany() == null
                || user.getCompany().getId() == null
                || !user.getCompany().getId().equals(companyId)) {

            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Not your company"
            );
        }
    }

    private void assertValidPhone(String phone) {

        if (phone == null || phone.trim().isEmpty()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Phone number is required"
            );
        }
    }

    private boolean isAssignedToUser(
            ConversationAssignment assignment,
            UserEntity user
    ) {
        return assignment != null
                && assignment.getAssignedTo() != null
                && assignment.getAssignedTo().getId() != null
                && user != null
                && user.getId() != null
                && assignment.getAssignedTo().getId().equals(user.getId());
    }

    @Transactional(readOnly = true)
    public Map<String, ConversationAssignment> mapForCompany(Long companyId) {

        Map<String, ConversationAssignment> map = new HashMap<>();

        repo.findByCompany_Id(companyId)
                .forEach(a -> map.put(a.getPhone(), a));

        return map;
    }

    @Transactional(readOnly = true)
    public void assertCanView(
            UserEntity user,
            Long companyId,
            String phone
    ) {
        assertSameCompany(user, companyId);
        assertValidPhone(phone);
    }

    @Transactional(readOnly = true)
    public void assertCanReply(
            UserEntity user,
            Long companyId,
            String phone
    ) {

        assertSameCompany(user, companyId);
        assertValidPhone(phone);

        if (Roles.isManager(user)) {
            return;
        }

        ConversationAssignment assignment =
                repo.findByCompany_IdAndPhone(companyId, phone)
                        .orElse(null);

        if (assignment == null || assignment.getAssignedTo() == null) {
            return;
        }

        if (!isAssignedToUser(assignment, user)) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "This conversation is assigned to another staff member"
            );
        }
    }
    public ConversationAssignment assign(
            UserEntity actor,
            Long companyId,
            String phone,
            Long staffId
    ) {

        assertSameCompany(actor, companyId);
        assertValidPhone(phone);

        if (staffId == null) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "staffId is required"
            );
        }

        UserEntity staff = userRepo.findById(staffId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Staff not found"
                ));

        if (staff.getCompany() == null
                || staff.getCompany().getId() == null
                || !staff.getCompany().getId().equals(companyId)
                || !Boolean.TRUE.equals(staff.getStatus())) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Staff must be an active member of this company"
            );
        }

        ConversationAssignment assignment =
                repo.findByCompany_IdAndPhone(companyId, phone)
                        .orElseGet(() -> {
                            ConversationAssignment newAssignment =
                                    new ConversationAssignment();

                            newAssignment.setCompany(
                                    companyRepo.getReferenceById(companyId)
                            );
                            newAssignment.setPhone(phone);

                            return newAssignment;
                        });

        assignment.setAssignedTo(staff);
        assignment.setAssignedBy(actor);
        assignment.setAssignedAt(LocalDateTime.now());

        try {
            return repo.saveAndFlush(assignment);
        } catch (DataIntegrityViolationException e) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Someone else just assigned this conversation"
            );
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
    public List<StaffOptionDto> staffOptions(
            UserEntity viewer,
            Long companyId
    ) {

        assertSameCompany(viewer, companyId);

        return userRepo.findByCompany_Id(companyId)
                .stream()
                .filter(user -> Boolean.TRUE.equals(user.getStatus()))
                .map(user -> new StaffOptionDto(
                        user.getId(),
                        user.getName(),
                        user.getRole()
                ))
                .toList();
    }

    public ConversationAssignment claim(
            UserEntity actor,
            Long companyId,
            String phone
    ) {

        assertSameCompany(actor, companyId);
        assertValidPhone(phone);

        if (repo.findByCompany_IdAndPhone(companyId, phone).isPresent()) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Conversation is already assigned"
            );
        }

        ConversationAssignment assignment =
                new ConversationAssignment();

        assignment.setCompany(
                companyRepo.getReferenceById(companyId)
        );
        assignment.setPhone(phone);
        assignment.setAssignedTo(actor);
        assignment.setAssignedBy(actor);
        assignment.setAssignedAt(LocalDateTime.now());

        try {
            return repo.saveAndFlush(assignment);
        } catch (DataIntegrityViolationException e) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Someone else just claimed this conversation"
            );
        }
    }

    public void unassign(
            UserEntity actor,
            Long companyId,
            String phone
    ) {

        assertSameCompany(actor, companyId);
        assertValidPhone(phone);

        repo.findByCompany_IdAndPhone(companyId, phone)
                .ifPresent(repo::delete);
    }

    @Transactional(readOnly = true)
    public boolean canReceiveCall(UserEntity user, Long companyId, String phone) {
        ConversationAssignment assignment =
                repo.findByCompany_IdAndPhone(companyId, phone).orElse(null);

        return isRecipient(user, companyId, assignment);
    }

    /** Everyone who should get the notification or call for this customer. */
    @Transactional(readOnly = true)
    public List<UserEntity> recipients(Long companyId, String phone) {
        ConversationAssignment assignment =
                repo.findByCompany_IdAndPhone(companyId, phone).orElse(null);

        return userRepo.findByCompany_Id(companyId)
                .stream()
                .filter(user -> isRecipient(user, companyId, assignment))
                .toList();
    }

    private boolean isRecipient(
            UserEntity user,
            Long companyId,
            ConversationAssignment assignment
    ) {
        if (user == null
                || user.getCompany() == null
                || !companyId.equals(user.getCompany().getId())
                || !Boolean.TRUE.equals(user.getStatus())) {
            return false;
        }

        return Roles.isManager(user)                       // manager: always
                || assignment == null
                || assignment.getAssignedTo() == null      // unassigned: all staff
                || isAssignedToUser(assignment, user);     // assigned: that staff
    }
}
