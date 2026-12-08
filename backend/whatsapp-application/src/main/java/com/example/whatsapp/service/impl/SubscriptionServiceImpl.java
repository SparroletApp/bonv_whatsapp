package com.example.whatsapp.service.impl;

import com.example.whatsapp.dto.subscriptiondto.SubscriptionResponse;
import com.example.whatsapp.entity.SubscriptionEntity;
import com.example.whatsapp.entity.SubscriptionEntity.Status;
import com.example.whatsapp.repository.SubscriptionRepository;
import com.example.whatsapp.service.SubscriptionService;
import org.springframework.security.core.Authentication;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Slf4j
@Service
@RequiredArgsConstructor
public class SubscriptionServiceImpl implements SubscriptionService {

    private final SubscriptionRepository subscriptionRepository;

    @Override
    @Transactional(readOnly = true)
    public SubscriptionResponse getSubscription(Long id) {
        return SubscriptionResponse.from(findSubscription(id));
    }

    @Override
    @Transactional(readOnly = true)
    public List<SubscriptionResponse> getCompanySubscriptions(Long companyId) {
        return subscriptionRepository.findByCompanyIdOrderByIdDesc(companyId)
                .stream().map(SubscriptionResponse::from).toList();
    }

    @Override
    @Transactional
    public SubscriptionResponse activateByAdmin(Long subscriptionId) {

        // Check ADMIN role
        Authentication authentication =
                SecurityContextHolder.getContext().getAuthentication();

        boolean isAdmin = authentication != null
                && authentication.getAuthorities().stream()
                .anyMatch(authority ->
                        authority.getAuthority().equals("ROLE_ADMIN")
                                || authority.getAuthority().equals("ADMIN")
                );

        if (!isAdmin) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Only ADMIN can activate subscriptions without payment"
            );
        }

        SubscriptionEntity subscription = findSubscription(subscriptionId);

        if (subscription.getStatus() == Status.ACTIVE) {
            return SubscriptionResponse.from(subscription);
        }

        if (subscription.getStatus() == Status.CANCELLED) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Cancelled subscription cannot be activated"
            );
        }

        LocalDateTime start = LocalDateTime.now();

        Optional<SubscriptionEntity> current =
                subscriptionRepository
                        .findFirstByCompanyIdAndStatusAndEndDateAfterOrderByEndDateDesc(
                                subscription.getCompany().getId(),
                                Status.ACTIVE,
                                start
                        );

        if (current.isPresent()) {
            start = current.get().getEndDate();
        }

        subscription.activateByAdmin(start);

        return SubscriptionResponse.from(
                subscriptionRepository.save(subscription)
        );
    }
    @Override
    @Transactional(readOnly = true)
    public SubscriptionResponse getActiveSubscription(Long companyId) {
        return subscriptionRepository
                .findFirstByCompanyIdAndStatusAndEndDateAfterOrderByEndDateDesc(
                        companyId, Status.ACTIVE, LocalDateTime.now())
                .map(SubscriptionResponse::from)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "No active subscription for this company"));
    }

    @Override
    @Transactional
    public SubscriptionResponse cancelSubscription(Long id) {
        SubscriptionEntity subscription = findSubscription(id);
        if (subscription.getStatus() == Status.CANCELLED) {
            return SubscriptionResponse.from(subscription);
        }
        subscription.setStatus(Status.CANCELLED);
        return SubscriptionResponse.from(subscriptionRepository.save(subscription));
    }

    @Override
    @Transactional
    public SubscriptionResponse activate(String razorpayOrderId, String razorpayPaymentId) {
        SubscriptionEntity subscription = subscriptionRepository
                .findByRazorpayOrderIdForUpdate(razorpayOrderId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Subscription not found for order"));

        // Idempotent: verify call and webhook can both arrive
        if (subscription.getStatus() == Status.ACTIVE) {
            return SubscriptionResponse.from(subscription);
        }
        if (subscription.getStatus() == Status.CANCELLED) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Subscription was cancelled");
        }

        // If the company already has an active plan, start the new one after it ends
        LocalDateTime start = LocalDateTime.now();
        Optional<SubscriptionEntity> current = subscriptionRepository
                .findFirstByCompanyIdAndStatusAndEndDateAfterOrderByEndDateDesc(
                        subscription.getCompany().getId(), Status.ACTIVE, start);
        if (current.isPresent()) {
            start = current.get().getEndDate();
        }

        subscription.activate(razorpayPaymentId, start);
        return SubscriptionResponse.from(subscriptionRepository.save(subscription));
    }

    // Requires @EnableScheduling on your application class
    @Override
    @Scheduled(cron = "0 0 * * * *")
    @Transactional
    public void expireOverdueSubscriptions() {
        List<SubscriptionEntity> overdue = subscriptionRepository
                .findByStatusAndEndDateBefore(Status.ACTIVE, LocalDateTime.now());
        overdue.forEach(s -> s.setStatus(Status.EXPIRED));
        subscriptionRepository.saveAll(overdue);
        if (!overdue.isEmpty()) {
            log.info("Expired {} subscriptions", overdue.size());
        }
    }

    private SubscriptionEntity findSubscription(Long id) {
        return subscriptionRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Subscription not found"));
    }
}
