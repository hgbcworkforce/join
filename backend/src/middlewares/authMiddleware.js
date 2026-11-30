import { supabase } from "../config/supabase.js";
import { verifyAccessToken } from "../config/jwt.js";
import { USER_ROLE } from "../../../shared/userRoles.js";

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

  let decoded;
  try {
    decoded = verifyAccessToken(token);
  } catch {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired authentication token.",
    });
  }

  try {
    const { data: user, error } = await supabase
      .from("users")
      .select("id, full_name, email, role, is_active, session_version")
      .eq("id", decoded.sub)
      .maybeSingle();

    if (error) {
      return next(error);
    }

    if (
      !user ||
      user.is_active !== true ||
      user.session_version !== decoded.sessionVersion
    ) {
      return res.status(401).json({
        success: false,
        message: "Authentication session is no longer valid.",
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

export const requireAdmin = requireRoles(USER_ROLE.ADMIN);
