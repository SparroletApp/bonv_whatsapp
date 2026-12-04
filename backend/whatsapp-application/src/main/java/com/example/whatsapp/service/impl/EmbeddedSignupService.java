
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

import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class EmbeddedSignupService {

    private final CompanyRepository companyRepository;
    private final WhatsappClient whatsappClient;
    private final WhatsappConfig config;

    @Transactional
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

        // Exchange Embedded Signup authorization code
        String accessToken =
                whatsappClient.exchangeEmbeddedSignupCode(dto.getCode());

        // Save WhatsApp credentials
        company.setWhatsappAccessToken(accessToken);
        company.setWhatsappApiVersion(config.getApiVersion());
        company.setWhatsappAppId(config.getAppId());
        company.setWhatsappAppSecret(config.getAppSecret());
        company.setWhatsappBusinessAccountId(dto.getWabaId());
        company.setWhatsappPhoneNumberId(dto.getPhoneNumberId());

        // Generate webhook verification token if missing
        if (company.getWhatsappVerifyToken() == null
                || company.getWhatsappVerifyToken().isBlank()) {
            company.setWhatsappVerifyToken(UUID.randomUUID().toString());
        }

        // Subscribe application to WhatsApp Business Account
        whatsappClient.subscribeApp(company);

        // Register phone number if required
        try {
            whatsappClient.registerPhoneNumber(company, "123456");
        } catch (Exception e) {
            log.warn("Phone registration skipped/failed: {}", e.getMessage());
        }

        companyRepository.save(company);

        log.info(
                "WhatsApp Embedded Signup completed successfully for company {}",
                company.getId()
        );

        return "WhatsApp Business Account connected successfully.";
    }
}
