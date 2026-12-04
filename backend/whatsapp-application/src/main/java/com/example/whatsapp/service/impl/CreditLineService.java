package com.example.whatsapp.service.impl;

import com.example.whatsapp.entity.Company;
import com.example.whatsapp.repository.CompanyRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpStatus;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.server.ResponseStatusException;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.Map;
import java.util.Set;

@Service
@Slf4j
@RequiredArgsConstructor
public class CreditLineService {

    private static final Set<String> SUPPORTED =
            Set.of("AUD", "EUR", "GBP", "IDR", "INR", "USD");

    private final CompanyRepository companyRepository;

    private final RestClient rest = buildClient();

    // Defaults are empty so the app starts before Meta gives you a credit line.
    @Value("${whatsapp.partner.system-token:}")
    private String systemToken;

    @Value("${whatsapp.partner.credit-line-id:}")
    private String creditLineId;

    @Value("${whatsapp.partner.api-version:${whatsapp.cloud.api-version:v24.0}}")
    private String apiVersion;

    private static RestClient buildClient() {
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(
                HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build());
        factory.setReadTimeout(Duration.ofSeconds(15));

        return RestClient.builder()
                .baseUrl("https://graph.facebook.com")
                .requestFactory(factory)
                .build();
    }

    /** True once Meta has given you a credit line and both settings are filled in. */
    public boolean isEnabled() {
        return systemToken != null && !systemToken.isBlank()
                && creditLineId != null && !creditLineId.isBlank();
    }

    /** Shares the partner credit line with a WABA. Throws ResponseStatusException on failure. */
    public Map<String, Object> share(String wabaId, String currency) {
        if (!isEnabled()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Credit line billing is not configured");
        }
        if (wabaId == null || wabaId.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "WABA id is missing");
        }
        String cur = currency == null ? null : currency.trim().toUpperCase();
        if (cur == null || !SUPPORTED.contains(cur)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Billing currency is missing or unsupported");
        }
        try {
            Map<String, Object> res = rest.post()
                    .uri(b -> b.path("/{v}/{cl}/whatsapp_credit_sharing_and_attach")
                            .queryParam("waba_currency", cur)
                            .queryParam("waba_id", wabaId)
                            .build(apiVersion, creditLineId))
                    .header("Authorization", "Bearer " + systemToken)
                    .retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {});
            log.info("Credit line shared for WABA {}: {}", wabaId, res);
            return res;
        } catch (RestClientResponseException e) {
            // Full body goes to the log only, never to the client.
            log.error("Credit line share failed for WABA {}: {} {}",
                    wabaId, e.getStatusCode(), e.getResponseBodyAsString());
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "Meta could not attach billing to this WhatsApp account");
        } catch (RestClientException e) {
            log.error("Credit line share could not reach Meta for WABA {}", wabaId, e);
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "Could not reach Meta. Please try again.");
        }
    }

    // No @Transactional: the Meta call must not hold a database connection.
    public Map<String, Object> shareForCompany(Long companyId) {
        Company c = companyRepository.findById(companyId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Company not found"));
        return share(c.getWhatsappBusinessAccountId(), c.getBillingCurrency());
    }
}