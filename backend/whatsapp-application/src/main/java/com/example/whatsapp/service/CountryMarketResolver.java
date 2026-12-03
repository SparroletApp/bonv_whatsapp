package com.example.whatsapp.service;


import com.example.whatsapp.entity.CountryMarket;
import com.example.whatsapp.repository.CountryMarketRepository;
import com.google.i18n.phonenumbers.NumberParseException;
import com.google.i18n.phonenumbers.PhoneNumberUtil;
import com.google.i18n.phonenumbers.Phonenumber;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/** Recipient phone number -> ISO country -> Meta pricing market. */
@Slf4j
@Component
@RequiredArgsConstructor
public class CountryMarketResolver {

    public record Resolved(String countryCode, String market) {}

    static final String FALLBACK_MARKET = "Other";

    private final CountryMarketRepository markets;
    private final PhoneNumberUtil util = PhoneNumberUtil.getInstance();
    private final Map<String, String> cache = new ConcurrentHashMap<>();

    public Resolved resolve(String phone) {
        try {
            String e164 = phone.startsWith("+") ? phone : "+" + phone;
            Phonenumber.PhoneNumber n = util.parse(e164, null);
            String region = util.getRegionCodeForNumber(n);
            if (region == null) return new Resolved(null, FALLBACK_MARKET);

            String market = cache.computeIfAbsent(region, r ->
                    markets.findById(r).map(CountryMarket::getMarket).orElse(null));
            if (market == null) {
                log.warn("No Meta market mapped for country {}; using '{}'", region, FALLBACK_MARKET);
                return new Resolved(region, FALLBACK_MARKET);
            }
            return new Resolved(region, market);
        } catch (NumberParseException e) {
            log.warn("Cannot parse phone number for country detection: {}", e.getMessage());
            return new Resolved(null, FALLBACK_MARKET);
        }
    }

    /** Call after editing country_market_map. */
    public void clearCache() { cache.clear(); }
}
