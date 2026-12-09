package com.example.whatsapp.dto.subscriptiondto;

import jakarta.validation.constraints.NotNull;

public record AdminAssignPlanRequest(@NotNull Long planId) {}