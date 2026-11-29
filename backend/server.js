import dotenv from "dotenv";
import app from "./src/app.js";
import { assertJwtConfiguration } from "./src/config/jwt.js";
import { assertSupabaseConnection } from "./src/config/supabase.js";

dotenv.config();
assertJwtConfiguration();
await assertSupabaseConnection();

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`=========================================`);
  console.log(`🚀 HGBC First-Timer Backend API Running`);
  console.log(`📡 Port: ${PORT}`);
  console.log(`🌐 Mode: ${process.env.NODE_ENV || "development"}`);
  console.log(`🔗 Health: http://localhost:${PORT}/api/health`);
  console.log(`=========================================`);
});
