package com.example.whatsapp.service;

import com.example.whatsapp.entity.BillingEnums;
import com.example.whatsapp.entity.CompanyPricingRule;
import com.example.whatsapp.entity.ExchangeRate;
import com.example.whatsapp.entity.MetaRateCard;
import com.example.whatsapp.repository.CompanyPricingRuleRepository;
import com.example.whatsapp.repository.ExchangeRateRepository;
import com.example.whatsapp.repository.MetaRateCardRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.Comparator;

@Service
@RequiredArgsConstructor
public class PricingService {

    private static final int SCALE = 6;

    private final MetaRateCardRepository rates;
    private final CompanyPricingRuleRepository rules;
    private final ExchangeRateRepository fxRates;

    @Value("${billing.wallet-currency:INR}")
    private String walletCurrency;

    public record PriceQuote(BigDecimal metaCost, String metaCurrency, BigDecimal fxRate,
                             BigDecimal metaCostWallet, BigDecimal markup, BigDecimal charge) {
        static PriceQuote free(String currency) {
            BigDecimal z = BigDecimal.ZERO.setScale(SCALE);
            return new PriceQuote(z, currency, BigDecimal.ONE, z, z, z);
        }
    }

    public static class MissingRateException extends RuntimeException {
        public MissingRateException(String message) { super(message); }
    }

    public PriceQuote quote(Long companyId, String market, BillingEnums.MessageCategory category,
                            BillingEnums.NumberMode mode, LocalDate on) {
        if (category == null || category.isFreeByDefault()) {
            return PriceQuote.free(walletCurrency);
        }

        MetaRateCard card = rates.findEffective(market, category, on, PageRequest.of(0, 1))
                .stream().findFirst()
                .orElseThrow(() -> new MissingRateException(
                        "No rate for " + market + " / " + category + " on " + on));

        BigDecimal fx = BigDecimal.ONE;
        if (!card.getCurrency().equalsIgnoreCase(walletCurrency)) {
            fx = fxRates.findLatest(card.getCurrency(), walletCurrency, on, PageRequest.of(0, 1))
                    .stream().findFirst().map(ExchangeRate::getRate)
                    .orElseThrow(() -> new MissingRateException(
                            "No FX rate " + card.getCurrency() + "->" + walletCurrency + " on " + on));
        }

        BigDecimal metaCostWallet = card.getRate().multiply(fx).setScale(SCALE, RoundingMode.HALF_UP);
        BigDecimal markup = computeMarkup(companyId, category, metaCostWallet);
        BigDecimal charge = (mode == BillingEnums.NumberMode.OWN) ? markup : metaCostWallet.add(markup);

        return new PriceQuote(card.getRate(), card.getCurrency(), fx, metaCostWallet, markup, charge);
    }

    private BigDecimal computeMarkup(Long companyId, BillingEnums.MessageCategory category, BigDecimal metaCostWallet) {
        CompanyPricingRule rule = rules.findCandidates(companyId, category).stream()
                .max(Comparator.comparingInt(r ->
                        (r.getCompanyId() != null ? 2 : 0) + (r.getCategory() != null ? 1 : 0)))
                .orElse(null);
        if (rule == null) return BigDecimal.ZERO.setScale(SCALE);

        if (rule.getMarkupType() == BillingEnums.MarkupType.PERCENT) {
            return metaCostWallet.multiply(rule.getMarkupValue())
                    .divide(BigDecimal.valueOf(100), SCALE, RoundingMode.HALF_UP);
        }
        return rule.getMarkupValue().setScale(SCALE, RoundingMode.HALF_UP);
    }
}

