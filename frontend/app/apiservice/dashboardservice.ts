import api from "./apiservice";

export interface DashboardResponseDto {
    totalCompanies: number;
    totalUsers: number;
    activeUsers: number;
    inactiveUsers: number;
    totalContacts: number;
}

const dashboardService = {
    // Company dashboard
    getDashboardCounts: async (
        companyId: number
    ): Promise<DashboardResponseDto> => {
        const response = await api.get<DashboardResponseDto>(
            `/dashboard/counts/${companyId}`
        );

        return response;
    },

    // Super Admin dashboard
    getAdminDashboardCounts: async (): Promise<DashboardResponseDto> => {
        const response = await api.get<DashboardResponseDto>(
            "/dashboard/admin/counts"
        );

        return response;
    },
};

export default dashboardService;