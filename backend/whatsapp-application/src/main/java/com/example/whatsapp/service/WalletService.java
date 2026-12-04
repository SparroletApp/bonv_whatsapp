package com.example.whatsapp.service;

import com.example.whatsapp.entity.BillingEnums;
import com.example.whatsapp.entity.BillingMode;
import com.example.whatsapp.entity.Wallet;
import com.example.whatsapp.entity.WalletTransaction;
import com.example.whatsapp.repository.WalletRepository;
import com.example.whatsapp.repository.WalletTransactionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Optional;

@Service
@RequiredArgsConstructor
public class WalletService {

    private final WalletRepository wallets;
    private final WalletTransactionRepository txns;
    private final ApplicationEventPublisher events;

    @Transactional
    public Wallet createWallet(Long companyId, String currency) {
        return wallets.findByCompanyId(companyId).orElseGet(() -> {
            Wallet w = new Wallet();
            w.setCompanyId(companyId);
            w.setCurrency(currency);
            return wallets.save(w);
        });
    }

    @Transactional(readOnly = true)
    public boolean hasWallet(Long companyId) {
        return wallets.findByCompanyId(companyId).isPresent();
    }

    /**
     * Pre-send check.
     * META_DIRECT: Meta charges the customer's own card, so the wallet must not block sending.
     * WALLET: balance plus credit limit must cover the estimated cost.
     */
    @Transactional(readOnly = true)
    public boolean canSend(Long companyId, BigDecimal estimatedCost) {
        return wallets.findByCompanyId(companyId)
                .map(w -> {
                    if (w.getBillingMode() == BillingMode.META_DIRECT) return true;
                    return w.getBalance().add(w.getCreditLimit()).compareTo(estimatedCost) >= 0;
                })
                .orElse(false);
    }

    /** Called from the Embedded Signup connect flow: WALLET if the credit line was attached, else META_DIRECT. */
    @Transactional
    public Wallet setBillingMode(Long companyId, BillingMode mode, String currency) {
        Wallet w = wallets.lockByCompanyId(companyId).orElseGet(() -> createWallet(companyId, currency));
        w.setBillingMode(mode);
        w.setUpdatedAt(Instant.now());
        return wallets.save(w);
    }

    @Transactional
    public WalletTransaction credit(Long companyId, BigDecimal amount, BillingEnums.TxnType type,
                                    String reference, String description) {
        return apply(companyId, amount, type, reference, description, true);
    }

    @Transactional(readOnly = true)
    public Optional<Wallet> find(Long companyId) {
        return wallets.findByCompanyId(companyId);
    }

    @Transactional(readOnly = true)
    public org.springframework.data.domain.Page<WalletTransaction> history(
            Long companyId, org.springframework.data.domain.Pageable pageable) {
        return txns.findByCompanyIdOrderByCreatedAtDesc(companyId, pageable);
    }

    @Transactional
    public WalletTransaction debit(Long companyId, BigDecimal amount, BillingEnums.TxnType type,
                                   String reference, String description) {
        return apply(companyId, amount, type, reference, description, false);
    }

    private WalletTransaction apply(Long companyId, BigDecimal amount, BillingEnums.TxnType type,
                                    String reference, String description, boolean credit) {
        if (amount == null || amount.signum() <= 0) {
            throw new IllegalArgumentException("Amount must be positive");
        }
        Wallet w = wallets.lockByCompanyId(companyId)
                .orElseThrow(() -> new IllegalStateException("No wallet for company " + companyId));

        Optional<WalletTransaction> existing = txns.findByReference(reference);
        if (existing.isPresent()) return existing.get();

        BigDecimal newBalance = credit ? w.getBalance().add(amount) : w.getBalance().subtract(amount);
        w.setBalance(newBalance);
        w.setUpdatedAt(Instant.now());

        if (credit && newBalance.compareTo(w.getLowBalanceThreshold()) > 0) {
            w.setLowBalanceAlerted(false);
        }
        if (!credit && newBalance.compareTo(w.getLowBalanceThreshold()) <= 0 && !w.isLowBalanceAlerted()) {
            w.setLowBalanceAlerted(true);
            events.publishEvent(new LowBalanceEvent(companyId, newBalance, w.getLowBalanceThreshold()));
        }
        wallets.save(w);

        WalletTransaction t = new WalletTransaction();
        t.setWalletId(w.getId());
        t.setCompanyId(companyId);
        t.setType(type);
        t.setAmount(amount);
        t.setBalanceAfter(newBalance);
        t.setReference(reference);
        t.setDescription(description);
        return txns.save(t);
    }
}