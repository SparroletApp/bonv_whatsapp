package com.example.whatsapp.controller;

import com.example.whatsapp.entity.BillingEnums;
import com.example.whatsapp.entity.Company;
import com.example.whatsapp.entity.Wallet;
import com.example.whatsapp.repository.CompanyRepository;
import com.example.whatsapp.repository.MessageUsageRepository;
import com.example.whatsapp.repository.WalletRepository;
import com.example.whatsapp.service.WalletService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;

@RestController
@RequestMapping("/api/billing/admin")
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class AdminWalletController {

    private final WalletService wallets;
    private final WalletRepository walletRepo;
    private final MessageUsageRepository usages;
    private final CompanyRepository companies;

    public record AdjustRequest(Long companyId, BigDecimal amount, String note, String currency) {}

    public record CategoryRow(String market, String category, long messages, BigDecimal amount) {}

    public record CompanyUsageDto(Long companyId, String companyName, BigDecimal balance,
                                  String currency, long messages, BigDecimal spend,
                                  List<CategoryRow> rows) {}

    private void validate(AdjustRequest r) {
        if (r == null || r.companyId() == null || r.amount() == null || r.amount().signum() <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Company ID and a positive amount are required");
        }
    }

    @PostMapping("/credit")
    public Object credit(@RequestBody AdjustRequest r) {
        validate(r);
        if (!wallets.hasWallet(r.companyId())) {
            wallets.createWallet(r.companyId(), r.currency() == null ? "INR" : r.currency());
        }
        return wallets.credit(r.companyId(), r.amount(), BillingEnums.TxnType.ADMIN_CREDIT,
                "ADM:" + UUID.randomUUID(), r.note() == null || r.note().isBlank() ? "Admin credit" : r.note());
    }

    @PostMapping("/debit")
    public Object debit(@RequestBody AdjustRequest r) {
        validate(r);
        if (!wallets.hasWallet(r.companyId())) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Company has no wallet");
        }
        return wallets.debit(r.companyId(), r.amount(), BillingEnums.TxnType.ADMIN_DEBIT,
                "ADM:" + UUID.randomUUID(), r.note() == null || r.note().isBlank() ? "Admin debit" : r.note());
    }

    @GetMapping("/usage")
    public List<CompanyUsageDto> usage(@RequestParam(defaultValue = "30") int days) {
        Instant to = Instant.now().plus(1, ChronoUnit.DAYS);
        Instant from = days > 0 ? Instant.now().minus(days, ChronoUnit.DAYS) : Instant.EPOCH;

        Map<Long, List<CategoryRow>> byCompany = new LinkedHashMap<>();
        for (Object[] r : usages.usageSummary(from, to)) {
            byCompany.computeIfAbsent((Long) r[0], k -> new ArrayList<>())
                    .add(new CategoryRow((String) r[1], r[2] == null ? "UNKNOWN" : r[2].toString(),
                            ((Number) r[3]).longValue(), (BigDecimal) r[4]));
        }

        Map<Long, Wallet> walletMap = new HashMap<>();
        walletRepo.findAll().forEach(w -> walletMap.put(w.getCompanyId(), w));

        Set<Long> ids = new LinkedHashSet<>(walletMap.keySet());
        ids.addAll(byCompany.keySet());

        Map<Long, String> names = new HashMap<>();
        for (Company c : companies.findAllById(ids)) names.put(c.getId(), c.getCompanyName());

        return ids.stream().map(id -> {
            List<CategoryRow> rows = byCompany.getOrDefault(id, List.of());
            Wallet w = walletMap.get(id);
            return new CompanyUsageDto(id, names.getOrDefault(id, "Company " + id),
                    w == null ? BigDecimal.ZERO : w.getBalance(),
                    w == null ? "INR" : w.getCurrency(),
                    rows.stream().mapToLong(CategoryRow::messages).sum(),
                    rows.stream().map(CategoryRow::amount).reduce(BigDecimal.ZERO, BigDecimal::add),
                    rows);
        }).toList();
    }
}