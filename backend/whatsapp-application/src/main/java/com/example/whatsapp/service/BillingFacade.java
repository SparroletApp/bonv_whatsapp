package com.example.whatsapp.service;


import com.example.whatsapp.entity.BillingEnums.MessageCategory;
import com.example.whatsapp.entity.BillingEnums.NumberMode;
import com.example.whatsapp.entity.Company;
import com.example.whatsapp.repository.TemplateRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.Collection;

@Slf4j
@Component
@RequiredArgsConstructor
public class BillingFacade {

    private final UsageBillingService usage;
    private final WalletService wallets;
    private final TemplateRepository templateRepo;

    @Value("${billing.enforce-balance:false}")
    private boolean enforceBalance;

    public NumberMode modeOf(Company company) {
        String v = company.getWhatsappNumberMode();
        if (v == null || v.isBlank()) return NumberMode.SHARED;
        try {
            return NumberMode.valueOf(v.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            log.warn("Unknown whatsapp_number_mode '{}' for company {}; treating as SHARED",
                    v, company.getId());
            return NumberMode.SHARED;
        }
    }

    public String templateCategory(Company company, String templateName, String language) {
        try {
            return templateRepo
                    .findByNameAndLanguageAndCompany_Id(templateName, language, company.getId())
                    .map(t -> t.getCategory())
                    .orElse(null);
        } catch (Exception e) {
            log.warn("Could not look up category for template {} ({})", templateName, language, e);
            return null;
        }
    }

    public void recordTemplateSend(Company company, String wamid, Long campaignId,
                                   String templateName, String phone, String category) {
        if (wamid == null || wamid.isBlank()) return;
        try {
            usage.recordSend(company.getId(), wamid, campaignId, templateName, phone,
                    parseCategory(category), modeOf(company));
        } catch (Exception e) {
            log.error("Billing: could not record usage for wamid {} (company {})",
                    wamid, company.getId(), e);
        }
    }

    public boolean hasFundsFor(Company company, String category, Collection<String> phones) {
        if (!enforceBalance) return true;

        MessageCategory cat = parseCategory(category);
        if (cat == null) {
            log.warn("Billing: unknown template category '{}', skipping balance check", category);
            return true;
        }
        try {
            BigDecimal estimate = usage.estimateCost(company.getId(), cat, phones, modeOf(company));
            boolean ok = wallets.canSend(company.getId(), estimate);
            if (!ok) {
                log.warn("Billing: company {} cannot cover estimated cost {}", company.getId(), estimate);
            }
            return ok;
        } catch (PricingService.MissingRateException e) {
            log.warn("Billing: balance check skipped, {}", e.getMessage());
            return true;
        } catch (Exception e) {
            log.error("Billing: balance check failed for company {}", company.getId(), e);
            return true;
        }
    }

    private static MessageCategory parseCategory(String value) {
        if (value == null || value.isBlank()) return null;
        try {
            return MessageCategory.fromMeta(value);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    public void onStatus(String wamid, String status, Boolean billable,
                         String pricingCategory, java.time.Instant ts) {
        try {
            usage.onStatus(wamid, status, billable, pricingCategory, ts);
        } catch (Exception e) {
            log.error("Billing: status handling failed for wamid {}", wamid, e);
        }
    }
}