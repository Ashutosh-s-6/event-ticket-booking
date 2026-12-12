const localOrigin = "http://127.0.0.1:5173";

export function appOrigin() {
  const configuredOrigin = new URL(process.env.APP_ORIGIN ?? localOrigin);
  const localHttp = configuredOrigin.protocol === "http:" &&
    ["127.0.0.1", "localhost", "[::1]"].includes(configuredOrigin.hostname) &&
    process.env.NODE_ENV !== "production";

  if (configuredOrigin.protocol !== "https:" && !localHttp) {
    throw new Error("APP_ORIGIN must use HTTPS outside local development.");
  }

  return configuredOrigin.origin;
}

export function authSecret() {
  const secret = Buffer.from(process.env.AUTH_SECRET ?? "");
  if (secret.length < 32) throw new Error("AUTH_SECRET must be at least 32 bytes.");
  return secret;
}
