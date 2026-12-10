
import api from "./apiservice";

export interface DashboardResponseDto {
    totalCompanies: number;
    totalUsers: number;
    activeUsers: number;
    inactiveUsers: number;
    totalContacts: number;
}

const dashboardService = {

    getDashboardCounts: async (
        companyId: number
    ): Promise<DashboardResponseDto> => {
        return await api.get<DashboardResponseDto>(
            `/dashboard/counts/${companyId}`
        );
    },

};

export default dashboardService;
