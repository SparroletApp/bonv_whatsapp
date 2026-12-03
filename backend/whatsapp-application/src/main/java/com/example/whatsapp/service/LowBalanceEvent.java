package com.example.whatsapp.service;

import java.math.BigDecimal;

public record LowBalanceEvent(Long companyId, BigDecimal balance, BigDecimal threshold) {}
