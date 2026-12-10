package com.example.whatsapp.service;

import com.example.whatsapp.dto.dashboarddto.DashboardResponseDto;

public interface DashboardService {

    DashboardResponseDto getDashboardCounts();
    DashboardResponseDto getDashboardCounts(Long companyId);
}