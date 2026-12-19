const assert = require("node:assert/strict");
const { spawn, execFileSync } = require("node:child_process");
const { randomUUID } = require("node:crypto");
const { createServer } = require("node:http");
const {
  mkdtempSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
  openSync,
} = require("node:fs");
const { join } = require("node:path");
const { tmpdir } = require("node:os");
const cli = process.env.AI_TOUR_TEST_N8N_CLI;
if (!cli)
  throw new Error(
    "Set AI_TOUR_TEST_N8N_CLI to the n8n 2.49.6 CLI entry point.",
  );
const source = join(__dirname, "workflows");
const dir = mkdtempSync(join(tmpdir(), "trip-n8n-test-"));
const secret = randomUUID() + randomUUID();
const workflows = join(dir, "workflows");
mkdirSync(workflows);
let runner;
const received = new Map();
const repairJobs = new Set();
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const callback = createServer(async (req, res) => {
  const parts = [];
  for await (const part of req) parts.push(part);
  const payload = JSON.parse(Buffer.concat(parts));
  const id = req.url.split("/")[4];
  const list = received.get(id) || [];
  list.push(payload);
  received.set(id, list);
  assert.match(req.headers["x-tripheaven-job-token"], /^[a-f0-9]{64}$/);
  assert.equal(payload.event.schemaVersion, 1);
  assert.equal(payload.event.jobId, id);
  assert.equal(payload.event.taskId, id + ':' + payload.step);
  assert.equal(payload.event.executionId, payload.executionId);
  assert.ok(payload.event.sequenceNumber > 0);
  if (payload.step === "food" && id === failingJob) {
    res.writeHead(500).end("failed");
  } else {
    const result = { schemaVersion: 1, jobId: id, taskId: id + ':' + payload.step, specialistType: payload.step,
      status: 'SUCCESS', candidates: [], sources: [], warnings: [], errors: [], retrievedAt: new Date().toISOString(),
      executionDuration: 1,
      ...(payload.step === 'quality' ? { quality: { repairable: repairJobs.has(id) } } : {}),
    };
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ data: { acknowledged: true, result } }));
  }
});
let failingJob;
const listen = (server) =>
  new Promise((resolve, reject) =>
    server
      .once("error", reject)
      .listen(0, "127.0.0.1", () => resolve(server.address().port)),
  );
