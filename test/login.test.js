import { test } from "node:test";
import assert from "node:assert/strict";
import { SignJWT, exportJWK, generateKeyPair } from "jose";
import worker from "../src/worker.js";

const TEAM = "test.cloudflareaccess.com";
const { publicKey, privateKey } = await generateKeyPair("RS256");
const stranger = await generateKeyPair("RS256");
const jwk = { ...(await exportJWK(publicKey)), kid: "k1", alg: "RS256" };
globalThis.fetch = async () => Response.json({ keys: [jwk] });

const env = {
  ACCESS_TEAM: TEAM, ACCESS_AUD: "app-1",
  ASSETS: { fetch: async () => new Response("the page") },
  DB: { prepare: () => ({ all: async () => ({ results: [] }) }) },
};
const pass = ({ key = privateKey, aud = "app-1", iss = `https://${TEAM}`, exp = "1h" } = {}) =>
  new SignJWT({ email: "a@example.com" }).setProtectedHeader({ alg: "RS256", kid: "k1" }).setAudience(aud).setIssuer(iss).setIssuedAt().setExpirationTime(exp).sign(key);
const visit = async (token, { path = "/", host = "https://watches.example.com", settings = env } = {}) =>
  (await worker.fetch(new Request(host + path, { headers: token ? { "Cf-Access-Jwt-Assertion": token } : {} }), settings)).status;

test("someone signed in gets the page and the collection", async () => {
  assert.equal(await visit(await pass()), 200);
  assert.equal(await visit(await pass(), { path: "/api/watches" }), 200);
});

test("everyone else is turned away", async () => {
  for (const path of ["/", "/app.js", "/api/watches", "/api/export.csv", "/photos/1-a"]) assert.equal(await visit(null, { path }), 403, path);
  assert.equal(await visit("nonsense"), 403);
  assert.equal(await visit(await pass({ key: stranger.privateKey })), 403);
  assert.equal(await visit(await pass({ aud: "another-app" })), 403);
  assert.equal(await visit(await pass({ iss: "https://other.cloudflareaccess.com" })), 403);
  assert.equal(await visit(await pass({ exp: "-1h" })), 403);
});

test("without the login settings it only answers on this computer", async () => {
  for (const missing of [{ ACCESS_TEAM: "" }, { ACCESS_AUD: "" }, { ACCESS_TEAM: "", ACCESS_AUD: "" }])
    assert.equal(await visit(await pass(), { settings: { ...env, ...missing } }), 403);
  const off = { ...env, ACCESS_TEAM: undefined, ACCESS_AUD: undefined };
  assert.equal(await visit(null, { host: "http://localhost:8787", path: "/api/watches", settings: off }), 200);
  assert.equal(await visit(null, { host: "http://localhost:8787", path: "/api/watches" }), 403);
});
