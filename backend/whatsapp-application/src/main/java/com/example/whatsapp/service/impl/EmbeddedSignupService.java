package com.example.whatsapp.service.impl;

import com.example.whatsapp.client.WhatsappClient;
import com.example.whatsapp.config.WhatsappConfig;
import com.example.whatsapp.dto.companydto.EmbeddedSignupRequestDto;
import com.example.whatsapp.entity.Company;
import com.example.whatsapp.repository.CompanyRepository;
import jakarta.transaction.Transactional;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class EmbeddedSignupService {

    private final CompanyRepository companyRepository;
    private final WhatsappClient whatsappClient;
    private final WhatsappConfig config;
    private final CreditLineService creditLineService;

    @Transactional
    public String connect(Long companyId, EmbeddedSignupRequestDto dto) {

        Company company = companyRepository.findById(companyId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Company not found"));

        companyRepository.findByWhatsappPhoneNumberId(dto.getPhoneNumberId())
                .filter(c -> !c.getId().equals(companyId))
                .ifPresent(c -> {
                    throw new ResponseStatusException(HttpStatus.CONFLICT,
                            "This phone number is already connected to another company.");
                });

        String accessToken = whatsappClient.exchangeEmbeddedSignupCode(dto.getCode());

        company.setWhatsappAccessToken(accessToken);
        company.setWhatsappApiVersion(config.getApiVersion());
        company.setWhatsappAppId(config.getAppId());
        company.setWhatsappAppSecret(config.getAppSecret());
        company.setWhatsappBusinessAccountId(dto.getWabaId());
        company.setWhatsappPhoneNumberId(dto.getPhoneNumberId());
        if (company.getWhatsappVerifyToken() == null
                || company.getWhatsappVerifyToken().isBlank()) {
            company.setWhatsappVerifyToken(UUID.randomUUID().toString());
        }

        whatsappClient.subscribeApp(company);

        try {
            whatsappClient.registerPhoneNumber(company, "123456");
        } catch (Exception e) {
            log.warn("Phone register skipped/failed: {}", e.getMessage());
        }

        companyRepository.save(company);

        String creditNote = shareCreditLineSafely(company);

        return "WhatsApp Business Account connected successfully. " + creditNote;
    }

    private String shareCreditLineSafely(Company company) {
        String currency = company.getBillingCurrency() == null
                ? null : company.getBillingCurrency().trim().toUpperCase();

        if (currency == null || currency.isEmpty()) {
            log.warn("Company {} has no billing currency; credit line not shared",
                    company.getId());
            return "Credit line not shared: set a billing currency (INR/USD) for this company, then retry.";
        }

        try {
            creditLineService.share(company.getWhatsappBusinessAccountId(), currency);
            return "Credit line shared (" + currency + ").";
        } catch (Exception e) {
            log.warn("Credit line share failed for company {}: {}",
                    company.getId(), e.getMessage());
            return "Credit line sharing failed; retry from the credit line endpoint.";
        }
    }
}