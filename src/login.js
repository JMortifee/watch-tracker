import { createRemoteJWKSet, jwtVerify } from "jose";
import { UserError } from "./lib.js";

let keys, keysFrom;

// Cloudflare Access shows the login page and decides who gets in. This checks that a visit really came through it.
// Both settings are kept in Cloudflare. Without them the app only answers on this computer.
export async function checkLogin(request, env, url) {
  if (!env.ACCESS_TEAM && !env.ACCESS_AUD && ["localhost", "127.0.0.1"].includes(url.hostname)) return;
  if (!env.ACCESS_TEAM || !env.ACCESS_AUD) throw new UserError("Login isn't set up yet.", 403);
  const issuer = `https://${env.ACCESS_TEAM.trim().replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;
  if (keysFrom !== issuer) {
    keys = createRemoteJWKSet(new URL(`${issuer}/cdn-cgi/access/certs`));
    keysFrom = issuer;
  }
  try {
    await jwtVerify(request.headers.get("Cf-Access-Jwt-Assertion") ?? "", keys, { issuer, audience: env.ACCESS_AUD.trim(), algorithms: ["RS256"] });
  } catch (e) {
    console.error("login check failed", e.code ?? e);
    throw new UserError("Please refresh the page and sign in again.", 403);
  }
}
