package com.example.whatsapp.service.impl;

import com.example.whatsapp.dto.companydto.CompanyIdDto;
import com.example.whatsapp.dto.companydto.CompanyRequestDto;
import com.example.whatsapp.dto.companydto.CompanyResponseDto;
import com.example.whatsapp.dto.companydto.CompanyUpdateDto;
import com.example.whatsapp.entity.Company;
import com.example.whatsapp.repository.CompanyRepository;
import com.example.whatsapp.service.CompanyService;

import lombok.RequiredArgsConstructor;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Set;

@Service
@RequiredArgsConstructor
@Transactional
public class CompanyServiceImpl implements CompanyService {

    private static final Set<String> SUPPORTED_CURRENCIES =
            Set.of("AUD", "EUR", "GBP", "IDR", "INR", "USD");

    private final CompanyRepository companyRepository;

    @Override
    public CompanyResponseDto createCompany(CompanyRequestDto dto) {
        if (dto.getCompanyName() == null ||
                dto.getCompanyName().trim().isEmpty()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Company name is required");
        }
        Company company = new Company();
        company.setCompanyName(dto.getCompanyName().trim());
        company.setMailUsername(dto.getMailUsername());
        company.setMailPassword(dto.getMailPassword());
        company.setWhatsappAccessToken(dto.getWhatsappAccessToken());
        company.setWhatsappApiVersion(dto.getWhatsappApiVersion());
        company.setWhatsappAppId(dto.getWhatsappAppId());
        company.setWhatsappBusinessAccountId(dto.getWhatsappBusinessAccountId());
        company.setWhatsappPhoneNumberId(dto.getWhatsappPhoneNumberId());
        company.setWhatsappVerifyToken(dto.getWhatsappVerifyToken());
        company.setWhatsappAppSecret(dto.getWhatsappAppSecret());
        company.setBillingCurrency(normalizeCurrency(dto.getBillingCurrency()));
        return mapToResponse(companyRepository.save(company));
    }

    @Override
    @Transactional(readOnly = true)
    public List<CompanyResponseDto> getAllCompanies() {
        return companyRepository.findAll()
                .stream()
                .map(this::mapToResponse)
                .toList();
    }

    @Override
    public String disconnectWhatsApp(Long companyId) {

        Company company = companyRepository.findById(companyId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Company not found"));

        company.setWhatsappAccessToken(null);
        company.setWhatsappApiVersion(null);
        company.setWhatsappAppId(null);
        company.setWhatsappBusinessAccountId(null);
        company.setWhatsappPhoneNumberId(null);
        company.setWhatsappVerifyToken(null);
        company.setWhatsappAppSecret(null);

        companyRepository.save(company);

        return "WhatsApp disconnected successfully";
    }

    @Override
    @Transactional(readOnly = true)
    public CompanyResponseDto getCompanyById(CompanyIdDto dto) {
        Company company = companyRepository.findById(dto.getId())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Company not found"));
        return mapToResponse(company);
    }

    @Override
    public CompanyResponseDto updateCompany(CompanyUpdateDto dto) {
        Company company = companyRepository.findById(dto.getId())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Company not found"));
        if (dto.getCompanyName() == null ||
                dto.getCompanyName().trim().isEmpty()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Company name is required");
        }
        company.setCompanyName(dto.getCompanyName().trim());
        company.setMailUsername(dto.getMailUsername());
        company.setMailPassword(dto.getMailPassword());
        company.setWhatsappAccessToken(dto.getWhatsappAccessToken());
        company.setWhatsappApiVersion(dto.getWhatsappApiVersion());
        company.setWhatsappAppId(dto.getWhatsappAppId());
        company.setWhatsappBusinessAccountId(dto.getWhatsappBusinessAccountId());
        company.setWhatsappPhoneNumberId(dto.getWhatsappPhoneNumberId());
        company.setWhatsappVerifyToken(dto.getWhatsappVerifyToken());
        company.setWhatsappAppSecret(dto.getWhatsappAppSecret());
        // only overwrite when provided, so an update can't accidentally wipe it
        if (dto.getBillingCurrency() != null) {
            company.setBillingCurrency(normalizeCurrency(dto.getBillingCurrency()));
        }
        return mapToResponse(companyRepository.save(company));
    }

    @Override
    public String deleteCompany(CompanyIdDto dto) {
        Company company = companyRepository.findById(dto.getId())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Company not found"));
        companyRepository.delete(company);
        return "Company deleted successfully";
    }

    private String normalizeCurrency(String currency) {
        if (currency == null || currency.isBlank()) return null;
        String v = currency.trim().toUpperCase();
        if (!SUPPORTED_CURRENCIES.contains(v)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Unsupported billing currency. Use one of: " + SUPPORTED_CURRENCIES);
        }
        return v;
    }

    private CompanyResponseDto mapToResponse(Company company) {
        CompanyResponseDto dto = new CompanyResponseDto();
        dto.setId(company.getId());
        dto.setCompanyName(company.getCompanyName());
        dto.setMailUsername(company.getMailUsername());
        dto.setMailPassword(company.getMailPassword());
        dto.setWhatsappAccessToken(company.getWhatsappAccessToken());
        dto.setWhatsappApiVersion(company.getWhatsappApiVersion());
        dto.setWhatsappAppId(company.getWhatsappAppId());
        dto.setWhatsappBusinessAccountId(company.getWhatsappBusinessAccountId());
        dto.setWhatsappPhoneNumberId(company.getWhatsappPhoneNumberId());
        dto.setWhatsappVerifyToken(company.getWhatsappVerifyToken());
        dto.setWhatsappAppSecret(company.getWhatsappAppSecret());
        dto.setBillingCurrency(company.getBillingCurrency());
        dto.setCreatedAt(company.getCreatedAt());
        dto.setUpdatedAt(company.getUpdatedAt());
        return dto;
    }
}