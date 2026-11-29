import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

dotenv.config();

const cleanEnvVar = (value) => {
  if (typeof value !== "string") return "";
  return value.trim().replace(/^(['"])(.*)\1$/, "$2");
};

const isServiceRoleKey = (key) => {
  if (key.startsWith("sb_secret_")) {
    return key.length > "sb_secret_".length;
  }

  const parts = key.split(".");
  if (parts.length !== 3) return false;

  try {
    const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    return claims.role === "service_role";
  } catch {
    return false;
  }
};

export const getSupabaseConfig = (env = process.env) => {
  const urlValue = cleanEnvVar(env.SUPABASE_URL);
  const serviceRoleKey = cleanEnvVar(env.SUPABASE_SERVICE_ROLE_KEY);

  let url;
  try {
    url = new URL(urlValue);
  } catch {
    throw new Error("SUPABASE_URL must be a valid Supabase project URL.");
  }

  const isLocalhost = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (
    (url.protocol !== "https:" && !(url.protocol === "http:" && isLocalhost)) ||
    !url.hostname ||
    url.username ||
    url.password ||
    url.hostname.includes("your-project") ||
    (!isLocalhost && !url.hostname.endsWith(".supabase.co"))
  ) {
    throw new Error("SUPABASE_URL must be a valid Supabase project URL.");
  }

  if (!serviceRoleKey || !isServiceRoleKey(serviceRoleKey)) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY must contain a server-side service-role key; anon keys are not accepted."
    );
  }

  return { url: url.toString().replace(/\/$/, ""), serviceRoleKey };
};

const { url, serviceRoleKey } = getSupabaseConfig();

export const supabase = createClient(url, serviceRoleKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});

export const assertSupabaseConnection = async () => {
  const { error } = await supabase.from("users").select("id").limit(0);
  if (error) {
    throw new Error(
      "Supabase connection check failed. Verify the backend service-role configuration and that database migrations are applied."
    );
  }
};
