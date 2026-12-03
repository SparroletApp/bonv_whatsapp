package com.example.whatsapp.service;

import com.example.whatsapp.entity.BillingEnums;
import com.example.whatsapp.entity.ReconciliationRun;
import com.example.whatsapp.repository.MessageUsageRepository;
import com.example.whatsapp.repository.ReconciliationRunRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;

@Slf4j
@Service
@RequiredArgsConstructor
public class ReconciliationService {

    private final MessageUsageRepository usages;
    private final ReconciliationRunRepository runs;
    private final ObjectMapper mapper;

    @Value("${whatsapp.cloud.business-account-id:}")
    private String wabaId;
    @Value("${whatsapp.cloud.access-token:}")
    private String accessToken;
    @Value("${whatsapp.cloud.api-version:v24.0}")
    private String graphVersion;
    @Value("${billing.cost-tolerance:0.50}")
    private BigDecimal costTolerance;

    private final RestClient http = RestClient.create("https://graph.facebook.com");

    @Scheduled(cron = "0 30 3 * * *", zone = "UTC")
    public void nightly() {
        if (wabaId.isBlank() || accessToken.isBlank()) {
            log.info("Reconciliation skipped: PLATFORM_WABA_ID / PLATFORM_WA_TOKEN not configured");
            return;
        }
        LocalDate day = LocalDate.now(ZoneOffset.UTC).minusDays(2);
        reconcile(day, day);
    }

    public ReconciliationRun reconcile(LocalDate from, LocalDate to) {
        if (wabaId.isBlank() || accessToken.isBlank()) {
            throw new IllegalStateException(
                    "Platform WABA ID / access token are not configured (PLATFORM_WABA_ID, PLATFORM_WA_TOKEN)");
        }

        Instant start = from.atStartOfDay(ZoneOffset.UTC).toInstant();
        Instant end = to.plusDays(1).atStartOfDay(ZoneOffset.UTC).toInstant();

        ReconciliationRun run = new ReconciliationRun();
        run.setPeriodStart(from);
        run.setPeriodEnd(to);
        run.setWabaId(wabaId);

        try {
            String body = http.get()
                    .uri("/{v}/{waba}/pricing_analytics?start={s}&end={e}&granularity=DAILY&metric_types={m}",
                            graphVersion, wabaId, start.getEpochSecond(), end.getEpochSecond(),
                            "[\"COST\",\"VOLUME\"]")
                    .header("Authorization", "Bearer " + accessToken)
                    .retrieve()
                    .body(String.class);

            JsonNode root = mapper.readTree(body);
            JsonNode data = root.has("data") ? root.get("data") : root.path("pricing_analytics").path("data");

            BigDecimal metaCost = BigDecimal.ZERO;
            long metaVolume = 0;
            for (JsonNode block : data) {
                for (JsonNode p : block.path("data_points")) {
                    metaCost = metaCost.add(p.path("cost").decimalValue());
                    metaVolume += p.path("volume").asLong(0);
                }
            }

            BigDecimal ourCost = usages.sumSharedMetaCost(start, end);
            long ourVolume = usages.countSharedBillable(start, end);

            run.setMetaCost(metaCost);
            run.setOurCost(ourCost);
            run.setMetaVolume(metaVolume);
            run.setOurVolume(ourVolume);
            run.setCostDifference(metaCost.subtract(ourCost));
            run.setVolumeDifference(metaVolume - ourVolume);
            boolean ok = run.getCostDifference().abs().compareTo(costTolerance) <= 0
                    && run.getVolumeDifference() == 0;
            run.setStatus(ok ? BillingEnums.ReconStatus.MATCHED : BillingEnums.ReconStatus.MISMATCH);
            run.setRawResponse(body.length() > 20000 ? body.substring(0, 20000) : body);
        } catch (Exception e) {
            log.error("Reconciliation failed for {}..{}", from, to, e);
            run.setStatus(BillingEnums.ReconStatus.ERROR);
            run.setRawResponse(e.getMessage());
        }
        return runs.save(run);
    }
}