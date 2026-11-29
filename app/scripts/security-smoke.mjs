import assert from "node:assert/strict";

const baseUrl = process.env.SECURITY_TEST_BASE_URL || "http://127.0.0.1:3100";

async function request(path, expectedStatus, init) {
  const response = await fetch(`${baseUrl}${path}`, { redirect: "manual", ...init });
  assert.equal(response.status, expectedStatus, `${path} retornou ${response.status}`);
  return response;
}

const login = await request("/login", 200);
assert.equal(login.headers.get("x-content-type-options"), "nosniff");
assert.equal(login.headers.get("x-frame-options"), "DENY");
assert.equal(login.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
assert.match(login.headers.get("content-security-policy") || "", /frame-ancestors 'none'/);
assert.equal(login.headers.get("x-powered-by"), null);

const home = await request("/", 307);
assert.equal(home.headers.get("location"), "/login");

for (const path of ["/api/auth/me", "/api/agenda", "/api/patients", "/api/relatorios", "/api/settings", "/api/contractions"]) {
  await request(path, 401);
}
await request("/api/admin", 403);
await request("/api/settings/users", 403);
await request(`/api/patient-invite?token=${"a".repeat(64)}`, 404);

console.log("Security smoke tests: 13 verificações aprovadas.");
