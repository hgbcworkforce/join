import jwt from "jsonwebtoken";
import { supabase } from "../config/supabase.js";

export const authenticateToken = async (req, res, next) => {
  const authHeader = req.headers["authorization"] || req.headers["Authorization"];
  const xAccessToken = req.headers["x-access-token"];

  let token = null;

  if (authHeader && authHeader.startsWith("Bearer ")) {
    token = authHeader.split(" ")[1];
  } else if (xAccessToken) {
    token = xAccessToken;
  }

  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Access token is missing or unauthorized.",
    });
  }

  const secret = process.env.JWT_SECRET || "default-hgbc-firsttimer-jwt-secret-key-32chars";
  let decoded;
  try {
    decoded = jwt.verify(token, secret);
  } catch {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired authentication token.",
    });
  }

  try {
    const { data: user, error } = await supabase
      .from("users")
      .select("id, full_name, email, role, is_active")
      .eq("id", decoded.id)
      .maybeSingle();

    if (error) {
      return next(error);
    }

    if (!user || user.is_active !== true) {
      return res.status(401).json({
        success: false,
        message: "Account is inactive or no longer exists.",
      });
    }

    req.user = {
      id: user.id,
      email: user.email,
      name: user.full_name,
      role: user.role,
    };
    return next();
  } catch (error) {
    return next(error);
  }
};

export const requireRoles = (...allowedRoles) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: "Unauthorized: Authentication required.",
    });
  }

  const role = req.user.role?.toLowerCase();

  if (!allowedRoles.includes(role)) {
    return res.status(403).json({
      success: false,
      message: "Forbidden: You do not have permission to perform this action.",
    });
  }

  return next();
};

export const requireAdmin = requireRoles("admin");
