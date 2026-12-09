
package com.example.whatsapp.service.impl;

import com.example.whatsapp.dto.subscriptiondto.SubscriptionResponse;
import com.example.whatsapp.entity.Company;
import com.example.whatsapp.entity.PlanEntity;
import com.example.whatsapp.entity.SubscriptionEntity;
import com.example.whatsapp.entity.SubscriptionEntity.Status;
import com.example.whatsapp.repository.CompanyRepository;
import com.example.whatsapp.repository.PlanRepository;
import com.example.whatsapp.repository.SubscriptionRepository;
import com.example.whatsapp.service.SubscriptionService;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Slf4j
@Service
@RequiredArgsConstructor
public class SubscriptionServiceImpl implements SubscriptionService {

    private final SubscriptionRepository subscriptionRepository;
    private final CompanyRepository companyRepository;
    private final PlanRepository planRepository;

    @Override
    @Transactional(readOnly = true)
    public SubscriptionResponse getSubscription(Long id) {
        return SubscriptionResponse.from(findSubscription(id));
    }

    @Override
    @Transactional(readOnly = true)
    public List<SubscriptionResponse> getCompanySubscriptions(Long companyId) {

        validateCompanyId(companyId);

        return subscriptionRepository
                .findByCompanyIdOrderByIdDesc(companyId)
                .stream()
                .map(SubscriptionResponse::from)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public SubscriptionResponse getActiveSubscription(Long companyId) {

        validateCompanyId(companyId);

        return subscriptionRepository
                .findFirstByCompanyIdAndStatusAndEndDateAfterOrderByEndDateDesc(
                        companyId,
                        Status.ACTIVE,
                        LocalDateTime.now()
                )
                .map(SubscriptionResponse::from)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "No active subscription found for this company"
                ));
    }

    // Activate subscription without payment
    @Override
    @Transactional
    public SubscriptionResponse activateByAdmin(Long subscriptionId) {

        SubscriptionEntity subscription = findSubscription(subscriptionId);

        if (subscription.getStatus() == Status.ACTIVE) {
            return SubscriptionResponse.from(subscription);
        }

        validateCanActivate(subscription);

        LocalDateTime start = calculateNextStartDate(
                subscription.getCompany().getId()
        );

        subscription.activateByAdmin(start);

        SubscriptionEntity saved = subscriptionRepository.save(subscription);

        log.info(
                "Subscription {} activated without payment for company {}",
                saved.getId(),
                saved.getCompany().getId()
        );

        return SubscriptionResponse.from(saved);
    }

    @Override
    @Transactional
    public SubscriptionResponse cancelSubscription(Long id) {

        SubscriptionEntity subscription = findSubscription(id);

        if (subscription.getStatus() == Status.CANCELLED) {
            return SubscriptionResponse.from(subscription);
        }

        if (subscription.getStatus() != Status.ACTIVE
                && subscription.getStatus() != Status.PENDING) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Only active or pending subscriptions can be cancelled"
            );
        }

        subscription.setStatus(Status.CANCELLED);

        SubscriptionEntity saved = subscriptionRepository.save(subscription);

        log.info("Subscription {} cancelled", id);

        return SubscriptionResponse.from(saved);
    }

    // Activate subscription after Razorpay payment
    @Override
    @Transactional
    public SubscriptionResponse activate(
            String razorpayOrderId,
            String razorpayPaymentId
    ) {

        if (razorpayOrderId == null || razorpayOrderId.isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Razorpay order ID is required"
            );
        }

        if (razorpayPaymentId == null || razorpayPaymentId.isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Razorpay payment ID is required"
            );
        }

        SubscriptionEntity subscription = subscriptionRepository
                .findByRazorpayOrderIdForUpdate(razorpayOrderId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Subscription not found for Razorpay order"
                ));

        if (subscription.getStatus() == Status.ACTIVE) {
            return SubscriptionResponse.from(subscription);
        }

        if (subscription.getStatus() == Status.CANCELLED) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Cancelled subscription cannot be activated"
            );
        }

        if (subscription.getStatus() != Status.PENDING) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Only pending subscriptions can be activated"
            );
        }

        LocalDateTime start = calculateNextStartDate(
                subscription.getCompany().getId()
        );

        subscription.activate(razorpayPaymentId, start);

        SubscriptionEntity saved = subscriptionRepository.save(subscription);

        log.info(
                "Subscription {} activated successfully for company {}. Start: {}",
                saved.getId(),
                saved.getCompany().getId(),
                start
        );

        return SubscriptionResponse.from(saved);
    }

    private LocalDateTime calculateNextStartDate(Long companyId) {

        LocalDateTime now = LocalDateTime.now();

        Optional<SubscriptionEntity> currentSubscription =
                subscriptionRepository
                        .findFirstByCompanyIdAndStatusAndEndDateAfterOrderByEndDateDesc(
                                companyId,
                                Status.ACTIVE,
                                now
                        );

        if (currentSubscription.isPresent()) {

            LocalDateTime currentEndDate =
                    currentSubscription.get().getEndDate();

            if (currentEndDate != null && currentEndDate.isAfter(now)) {
                return currentEndDate;
            }
        }

        return now;
    }

    private void validateCanActivate(SubscriptionEntity subscription) {

        if (subscription.getStatus() == Status.CANCELLED) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Cancelled subscription cannot be activated"
            );
        }

        if (subscription.getStatus() == Status.ACTIVE) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Subscription is already active"
            );
        }

        if (subscription.getStatus() != Status.PENDING
                && subscription.getStatus() != Status.EXPIRED) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Subscription cannot be activated in its current status"
            );
        }
    }

    @Override
    @Scheduled(cron = "0 0 * * * *")
    @Transactional
    public void expireOverdueSubscriptions() {

        LocalDateTime now = LocalDateTime.now();

        List<SubscriptionEntity> overdue =
                subscriptionRepository.findByStatusAndEndDateBefore(
                        Status.ACTIVE,
                        now
                );

        if (overdue.isEmpty()) {
            return;
        }

        overdue.forEach(subscription ->
                subscription.setStatus(Status.EXPIRED)
        );

        subscriptionRepository.saveAll(overdue);

        log.info(
                "Expired {} overdue subscriptions",
                overdue.size()
        );
    }

    // Assign plan to company without payment
    @Override
    @Transactional
    public SubscriptionResponse assignByAdmin(Long companyId, Long planId) {

        validateCompanyId(companyId);

        if (planId == null || planId <= 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Invalid plan ID"
            );
        }

        Company company = companyRepository.findById(companyId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Company not found"
                ));

        PlanEntity plan = planRepository.findById(planId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Plan not found"
                ));

        SubscriptionEntity subscription = new SubscriptionEntity();

        subscription.setCompany(company);
        subscription.setPlan(plan);
        subscription.setPricePaid(BigDecimal.ZERO);
        subscription.setCurrency("INR");

        subscription.setStatus(Status.PENDING);

        LocalDateTime start = calculateNextStartDate(companyId);

        subscription.activateByAdmin(start);

        SubscriptionEntity saved = subscriptionRepository.save(subscription);

        log.info(
                "Plan {} assigned to company {}. Subscription {} starts {}",
                planId,
                companyId,
                saved.getId(),
                start
        );

        return SubscriptionResponse.from(saved);
    }

    private SubscriptionEntity findSubscription(Long id) {

        if (id == null || id <= 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Invalid subscription ID"
            );
        }

        return subscriptionRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Subscription not found"
                ));
    }

    private void validateCompanyId(Long companyId) {

        if (companyId == null || companyId <= 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Invalid company ID"
            );
        }
    }
}
