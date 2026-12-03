import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE_NAME = "pjlp_session";

function getJwtSecret() {
  const secret =
    process.env.AUTH_SECRET ||
    "fallback-development-secret-change-in-production-32chars";
  return new TextEncoder().encode(secret);
}

export async function signSessionJwt(payload, expiresInHours = 12) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${expiresInHours}h`)
    .sign(getJwtSecret());
}

export async function verifySessionJwt(token) {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    return payload;
  } catch {
    return null;
  }
}
