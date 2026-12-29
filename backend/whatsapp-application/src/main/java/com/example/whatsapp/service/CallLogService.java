package com.example.whatsapp.service;

import com.example.whatsapp.entity.*;
import com.example.whatsapp.repository.CallLogRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
@Transactional
public class CallLogService {

    private final CallLogRepository repo;
    private final ConversationAssignmentService assignments;

    public void created(String callId, Long companyId, String phone, String name,
                        String direction, UserEntity staff) {
        if (repo.findByCallId(callId).isPresent()) return; // repeated webhook

        CallLogEntity log = new CallLogEntity();
        log.setCallId(callId);
        log.setCompanyId(companyId);
        log.setPhone(phone);
        log.setName(name);
        log.setDirection(direction);
        log.setStatus("INBOUND".equals(direction) ? "RINGING" : "CALLING");
        log.setStartedAt(LocalDateTime.now());
        setStaff(log, staff);
        repo.save(log);
    }

    public void answered(String callId, UserEntity staff) {
        repo.findByCallId(callId).ifPresent(log -> {
            if (log.getEndedAt() != null) return;
            log.setStatus("ANSWERED");
            if (log.getAnsweredAt() == null) log.setAnsweredAt(LocalDateTime.now());
            setStaff(log, staff);
        });
    }

    public void rejected(String callId, UserEntity staff) {
        repo.findByCallId(callId).ifPresent(log -> {
            log.setStatus("REJECTED");
            if (log.getEndedAt() == null) log.setEndedAt(LocalDateTime.now());
            setStaff(log, staff);
        });
    }

    public void ended(String callId) {
        repo.findByCallId(callId).ifPresent(log -> {
            if (log.getEndedAt() == null) log.setEndedAt(LocalDateTime.now());
            if ("REJECTED".equals(log.getStatus())) return;

            if (log.getAnsweredAt() != null) {
                log.setStatus("COMPLETED");
            } else {
                log.setStatus("INBOUND".equals(log.getDirection()) ? "MISSED" : "NO_ANSWER");
            }
        });
    }

    // Manager: all calls. Staff: unassigned conversations and their own.
    @Transactional(readOnly = true)
    public List<CallLogEntity> history(Long companyId, UserEntity viewer) {
        if (viewer == null || viewer.getCompany() == null
                || !companyId.equals(viewer.getCompany().getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not your company");
        }

        List<CallLogEntity> calls = repo.findByCompanyIdOrderByStartedAtDesc(companyId);

        if (Roles.isManager(viewer)) return calls;

        Map<String, ConversationAssignment> assigned = assignments.mapForCompany(companyId);

        return calls.stream()
                .filter(c -> {
                    ConversationAssignment a = assigned.get(c.getPhone());
                    return a == null || a.getAssignedTo() == null
                            || a.getAssignedTo().getId().equals(viewer.getId());
                })
                .toList();
    }

    private void setStaff(CallLogEntity log, UserEntity staff) {
        if (staff == null) return;
        log.setStaffId(staff.getId());
        log.setStaffName(staff.getName());
    }
}