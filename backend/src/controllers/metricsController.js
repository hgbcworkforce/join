import { supabase } from "../config/supabase.js";
import { z } from "zod";

const dateSchema = z.string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Dates must use YYYY-MM-DD format.")
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, "Dates must be valid calendar dates.");

const dateRangeSchema = z.object({
  startDate: dateSchema,
  endDate: dateSchema,
}).strict();

const getLagosDate = (date) => {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "Africa/Lagos",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .formatToParts(date)
      .map(({ type, value }) => [type, value])
  );

  return `${parts.year}-${parts.month}-${parts.day}`;
};

const getDefaultDateRange = () => {
  const endDate = getLagosDate(new Date());
  const start = new Date(`${endDate}T00:00:00.000Z`);
  start.setUTCDate(start.getUTCDate() - 29);

  return {
    startDate: start.toISOString().slice(0, 10),
    endDate,
  };
};

/**
 * Protected Endpoint: Get aggregate-only dashboard analytics for a selected period
 */
export const getDashboardMetrics = async (req, res, next) => {
  try {
    const hasStartDate = Object.hasOwn(req.query, "startDate");
    const hasEndDate = Object.hasOwn(req.query, "endDate");
    if (hasStartDate !== hasEndDate) {
      return res.status(400).json({
        success: false,
        message: "Both startDate and endDate are required.",
      });
    }

    const parsedRange = dateRangeSchema.safeParse(
      hasStartDate ? req.query : getDefaultDateRange()
    );
    if (!parsedRange.success) {
      return res.status(400).json({
        success: false,
        message: parsedRange.error.issues[0].message,
      });
    }

    const { startDate, endDate } = parsedRange.data;
    if (startDate > endDate) {
      return res.status(400).json({
        success: false,
        message: "startDate must be on or before endDate.",
      });
    }

    const { data, error } = await supabase.rpc("get_dashboard_analytics_with_trend", {
      p_start_date: startDate,
      p_end_date: endDate,
    });

    if (error) throw error;
    if (
      !data ||
      typeof data !== "object" ||
      Array.isArray(data) ||
      !data.period ||
      !data.current ||
      !data.previous ||
      !data.submissionTrend
    ) {
      throw new Error("Dashboard analytics query returned an invalid result.");
    }

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
};
