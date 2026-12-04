package com.example.whatsapp.controller;

import com.example.whatsapp.entity.BillingMode;
import com.example.whatsapp.entity.Wallet;
import com.example.whatsapp.repository.MessageUsageRepository;
import com.example.whatsapp.service.WalletService;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;

@RestController
@RequestMapping("/api/billing")
@RequiredArgsConstructor
public class BillingController {

    private final WalletService wallets;
    private final MessageUsageRepository usages;

    // Empty until Meta approves you as a Solution Partner and gives you a credit line.
    @Value("${meta.credit-line-id:}")
    private String creditLineId;

    public record WalletDto(BigDecimal balance, String currency,
                            BigDecimal creditLimit, BigDecimal lowBalanceThreshold,
                            String billingMode) {}

    public record TxnDto(Long id, String type, BigDecimal amount, BigDecimal balanceAfter,
                         String reference, String description, Instant createdAt) {}

    public record UsageRow(String market, String category, long messages, BigDecimal amount) {}

    public record UsageDto(long totalMessages, BigDecimal totalSpend, List<UsageRow> rows) {}

    @GetMapping("/wallet")
    public WalletDto wallet(@RequestParam Long companyId) {
        Wallet w = wallets.find(companyId).orElse(null);
        if (w == null) {
            // No wallet yet: wallet mode only makes sense if we actually have a credit line.
            BillingMode fallback = creditLineId == null || creditLineId.isBlank()
                    ? BillingMode.META_DIRECT
                    : BillingMode.WALLET;
            return new WalletDto(BigDecimal.ZERO, "INR", BigDecimal.ZERO, BigDecimal.ZERO,
                    fallback.name());
        }
        BillingMode mode = w.getBillingMode() == null ? BillingMode.WALLET : w.getBillingMode();
        return new WalletDto(w.getBalance(), w.getCurrency(), w.getCreditLimit(),
                w.getLowBalanceThreshold(), mode.name());
    }

    @GetMapping("/transactions")
    public List<TxnDto> transactions(@RequestParam Long companyId,
                                     @RequestParam(defaultValue = "0") int page,
                                     @RequestParam(defaultValue = "20") int size) {
        return wallets.history(companyId, PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 100)))
                .map(t -> new TxnDto(t.getId(), t.getType().name(), t.getAmount(), t.getBalanceAfter(),
                        t.getReference(), t.getDescription(), t.getCreatedAt()))
                .getContent();
    }

    @GetMapping("/usage")
    public UsageDto usage(@RequestParam Long companyId, @RequestParam(defaultValue = "30") int days) {
        Instant to = Instant.now().plus(1, ChronoUnit.DAYS);
        Instant from = days > 0 ? Instant.now().minus(days, ChronoUnit.DAYS) : Instant.EPOCH;

        List<UsageRow> rows = usages.companyUsage(companyId, from, to).stream()
                .map(r -> new UsageRow((String) r[0],
                        r[1] == null ? "UNKNOWN" : r[1].toString(),
                        ((Number) r[2]).longValue(),
                        (BigDecimal) r[3]))
                .toList();

        long msgs = rows.stream().mapToLong(UsageRow::messages).sum();
        BigDecimal spend = rows.stream().map(UsageRow::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
        return new UsageDto(msgs, spend, rows);
    }
}