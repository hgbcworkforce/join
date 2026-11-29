import jwt from "jsonwebtoken";

const TOKEN_EXPIRY = "7d";
const MIN_SECRET_BYTES = 32;

export const getJwtSecret = (secret = process.env.JWT_SECRET) => {
  if (typeof secret !== "string" || Buffer.byteLength(secret, "utf8") < MIN_SECRET_BYTES) {
    throw new Error("JWT_SECRET must be explicitly configured with at least 32 bytes.");
  }

  return secret;
};

export const assertJwtConfiguration = () => {
  getJwtSecret();
};

export const signAccessToken = (user) => {
  if (!user?.id || !Number.isSafeInteger(user.session_version) || user.session_version < 0) {
    throw new Error("Cannot issue an access token without a valid user session version.");
  }

  return jwt.sign(
    {
      sub: user.id,
      sessionVersion: user.session_version,
    },
    getJwtSecret(),
    {
      algorithm: "HS256",
      expiresIn: TOKEN_EXPIRY,
    }
  );
};

export const verifyAccessToken = (token) => {
  const decoded = jwt.verify(token, getJwtSecret(), { algorithms: ["HS256"] });

  if (
    typeof decoded !== "object" ||
    decoded === null ||
    typeof decoded.sub !== "string" ||
    !Number.isSafeInteger(decoded.sessionVersion) ||
    decoded.sessionVersion < 0
  ) {
    throw new jwt.JsonWebTokenError("Invalid access token claims.");
  }

  return decoded;
};
