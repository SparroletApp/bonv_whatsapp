
package com.example.whatsapp.controller;

import com.example.whatsapp.dto.dashboarddto.DashboardResponseDto;
import com.example.whatsapp.service.DashboardService;

import lombok.RequiredArgsConstructor;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/dashboard")
@RequiredArgsConstructor
public class DashboardController {

    private final DashboardService dashboardService;

    // Super Admin dashboard - all platform statistics
    @GetMapping("/admin/counts")
    public ResponseEntity<DashboardResponseDto> getAdminDashboardCounts() {

        return ResponseEntity.ok(
                dashboardService.getDashboardCounts()
        );
    }

    @GetMapping("/counts/{companyId}")
    public ResponseEntity<DashboardResponseDto> getCompanyDashboardCounts(
            @PathVariable Long companyId) {

        return ResponseEntity.ok(
                dashboardService.getDashboardCounts(companyId)
        );
    }

    @PostMapping("/get-counts")
    public ResponseEntity<DashboardResponseDto> getDashboardCounts() {

        return ResponseEntity.ok(
                dashboardService.getDashboardCounts()
        );
    }
}
