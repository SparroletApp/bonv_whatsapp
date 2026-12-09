package com.example.whatsapp.service.impl;

import com.example.whatsapp.dto.subscriptiondto.SubscriptionResponse;
import com.example.whatsapp.entity.Company;
import com.example.whatsapp.entity.FeaturesEntity;
import com.example.whatsapp.entity.PlanEntity;
import com.example.whatsapp.entity.SubscriptionEntity;
import com.example.whatsapp.entity.SubscriptionEntity.Status;
import com.example.whatsapp.repository.CompanyRepository;
import com.example.whatsapp.repository.FeaturesRepository;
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
import java.util.Objects;
import java.util.Optional;

@Slf4j
@Service
@RequiredArgsConstructor
public class SubscriptionServiceImpl implements SubscriptionService {

    private final SubscriptionRepository subscriptionRepository;
    private final CompanyRepository companyRepository;
    private final PlanRepository planRepository;
    private final FeaturesRepository featuresRepository;

    // ------------------------------------------------------------------
    // Queries
    // ------------------------------------------------------------------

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

    @Override
    @Transactional(readOnly = true)
    public SubscriptionResponse getUpcomingSubscription(Long companyId) {

        validateCompanyId(companyId);

        return subscriptionRepository
                .findFirstByCompanyIdAndStatusOrderByStartDateAsc(companyId, Status.UPCOMING)
                .map(SubscriptionResponse::from)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "No upcoming subscription found for this company"
                ));
    }

    // ------------------------------------------------------------------
    // Admin flows (no payment)
    // ------------------------------------------------------------------

    /**
     * Admin activates an existing PENDING / EXPIRED subscription without payment.
     * The plan-change rules (upgrade / downgrade / renew) still apply.
     */
    @Override
    @Transactional
    public SubscriptionResponse activateByAdmin(Long subscriptionId) {

        SubscriptionEntity subscription = findSubscription(subscriptionId);

        if (subscription.getStatus() == Status.ACTIVE
                || subscription.getStatus() == Status.UPCOMING) {
            return SubscriptionResponse.from(subscription);
        }

        validateCanActivate(subscription);

        applyPlanChange(subscription, null);

        SubscriptionEntity saved = subscriptionRepository.save(subscription);

        log.info(
                "Subscription {} set to {} by admin without payment for company {}. Start: {}",
                saved.getId(),
                saved.getStatus(),
                saved.getCompany().getId(),
                saved.getStartDate()
        );

        return SubscriptionResponse.from(saved);
    }

    /** Kept for existing controller. Delegates to changePlanByAdmin. */
    @Override
    @Transactional
    public SubscriptionResponse assignByAdmin(Long companyId, Long planId) {
        return changePlanByAdmin(companyId, planId);
    }

    /**
     * Admin changes a company's plan without payment.
     * Upgrade  -> new plan ACTIVE now, current plan CANCELLED.
     * Downgrade / renew -> new plan UPCOMING, starts when the current plan ends.
     */
    @Override
    @Transactional
    public SubscriptionResponse changePlanByAdmin(Long companyId, Long planId) {

        validateCompanyId(companyId);
        validatePlanId(planId);

        Company company = findCompany(companyId);
        PlanEntity plan = findPlan(planId);

        SubscriptionEntity subscription = new SubscriptionEntity();
        subscription.setCompany(company);
        subscription.setPlan(plan);
        subscription.setPricePaid(BigDecimal.ZERO);
        subscription.setCurrency("INR");

        applyPlanChange(subscription, null);

        SubscriptionEntity saved = subscriptionRepository.save(subscription);

        log.info(
                "Admin changed plan for company {} to plan {}. Subscription {} is {} (start {})",
                companyId,
                planId,
                saved.getId(),
                saved.getStatus(),
                saved.getStartDate()
        );

        return SubscriptionResponse.from(saved);
    }

    // ------------------------------------------------------------------
    // User flow (payment required)
    // ------------------------------------------------------------------

    /**
     * Step 1 of a paid plan change. Creates a PENDING subscription only;
     * nothing about the current plan changes until payment is verified.
     * The payment service must attach the razorpayOrderId to this record.
     */
    @Override
    @Transactional
    public SubscriptionResponse initiatePlanChange(Long companyId, Long planId) {

        validateCompanyId(companyId);
        validatePlanId(planId);

        Company company = findCompany(companyId);
        PlanEntity plan = findPlan(planId);

        if (!Boolean.TRUE.equals(plan.getActive())) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Plan is not available"
            );
        }

        SubscriptionEntity pending =
                SubscriptionEntity.pending(company, plan, "INR", null);

        SubscriptionEntity saved = subscriptionRepository.save(pending);

        log.info(
                "Plan change initiated for company {} -> plan {} (subscription {})",
                companyId,
                planId,
                saved.getId()
        );

        return SubscriptionResponse.from(saved);
    }

    /**
     * Step 2 of a paid plan change (Razorpay verify / webhook).
     * Rules are applied at activation time, after payment is confirmed.
     */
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

        // idempotent: webhook retries / double verify calls
        if (subscription.getStatus() == Status.ACTIVE
                || subscription.getStatus() == Status.UPCOMING) {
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

        applyPlanChange(subscription, razorpayPaymentId);

        SubscriptionEntity saved = subscriptionRepository.save(subscription);

        log.info(
                "Subscription {} is now {} for company {}. Start: {}",
                saved.getId(),
                saved.getStatus(),
                saved.getCompany().getId(),
                saved.getStartDate()
        );

        return SubscriptionResponse.from(saved);
    }

    // ------------------------------------------------------------------
    // Cancel
    // ------------------------------------------------------------------

    @Override
    @Transactional
    public SubscriptionResponse cancelSubscription(Long id) {

        SubscriptionEntity subscription = findSubscription(id);

        if (subscription.getStatus() == Status.CANCELLED) {
            return SubscriptionResponse.from(subscription);
        }

        if (subscription.getStatus() != Status.ACTIVE
                && subscription.getStatus() != Status.PENDING
                && subscription.getStatus() != Status.UPCOMING) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Only active, upcoming or pending subscriptions can be cancelled"
            );
        }

        subscription.setStatus(Status.CANCELLED);

        SubscriptionEntity saved = subscriptionRepository.save(subscription);

        log.info("Subscription {} cancelled", id);

        return SubscriptionResponse.from(saved);
    }

    // ------------------------------------------------------------------
    // Scheduler: expire overdue, then promote queued plans
    // ------------------------------------------------------------------

    @Override
    @Scheduled(cron = "0 */5 * * * *")
    @Transactional
    public void expireOverdueSubscriptions() {

        LocalDateTime now = LocalDateTime.now();

        // 1) expire ACTIVE plans whose end date has passed
        List<SubscriptionEntity> overdue =
                subscriptionRepository.findByStatusAndEndDateBefore(Status.ACTIVE, now);

        overdue.forEach(s -> s.setStatus(Status.EXPIRED));
        subscriptionRepository.saveAll(overdue);

        // 2) promote UPCOMING plans whose start time has arrived
        List<SubscriptionEntity> due = subscriptionRepository
                .findByStatusAndStartDateLessThanEqualOrderByStartDateAsc(Status.UPCOMING, now);

        int promoted = 0;

        for (SubscriptionEntity s : due) {

            boolean hasActive = subscriptionRepository
                    .findFirstByCompanyIdAndStatusAndEndDateAfterOrderByEndDateDesc(
                            s.getCompany().getId(),
                            Status.ACTIVE,
                            now
                    )
                    .isPresent();

            if (!hasActive) {
                s.promote();
                syncFeatures(s);
                promoted++;
            }
        }

        subscriptionRepository.saveAll(due);

        if (!overdue.isEmpty() || promoted > 0) {
            log.info("Expired {} subscriptions, promoted {} upcoming", overdue.size(), promoted);
        }
    }

    // ------------------------------------------------------------------
    // Core rule engine
    // ------------------------------------------------------------------

    /**
     * Applies the plan-change rules to the target subscription:
     *  - no current ACTIVE plan      -> target ACTIVE now
     *  - target price > current      -> UPGRADE: current CANCELLED, target ACTIVE now
     *  - target price <= current     -> DOWNGRADE / RENEW: target UPCOMING, starts when current ends
     * A company never keeps more than one UPCOMING subscription.
     */
    private SubscriptionEntity applyPlanChange(SubscriptionEntity target, String paymentId) {

        Long companyId = target.getCompany().getId();
        LocalDateTime now = LocalDateTime.now();

        // only one UPCOMING allowed: cancel any older queued plan
        subscriptionRepository.findByCompanyIdAndStatus(companyId, Status.UPCOMING)
                .stream()
                .filter(s -> !Objects.equals(s.getId(), target.getId()))
                .forEach(s -> s.setStatus(Status.CANCELLED));

        Optional<SubscriptionEntity> current = subscriptionRepository
                .findFirstByCompanyIdAndStatusAndEndDateAfterOrderByEndDateDesc(
                        companyId,
                        Status.ACTIVE,
                        now
                );

        // no active plan: start immediately
        if (current.isEmpty()) {
            target.activateNow(paymentId, now);
            syncFeatures(target);
            return target;
        }

        SubscriptionEntity active = current.get();

        int cmp = target.getPlan().getPrice()
                .compareTo(active.getPlan().getPrice());

        if (cmp > 0) {
            // UPGRADE: highest plan wins, replace current immediately
            active.setStatus(Status.CANCELLED);
            subscriptionRepository.save(active);

            target.activateNow(paymentId, now);
            syncFeatures(target);
        } else {
            // DOWNGRADE or RENEW: start after the current plan ends
            target.schedule(paymentId, active.getEndDate());
        }

        return target;
    }

    /** Copies the plan's limits into the company's FeaturesEntity. Usage counters are left untouched. */
    private void syncFeatures(SubscriptionEntity sub) {

        PlanEntity p = sub.getPlan();

        FeaturesEntity f = featuresRepository
                .findByCompanyId(sub.getCompany().getId())
                .orElseGet(() -> {
                    FeaturesEntity n = new FeaturesEntity();
                    n.setCompany(sub.getCompany());
                    return n;
                });

        f.setPlan(p);
        f.setUserLimit(p.getUserLimit());
        f.setContactLimit(p.getContactLimit());
        f.setTagLimit(p.getTagLimit());
        f.setBotFlowLimit(p.getBotFlowLimit());
        f.setBotReplyLimit(p.getBotReplyLimit());
        f.setMessageLimit(p.getMessageLimit());
        f.setCampaignLimit(p.getCampaignLimit());
        f.setTemplateLimit(p.getTemplateLimit());

        featuresRepository.save(f);
    }


    private void validateCanActivate(SubscriptionEntity subscription) {

        if (subscription.getStatus() == Status.CANCELLED) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Cancelled subscription cannot be activated"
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

    private Company findCompany(Long companyId) {
        return companyRepository.findById(companyId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Company not found"
                ));
    }

    private PlanEntity findPlan(Long planId) {
        return planRepository.findById(planId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Plan not found"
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

    private void validatePlanId(Long planId) {

        if (planId == null || planId <= 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Invalid plan ID"
            );
        }
    }
}