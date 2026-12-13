import {
  getDashboardActivity,
  getDashboardStats,
  getProjectAnalytics,
} from '../services/analyticsService.js';

export async function dashboardStats(request, response) {
  const stats = await getDashboardStats(request.user.id, request.validatedQuery?.projectId);
  response.status(200).json({
    success: true,
    data: stats,
  });
}

export async function dashboardActivity(request, response) {
  const result = await getDashboardActivity(request.user.id, request.validatedQuery);
  response.status(200).json({
    success: true,
    data: result.activities,
    pagination: result.pagination,
  });
}

export async function projectAnalytics(request, response) {
  const analytics = await getProjectAnalytics(request.user.id, request.params.projectId);
  response.status(200).json({
    success: true,
    data: analytics,
  });
}