async function run() {
  const callbackPort = await listen(callback);
  const reservation = createServer();
  const port = await listen(reservation);
  const broker = createServer();
  const brokerPort = await listen(broker);
  await Promise.all(
    [reservation, broker].map(
      (server) => new Promise((resolve) => server.close(resolve)),
    ),
  );
  const env = {
    ...process.env,
    N8N_USER_FOLDER: dir,
    N8N_ENCRYPTION_KEY: secret,
    N8N_PORT: String(port),
    N8N_RUNNERS_BROKER_PORT: String(brokerPort),
    N8N_LISTEN_ADDRESS: "127.0.0.1",
    N8N_HOST: "127.0.0.1",
    N8N_DIAGNOSTICS_ENABLED: "false",
    N8N_VERSION_NOTIFICATIONS_ENABLED: "false",
    N8N_TEMPLATES_ENABLED: "false",
    N8N_LOG_LEVEL: "info",
    EXECUTIONS_DATA_SAVE_ON_ERROR: "none",
    EXECUTIONS_DATA_SAVE_ON_SUCCESS: "none",
    N8N_SECURE_COOKIE: "false",
  };
  const exec = (args) =>
    execFileSync(process.execPath, [cli, ...args], {
      cwd: dir,
      env,
      encoding: "utf8",
      timeout: 60_000,
    });
  const credentialFile = join(dir, "credential.json");
  const credential = {
    id: "TripHeavenRuntimeTest",
    name: "TripHeaven test credential",
    type: "httpHeaderAuth",
    data: { name: "X-TripHeaven-Webhook-Secret", value: secret },
  };
  writeFileSync(credentialFile, JSON.stringify([credential]), { mode: 0o600 });
  for (const filename of readdirSync(source)) {
    const data = JSON.parse(
      readFileSync(join(source, filename), "utf8").replaceAll(
        "http://host.docker.internal:3000",
        "http://127.0.0.1:" + callbackPort,
      ),
    );
    if (data.id === "TripHeaven_AI_Tour_Main")
      data.nodes[0].credentials = {
        httpHeaderAuth: { id: credential.id, name: credential.name },
      };
    writeFileSync(join(workflows, filename), JSON.stringify(data));
  }
  exec(["import:credentials", "--input=" + credentialFile]);
  console.log(
    exec(["import:workflow", "--separate", "--input=" + workflows]).trim(),
  );
  const log = openSync(join(dir, "n8n.log"), "w");
  runner = spawn(process.execPath, [cli, "start"], {
    cwd: dir,
    env,
    stdio: ["ignore", log, log],
  });
  const base = "http://127.0.0.1:" + port;
  for (let attempt = 0; ; attempt++) {
    const health = await fetch(base + "/rest/settings").catch(() => null);
    if (health?.ok) break;
    if (attempt > 180 || runner.exitCode !== null)
      throw new Error("n8n did not start");
    await wait(250);
  }
  const setup = await fetch(base + "/rest/owner/setup", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: base },
    body: JSON.stringify({
      email: "fixture@example.test",
      firstName: "Fixture",
      lastName: "Owner",
      password: randomUUID() + "Aa1",
    }),
  });
  assert.ok(setup.ok, await setup.text());
  const cookie = setup.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
  assert.ok(cookie);
  const restHeaders = {
    Cookie: cookie,
    "Content-Type": "application/json",
    Origin: base,
  };
  const names = readdirSync(source)
    .map((name) => name.replace(".json", ""))
    .filter((name) => name !== "TripHeaven_AI_Tour_Main");
  for (const id of [...names, "TripHeaven_AI_Tour_Main"]) {
    const draft = await fetch(base + "/rest/workflows/" + id, {
      headers: restHeaders,
    });
    const result = await draft.json();
    assert.ok(draft.ok, JSON.stringify(result));
    const publish = await fetch(base + "/rest/workflows/" + id + "/activate", {
      method: "POST",
      headers: restHeaders,
      body: JSON.stringify({
        versionId: result.data.versionId,
        expectedChecksum: result.data.checksum,
      }),
    });
    assert.ok(publish.ok, await publish.text());
  }
  const post = async (
    change,
    authenticated = true,
    simulateFailure = false,
  ) => {
    const jobId = randomUUID();
    if (simulateFailure) failingJob = jobId;
    if (change.suggestDestination) repairJobs.add(jobId);
    const response = await fetch(base + "/webhook/tripheaven-ai-tour", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(authenticated ? { "X-TripHeaven-Webhook-Secret": secret } : {}),
      },
      body: JSON.stringify({
        jobId,
        schemaVersion: 1,
        attempt: 1,
        callbackToken: "a".repeat(64),
        deadlineAt: new Date(Date.now() + 60000).toISOString(),
        currency: "VND",
        locale: "vi-VN",
        revision: false,
        transport: "AIR",
        lodging: true,
        suggestDestination: false,
        startDate: '2032-09-01', endDate: '2032-09-03', durationDays: 3,
        destinations: [{ id: 8, name: 'Đà Nẵng' }], travellers: { adults: 2, children: 0 }, totalBudget: 12_000_000,
        ...change,
      }),
    });
    assert.ok(
      (authenticated ? [200] : [401, 403]).includes(response.status),
      await response.text(),
    );
    return jobId;
  };
  const waitFor = async (id, terminal = "validation") => {
    for (let attempt = 0; attempt < 120; attempt++) {
      const list = received.get(id);
      if (list?.some((result) => result.step === terminal)) return list;
      await wait(180);
    }
    throw new Error(
      "Callbacks from actual n8n were incomplete: " +
        JSON.stringify(received.get(id)),
    );
  };
  await wait(2000);
  await post({}, false);
  const conventional = await waitFor(await post({}));
  assert.deepEqual(
    conventional.map((item) => item.step),
    [
      "start",
      "supervisor",
      "flight",
      "hotel",
      "destination",
      "food",
      "transport",
      "activity",
      "planner",
      "quality",
      "validation",
    ],
  );
  const land = await waitFor(await post({ transport: "CAR", lodging: false }));
  assert.ok(
    !land.some((item) => item.step === "flight" || item.step === "hotel"),
  );
  const revision = await waitFor(await post({ revision: true }));
  assert.deepEqual(
    revision.map((item) => item.step),
    ["start", "planner", "quality", "validation"],
  );
  const discovery = await waitFor(await post({ suggestDestination: true }));
  assert.ok(discovery.some(entry => entry.step === 'activity'));
  assert.ok(discovery.findIndex((entry) => entry.step === 'discovery') < discovery.findIndex((entry) => entry.step === 'flight'));
  assert.ok(discovery.findIndex((entry) => entry.step === 'quality') < discovery.findIndex((entry) => entry.step === 'optimizer'));
  const invalid = await post({ durationDays: 14 });
  await wait(700);
  assert.equal(received.has(invalid), false);
  const errorRoute = await waitFor(await post({}, true, true), "error");
  assert.ok(
    errorRoute.some((entry) => entry.step === "error") &&
      !errorRoute.some((entry) => entry.step === "validation"),
  );
  console.log(
    "PASS: imported and published all workflows on real n8n 2.49.6; authentication, ordered events, discovery, conditional optimization, road trip skips, one-day revision and error routing verified with mocked backend callbacks.",
  );
}

run()
  .catch((error) => {
    console.error(error);
    console.error("n8n runtime test logs:", dir);
    process.exitCode = 1;
  })
  .finally(() => {
    runner?.kill();
    callback.close();
  });
