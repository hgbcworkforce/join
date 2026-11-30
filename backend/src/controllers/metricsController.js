import { supabase } from "../config/supabase.js";

/**
 * Protected Endpoint: Get aggregated metrics for dashboard cards
 */
export const getDashboardMetrics = async (req, res, next) => {
  try {
    const { data, error } = await supabase.rpc("get_dashboard_metrics", {
      p_as_of: new Date().toISOString(),
    });

    if (error) throw error;
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new Error("Dashboard metrics query returned an invalid result.");
    }

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
};
