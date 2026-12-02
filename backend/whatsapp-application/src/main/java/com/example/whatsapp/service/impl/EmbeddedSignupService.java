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

        // Code is valid only ~30 seconds, so exchange immediately.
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
        return "WhatsApp Business Account connected successfully.";
    }
}