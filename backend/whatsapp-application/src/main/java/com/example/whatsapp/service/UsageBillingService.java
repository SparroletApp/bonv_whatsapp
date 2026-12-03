package com.example.whatsapp.service;

import com.example.whatsapp.entity.BillingEnums;
import com.example.whatsapp.entity.MessageUsage;
import com.example.whatsapp.repository.MessageUsageRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Collection;
import java.util.Map;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class UsageBillingService {

    private final MessageUsageRepository usages;
    private final PricingService pricing;
    private final CountryMarketResolver resolver;
    private final WalletService wallets;          // add this line

    @Transactional
    public void recordSend(Long companyId, String wamid, Long campaignId, String templateName,
                           String recipientPhone, BillingEnums.MessageCategory templateCategory, BillingEnums.NumberMode mode) {
        if (usages.existsByWamid(wamid)) return;

        CountryMarketResolver.Resolved r = resolver.resolve(recipientPhone);
        MessageUsage u = new MessageUsage();
        u.setCompanyId(companyId);
        u.setWamid(wamid);
        u.setCampaignId(campaignId);
        u.setTemplateName(templateName);
        u.setRecipientPhone(recipientPhone);
        u.setRecipientCountryCode(r.countryCode());
        u.setMarket(r.market());
        u.setCategory(templateCategory);
        u.setNumberMode(mode);
        u.setStatus(BillingEnums.MessageStatus.SENT);
        usages.save(u);
    }


    @Transactional
    public void onStatus(String wamid, String status, Boolean billable,
                         String pricingCategory, Instant timestamp) {
        MessageUsage u = usages.lockByWamid(wamid).orElse(null);
        if (u == null) {
            log.warn("Status for unknown wamid {} (sent outside the billing flow?)", wamid);
            return;
        }
        BillingEnums.MessageStatus incoming = parseStatus(status);
        if (incoming == null) return;

        if (incoming == BillingEnums.MessageStatus.FAILED) {
            if (!u.isCharged()) u.setStatus(BillingEnums.MessageStatus.FAILED);
            usages.save(u);
            return;
        }
        if (u.getStatus() != BillingEnums.MessageStatus.FAILED && incoming.rank > u.getStatus().rank) {
            u.setStatus(incoming);
        }
        if (billable != null) u.setBillable(billable);

        try {
            BillingEnums.MessageCategory c = BillingEnums.MessageCategory.fromMeta(pricingCategory);
            if (c != null) u.setCategory(c);
        } catch (IllegalArgumentException e) {
            log.warn("Unknown pricing category '{}' for {}", pricingCategory, wamid);
        }

        if (incoming == BillingEnums.MessageStatus.DELIVERED || incoming == BillingEnums.MessageStatus.READ) {
            if (u.getDeliveredAt() == null) u.setDeliveredAt(timestamp != null ? timestamp : Instant.now());
            chargeIfDue(u);
        }
        usages.save(u);
    }

    private void chargeIfDue(MessageUsage u) {
        if (u.isCharged()) return;

        if (Boolean.FALSE.equals(u.getBillable())) {
            u.setChargedAmount(BigDecimal.ZERO);
            u.setCharged(true);
            u.setChargedAt(Instant.now());
            u.setBillingError(null);
            return;
        }
        if (u.getCategory() == null) { u.setBillingError("Category unknown"); return; }
        if (!wallets.hasWallet(u.getCompanyId())) { u.setBillingError("No wallet for company"); return; }

        try {
            LocalDate on = LocalDate.ofInstant(u.getDeliveredAt(), ZoneOffset.UTC);
            PricingService.PriceQuote q = pricing.quote(
                    u.getCompanyId(), u.getMarket(), u.getCategory(), u.getNumberMode(), on);

            u.setMetaCost(q.metaCost());
            u.setMetaCurrency(q.metaCurrency());
            u.setFxRate(q.fxRate());
            u.setMetaCostWallet(q.metaCostWallet());
            u.setMarkupAmount(q.markup());
            u.setChargedAmount(q.charge());

            if (q.charge().signum() > 0) {
                if (!wallets.canSend(u.getCompanyId(), q.charge())) {
                    u.setBillingError("Insufficient wallet balance");
                    return;
                }
                wallets.debit(u.getCompanyId(), q.charge(), BillingEnums.TxnType.DEBIT_MESSAGE,
                        "MSG:" + u.getWamid(), u.getCategory() + " to " + u.getMarket());
            }
            u.setCharged(true);
            u.setChargedAt(Instant.now());
            u.setBillingError(null);
        } catch (PricingService.MissingRateException e) {
            log.error("Pricing failed for {}: {}", u.getWamid(), e.getMessage());
            u.setBillingError(truncate(e.getMessage()));
        }
    }

    @Scheduled(fixedDelayString = "${billing.retry-delay-ms:300000}")
    @Transactional
    public void retryFailedCharges() {
        for (MessageUsage u : usages.findRetryable(PageRequest.of(0, 200))) {
            u.setBillingError(null);
            chargeIfDue(u);
            usages.save(u);
        }
    }

    /** Estimate a campaign's cost before sending; combine with WalletService.canSend(). */
    @Transactional(readOnly = true)
    public BigDecimal estimateCost(Long companyId, BillingEnums.MessageCategory category,
                                   Collection<String> phones, BillingEnums.NumberMode mode) {
        Map<String, Long> perMarket = phones.stream().collect(
                Collectors.groupingBy(p -> resolver.resolve(p).market(), Collectors.counting()));
        LocalDate today = LocalDate.now(ZoneOffset.UTC);
        BigDecimal total = BigDecimal.ZERO;
        for (var e : perMarket.entrySet()) {
            BigDecimal one = pricing.quote(companyId, e.getKey(), category, mode, today).charge();
            total = total.add(one.multiply(BigDecimal.valueOf(e.getValue())));
        }
        return total;
    }

    private static BillingEnums.MessageStatus parseStatus(String s) {
        if (s == null) return null;
        return switch (s.toLowerCase()) {
            case "sent" -> BillingEnums.MessageStatus.SENT;
            case "delivered" -> BillingEnums.MessageStatus.DELIVERED;
            case "read" -> BillingEnums.MessageStatus.READ;
            case "failed" -> BillingEnums.MessageStatus.FAILED;
            default -> null;
        };
    }

    private static String truncate(String s) {
        return s == null ? null : (s.length() > 250 ? s.substring(0, 250) : s);
    }
}
