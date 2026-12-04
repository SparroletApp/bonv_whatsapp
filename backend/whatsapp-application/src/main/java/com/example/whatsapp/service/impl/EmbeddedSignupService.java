
package com.example.whatsapp.service.impl;

import com.example.whatsapp.client.WhatsappClient;
import com.example.whatsapp.config.WhatsappConfig;
import com.example.whatsapp.dto.companydto.EmbeddedSignupRequestDto;
import com.example.whatsapp.entity.Company;
import com.example.whatsapp.repository.CompanyRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class EmbeddedSignupService {

    private final CompanyRepository companyRepository;
    private final WhatsappClient whatsappClient;
    private final WhatsappConfig config;
    private final CreditLineService creditLineService;

    public String connect(Long companyId, EmbeddedSignupRequestDto dto) {

        Company company = companyRepository.findById(companyId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Company not found"));

        companyRepository.findByWhatsappPhoneNumberId(dto.getPhoneNumberId())
                .filter(c -> !c.getId().equals(companyId))
                .ifPresent(c -> {
                    throw new ResponseStatusException(
                            HttpStatus.CONFLICT,
                            "This phone number is already connected to another company."
                    );
                });

        // Exchange Embedded Signup code.
        String accessToken =
                whatsappClient.exchangeEmbeddedSignupCode(dto.getCode());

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

        // Subscribe the application to the WABA.
        whatsappClient.subscribeApp(company);

        // Register the phone number.
        try {
            whatsappClient.registerPhoneNumber(company, "123456");
        } catch (Exception e) {
            log.warn("Phone registration skipped/failed: {}", e.getMessage());
        }

        // Persist WhatsApp connection before external credit-line call.
        saveCompany(company);

        // Attach partner credit line.
        String creditNote = shareCreditLineSafely(company);

        return "WhatsApp Business Account connected successfully. "
                + creditNote;
    }

    @Transactional
    protected void saveCompany(Company company) {
        companyRepository.save(company);
    }

    private String shareCreditLineSafely(Company company) {

        String currency = company.getBillingCurrency() == null
                ? null
                : company.getBillingCurrency().trim().toUpperCase();

        if (currency == null || currency.isEmpty()) {
            log.warn(
                    "Company {} has no billing currency; credit line not shared",
                    company.getId()
            );

            return "Credit line not shared: configure the company's billing currency.";
        }

        try {
            Map<String, Object> response = creditLineService.share(
                    company.getWhatsappBusinessAccountId(),
                    currency
            );

            Object allocationId = response == null
                    ? null
                    : response.get("allocation_config_id");

            if (allocationId == null
                    || allocationId.toString().isBlank()) {
                log.warn(
                        "Meta did not return allocation_config_id for company {}. Response: {}",
                        company.getId(),
                        response
                );

                return "Credit line attachment could not be confirmed. Please verify with Meta.";
            }

            log.info(
                    "Credit line attached for company {}. Allocation ID: {}",
                    company.getId(),
                    allocationId
            );

            /*
             * IMPORTANT:
             * Save allocationId in your Company entity or a separate
             * billing entity. This requires adding a database column
             * and the corresponding getter/setter.
             */

            return "Credit line attachment successful. Allocation ID: "
                    + allocationId;

        } catch (Exception e) {
            log.error(
                    "Credit line attachment failed for company {}: {}",
                    company.getId(),
                    e.getMessage(),
                    e
            );

            return "WhatsApp connected, but credit-line attachment failed: "
                    + e.getMessage();
        }
    }
}
