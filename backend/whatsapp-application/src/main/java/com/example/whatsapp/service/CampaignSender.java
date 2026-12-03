package com.example.whatsapp.service;

import com.example.whatsapp.client.WhatsappClient;
import com.example.whatsapp.entity.CampaignEntity;
import com.example.whatsapp.entity.Company;
import com.example.whatsapp.entity.WhatsappEntity;
import com.example.whatsapp.repository.CampaignRepository;
import com.example.whatsapp.repository.CompanyRepository;
import com.example.whatsapp.repository.WhatsappRepository;
import com.example.whatsapp.util.AppTime;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;

import java.util.List;

@Slf4j
@Component
@RequiredArgsConstructor
public class CampaignSender {

    private final CampaignRepository campaignRepo;
    private final WhatsappRepository messageRepo;
    private final CompanyRepository companyRepo;
    private final WhatsappClient client;
    private final ObjectMapper mapper;
    private final BillingFacade billing;

    @Async("campaignExecutor")
    public void sendAsync(Long campaignId) {

        CampaignEntity campaign = campaignRepo.findById(campaignId).orElse(null);
        if (campaign == null) {
            log.error("Campaign {} not found", campaignId);
            return;
        }

        Long companyId = campaign.getCompany() == null ? null : campaign.getCompany().getId();
        Company company = companyId == null
                ? null
                : companyRepo.findById(companyId).orElse(null);

        if (company == null
                || isBlank(company.getWhatsappAccessToken())
                || isBlank(company.getWhatsappPhoneNumberId())
                || isBlank(company.getWhatsappApiVersion())) {

            log.error("Campaign {}: company WhatsApp settings are missing (companyId={})",
                    campaignId, companyId);

            campaign.setStatus("FAILED");
            campaign.setCompletedAt(AppTime.now());
            campaignRepo.save(campaign);
            return;
        }

        campaign.setStartedAt(AppTime.now());
        campaignRepo.save(campaign);

        List<WhatsappEntity> pending =
                messageRepo.findByCampaignIdAndStatusOrderByIdAsc(campaignId, "PENDING");

        log.info("Campaign {} has {} pending messages", campaignId, pending.size());

        String templateCategory = null;

        if (!pending.isEmpty()) {
            WhatsappEntity first = pending.get(0);

            templateCategory = billing.templateCategory(
                    company, first.getTemplateName(), first.getLanguageCode());

            List<String> phones = pending.stream()
                    .map(WhatsappEntity::getRecipientPhone)
                    .toList();

            if (!billing.hasFundsFor(company, templateCategory, phones)) {

                log.warn("Campaign {} blocked: insufficient wallet balance (companyId={})",
                        campaignId, companyId);

                for (WhatsappEntity m : pending) {
                    m.setStatus("FAILED");
                    m.setErrorMessage("Insufficient wallet balance. Recharge and resend.");
                }
                messageRepo.saveAll(pending);

                campaign.setStatus("FAILED");
                campaign.setCompletedAt(AppTime.now());
                campaignRepo.save(campaign);
                return;
            }
        }

        for (WhatsappEntity m : pending) {
            try {
                m.setStatus("PROCESSING");
                messageRepo.save(m);

                List<String> params = mapper.readValue(
                        m.getTemplateParams() == null ? "[]" : m.getTemplateParams(),
                        new TypeReference<List<String>>() {});

                String wamid = client.sendTemplate(
                        company,
                        m.getRecipientPhone(),
                        m.getTemplateName(),
                        m.getLanguageCode(),
                        params,
                        m.getHeaderType(),
                        m.getHeaderMediaUrl()
                );

                m.setWhatsappMessageId(wamid);
                m.setStatus("SENT");
                m.setSentAt(AppTime.now());
                m.setErrorMessage(null);

                billing.recordTemplateSend(
                        company, wamid, campaignId,
                        m.getTemplateName(), m.getRecipientPhone(), templateCategory);

                log.info("Campaign {} – sent to {} (wamid={})",
                        campaignId, m.getRecipientPhone(), wamid);

            } catch (Exception e) {
                log.error("Campaign {} – send to {} failed",
                        campaignId, m.getRecipientPhone(), e);

                m.setStatus("FAILED");
                String err = e.getMessage();
                if (err == null || err.isBlank()) {
                    err = e.getClass().getSimpleName();
                }
                m.setErrorMessage(err.length() > 1000 ? err.substring(0, 1000) : err);
            }

            messageRepo.save(m);

            try {
                Thread.sleep(120);
            } catch (InterruptedException ie) {
                Thread.currentThread().interrupt();
                break;
            }
        }

        campaign.setStatus("COMPLETED");
        campaign.setCompletedAt(AppTime.now());
        campaignRepo.save(campaign);
    }

    private boolean isBlank(String s) {
        return s == null || s.isBlank();
    }
}