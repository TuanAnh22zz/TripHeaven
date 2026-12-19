/* Run against a throwaway PostgreSQL cluster. Starts its own API and webhook simulator. */
const assert = require('node:assert/strict');
const { execFileSync, spawn } = require('node:child_process');
const { createHmac, randomUUID } = require('node:crypto');
const {
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  writeFileSync,
} = require('node:fs');
const { createServer } = require('node:http');
const { tmpdir } = require('node:os');
const { resolve, join } = require('node:path');

const root = resolve(__dirname, '..');
const pg =
  process.env.AI_TOUR_TEST_PG_BIN || '/opt/homebrew/opt/postgresql@16/bin';
const quiet = { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] };
const temp = mkdtempSync(join(tmpdir(), 'tripheaven-ai-tour-'));
const callbackSecret = 'local-test-callback-capability-secret';
const webhookSecret = 'local-test-webhook-shared-secret';
const jwtSecret = 'local-test-api-user-jwt-secret';
const payosChecksum = 'local-test-payos-checksum';
const sign = require('jsonwebtoken').sign;
const steps = [
  'start',
  'supervisor',
  'discovery',
  'flight',
  'hotel',
  'destination',
  'food',
  'transport',
  'activity',
  'planner',
  'quality',
  'optimizer',
  'validation',
];

const request = {
  departure: 'TP.HCM',
  destinationIds: [1],
  suggestDestination: false,
  currency: 'VND',
  budgetBasis: 'TOTAL_GROUP',
  startDate: dateOffset(30),
  endDate: dateOffset(32),
  adults: 4,
  children: 2,
  childAges: [5, 8],
  group: 'FAMILY',
  transport: 'AIR',
  budgetAmount: 24_000_000,
  includedCosts: ['flight', 'hotel', 'activity', 'food'],
  flexibleBudget: false,
  lodging: true,
  rooms: 2,
  guestsPerRoom: 3,
  preferences: ['Biển', 'Ẩm thực'],
  pace: 'RELAXED',
};
const pending = new Map();
let payloadWasReceived;
let api;
let backend;
let dbRunning = false;

function dateOffset(offset) {
  return new Date(Date.now() + 86_400_000 * offset).toISOString().slice(0, 10);
}
function command(file, args) {
  return execFileSync(join(pg, file), args, quiet);
}
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
function listen(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(server.address().port));
  });
}
async function freePort() {
  const server = createServer();
  const port = await listen(server);
  await new Promise((resolve) => server.close(resolve));
  return port;
}

async function http(path, method = 'GET', body, userId = 1, headers = {}) {
  const token = userId
    ? sign(
        { user_id: userId, username: 'fixture-' + userId, role: userId === 3 ? 'Admin' : 'Customer' },
        jwtSecret,
        { expiresIn: '5m' },
      )
    : '';
  const res = await fetch(api + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...headers,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { code: res.status, ...(await res.json()) };
}

async function callback(
  payload,
  step,
  override = {},
  legacy = false,
  eventOverride = {},
) {
  const executionId = 'exec-' + payload.attempt;
  const event = {
    schemaVersion: 1,
    jobId: payload.jobId,
    attempt: payload.attempt,
    executionId,
    taskId: payload.jobId + ':' + step,
    eventId: executionId + ':' + payload.attempt + ':' + step,
    stage: step,
    taskType: step,
    sequenceNumber: [...steps, 'error'].indexOf(step) + 1,
    status: step === 'error' ? 'FAILED' : 'RUNNING',
    messageCode: step === 'error' ? 'CALLBACK_FAILURE' : 'STEP_STARTED',
    occurredAt: new Date().toISOString(),
    ...eventOverride,
  };
  return http(
    '/internal/ai-tours/jobs/' + payload.jobId + '/step',
    'POST',
    {
      step,
      attempt: payload.attempt,
      executionId,
      ...(legacy ? {} : { event }),
    },
    null,
    { 'X-TripHeaven-Job-Token': payload.callbackToken, ...override },
  );
}

const n8n = createServer(async (message, response) => {
  if (
    message.method !== 'POST' ||
    message.url !== '/webhook/tripheaven-ai-tour' ||
    message.headers['x-tripheaven-webhook-secret'] !== webhookSecret
  ) {
    response.writeHead(401).end();
    return;
  }
  const chunks = [];
  for await (const chunk of message) chunks.push(chunk);
  const payload = JSON.parse(Buffer.concat(chunks));
  pending.set(payload.jobId + '.' + payload.attempt, payload);
  payloadWasReceived = payload;
  response.writeHead(200, { 'content-type': 'application/json' }).end('{}');
});

async function waitForPayload(jobId, attempt = 1) {
  for (let retry = 0; retry < 80; retry++) {
    const payload = pending.get(jobId + '.' + attempt);
    if (payload) return payload;
    await sleep(70);
  }
  throw new Error('Webhook not dispatched for ' + jobId);
}

async function apply(payload, sequence = steps, legacy = false) {
  for (const step of sequence) {
    const reply = await callback(payload, step, {}, legacy);
    assert.equal(reply.code, 200, step + ' ' + JSON.stringify(reply));
  }
}

async function generate(body, key = randomUUID(), user = 1) {
  const reply = await http('/ai-tours/generate', 'POST', body, user, {
    'Idempotency-Key': key,
  });
  assert.equal(reply.code, 202, JSON.stringify(reply));
  assert.ok(reply.data.id);
  assert.ok(!('callbackToken' in reply.data));
  return reply.data;
}

async function run() {
  const port = await freePort();
  const dbPort = await freePort();
  const webhookPort = await listen(n8n);
  const data = join(temp, 'db');
  mkdirSync(data);
  command('initdb', [
    '-D',
    data,
    '-A',
    'trust',
    '-U',
    'trip_test',
    '--locale=C',
    '--encoding=UTF8',
  ]);
  command('pg_ctl', [
    '-D',
    data,
    '-o',
    '-h 127.0.0.1 -p ' + dbPort + ' -k ' + temp,
    '-l',
    join(temp, 'postgres.log'),
    '-w',
    'start',
  ]);
  dbRunning = true;
  api = 'http://127.0.0.1:' + port;
  const log = openSync(join(temp, 'backend.log'), 'w');
  const preload = join(temp, 'gemini-test.cjs');
  writeFileSync(
    preload,
    `
    const path = ${JSON.stringify(root)};
    require(path + '/node_modules/reflect-metadata');
    const { GeminiProviderService } = require(path + '/dist/modules/ai/gemini-provider.service');
    GeminiProviderService.prototype.embedMany = async function (input) { return input.map(() => [1, ...Array(1535).fill(0)]); };
    GeminiProviderService.prototype.streamAnswer = async function* (system, _context, input) {
      if (system.startsWith('Bạn là trợ lý lên kế hoạch du lịch TripHeaven')) {
        const { message } = JSON.parse(input);
        const fields = message.includes('Đà Lạt') ? { destinationIds: [2] } :
          message.includes('Mỗi người') ? { budgetBasis: 'PER_PERSON' } :
          { departure: 'TP.HCM', destinationIds: [1], startDate: '2027-01-01', durationDays: 3,
            adults: 2, children: 0, budgetAmount: 4000000, budgetBasis: 'TOTAL_GROUP' };
        yield JSON.stringify({ assistantMessage: 'Mình đã cập nhật tóm tắt chuyến đi.', updatedFields: fields,
          evidence: Object.fromEntries(Object.keys(fields).map(key => [key, message])) });
        return;
      }
      if (!system.startsWith('Bạn là nhân viên tư vấn')) throw new Error('Simulated model outage');
      yield 'Mình có thể giúp bạn tìm tour phù hợp.';
    };
    const axios = require(path + '/node_modules/axios/dist/node/axios.cjs').default;
    const post = axios.post.bind(axios);
    axios.post = (url, data, config) => {
      if (url === 'https://api-merchant.payos.vn/v2/payment-requests') {
        return Promise.resolve({ data: { code: '00', data: { orderCode: data.orderCode, amount: data.amount,
          paymentLinkId: 'fixture-link-' + data.orderCode,
          checkoutUrl: 'https://pay.payos.vn/web/fixture-' + data.orderCode } } });
      }
      if (url === 'https://generativelanguage.googleapis.com/v1beta/interactions') {
        if (data.store !== false) throw new Error('The grounding interaction must use store:false');
        return Promise.resolve({ data: { steps: [
          { type: 'google_search_result', result: [{ search_suggestions: '<a href="https://www.google.com/search?q=Da+Nang">Đà Nẵng</a>' }] },
          { type: 'model_output', content: [{ type: 'text', text: 'Thông tin nguồn kiểm thử.',
            annotations: [{ type: 'url_citation', url: 'https://example.test/visitor', title: 'Nguồn kiểm thử' }] }] },
        ] } });
      }
      return post(url, data, config);
    };
    const get = axios.get.bind(axios);
    axios.get = (url, config) => url === 'https://serpapi.com/search.json'
      ? Promise.reject(new Error('Simulated travel provider outage')) : get(url, config);
  `,
  );
  backend = spawn(
    process.execPath,
    ['--require', preload, join(root, 'dist/main.js')],
    {
      cwd: temp,
      env: {
        PATH: process.env.PATH,
        DB_NAME: 'postgres',
        DB_USERNAME: 'trip_test',
        DB_HOST: '127.0.0.1',
        DB_PORT: String(dbPort),
        DB_PASSWORD: 'test',
        PORT: String(port),
        JWT_SECRET: jwtSecret,
        JWT_EXPIRES_IN: '1h',
        GOOGLE_CLIENT_ID: 'local-test.apps.googleusercontent.com',
        N8N_TOUR_WEBHOOK_URL:
          'http://127.0.0.1:' + webhookPort + '/webhook/tripheaven-ai-tour',
        N8N_WEBHOOK_SECRET: webhookSecret,
        N8N_CALLBACK_SECRET: callbackSecret,
        AI_TOUR_SERPAPI_KEY: 'local-test-provider-key',
        AI_TOUR_DEMO_MODE: 'true',
        AI_TOUR_GROUNDING_ENABLED: 'true',
        GEMINI_MODEL: 'gemini-fixture',
        GEMINI_API_KEY: 'local-test-gemini-key',
        PAYOS_CLIENT_ID: 'local-test-payos-client',
        PAYOS_API_KEY: 'local-test-payos-api',
        PAYOS_CHECKSUM_KEY: payosChecksum,
      },
      stdio: ['ignore', log, log],
    },
  );
  for (let retry = 0; retry < 100; retry++) {
    if ((await http('/ai-tours/configuration').catch(() => null))?.code === 200)
      break;
    if (backend.exitCode !== null || retry === 99)
      throw new Error(
        'Backend did not start: ' +
          readFileSync(join(temp, 'backend.log'), 'utf8').slice(-2000),
      );
    await sleep(70);
  }
  const psql = [
    '-h',
    '127.0.0.1',
    '-p',
    String(dbPort),
    '-U',
    'trip_test',
    '-d',
    'postgres',
    '-v',
    'ON_ERROR_STOP=1',
  ];
  command('psql', [...psql, '-f', join(root, 'sql/001-ai-rag.sql')]);
  command('psql', [...psql, '-f', join(root, 'sql/006-ai-tour-builder.sql')]);
  command('psql', [...psql, '-f', join(root, 'sql/007-ai-tour-progress.sql')]);
  for (let repeat = 0; repeat < 2; repeat++) {
    for (const file of ['008-ai-tour-conversations.sql', '009-ai-tour-quotes-booking.sql']) {
      command('psql', [...psql, '-f', join(root, 'sql', file)]);
    }
  }
  command('psql', [
    ...psql,
    '-c',
    `
    INSERT INTO users (username,email,role,created_at,updated_at) VALUES ('test-a','a@example.test','Customer',NOW(),NOW()), ('test-b','b@example.test','Customer',NOW(),NOW()), ('test-admin','admin@example.test','Admin',NOW(),NOW());
    INSERT INTO destinations (name,slug) VALUES ('Đà Nẵng','da-nang'), ('Đà Lạt','da-lat');
    INSERT INTO tour_types (name,slug) VALUES ('Biển','bien');
    INSERT INTO tours (name,slug,duration_days,tour_type_id,created_at) VALUES ('Tour biển Đà Nẵng','tour-bien',3,1,NOW());
    INSERT INTO tour_destinations (tour_id,destination_id) VALUES (1,1);
    INSERT INTO itineraries (tour_id,day_number,title,description,"createdAt","updatedAt") VALUES (1,1,'Biển Mỹ Khê','Tham quan',NOW(),NOW());
    INSERT INTO price_options (tour_id,option_name,price) VALUES (1,'Người lớn',2000000);
  `,
  ]);

  const conversations = '/ai-tours/conversations';
  assert.equal((await http(conversations, 'POST', {}, null)).code, 401);
  const started = await http(conversations, 'POST', {});
  assert.equal(started.code, 201, JSON.stringify(started));
  const conversation = conversations + '/' + started.data.id;
  assert.equal((await http(conversation, 'GET', null, 2)).code, 404);
  assert.equal((await http(conversation + '/confirm', 'POST', { version: 1, confirmed: true })).code, 400);
  const sendTurn = (message, version, id = randomUUID()) =>
    http(conversation + '/messages/' + id, 'POST', { message, version });
  const message = 'Từ TP.HCM tới Đà Nẵng 3 ngày cuối tuần sau, 2 người lớn, không có trẻ em, ngân sách 4 triệu.';
  const messageId = randomUUID();
  const extracted = await sendTurn(message, 1, messageId);
  assert.equal(extracted.code, 201, JSON.stringify(extracted));
  assert.equal(extracted.data.draft.departure, 'TP.HCM');
  assert.equal(extracted.data.draft.adults, 2);
  assert.equal(extracted.data.draft.budgetAmount, 4000000);
  assert.equal(extracted.data.draft.startDate, undefined);
  assert.equal(extracted.data.draft.budgetBasis, undefined);
  assert.equal((await sendTurn(message, 1, messageId)).data.messages.length, 2);
  const changed = (await sendTurn('Đổi sang Đà Lạt.', extracted.data.version)).data;
  assert.deepEqual(changed.draft.destinationIds, [2]);
  const basis = (await sendTurn('Mỗi người.', changed.version)).data;
  assert.equal(basis.draft.budgetBasis, 'PER_PERSON');
  assert.equal((await http(conversation)).data.messages.length, 6);
  const completedDraft = await http(conversation + '/draft', 'PATCH', {
    version: basis.version,
    draft: { startDate: dateOffset(35), endDate: dateOffset(37), transport: 'CAR', lodging: false },
  });
  assert.equal(completedDraft.data?.ready, true, JSON.stringify(completedDraft));
  const approval = { version: completedDraft.data.version, confirmed: true };
  const confirmed = await Promise.all([http(conversation + '/confirm', 'POST', approval), http(conversation + '/confirm', 'POST', approval)]);
  assert.ok(confirmed.every(item => item.code === 202), JSON.stringify(confirmed));
  assert.equal(confirmed[0].data.jobId, confirmed[1].data.jobId);
  await apply(await waitForPayload(confirmed[0].data.jobId));
  const conversationJob = (await http('/ai-tours/jobs/' + confirmed[0].data.jobId)).data;
  assert.ok(conversationJob.tourId);
  assert.equal((await http('/ai-tours/' + conversationJob.tourId, 'DELETE')).code, 200);

  const key = randomUUID();
  assert.equal(
    (
      await http('/ai-tours/generate', 'POST', request, null, {
        'Idempotency-Key': key,
      })
    ).code,
    401,
  );
  const job = await generate(request, key);
  assert.equal((await generate(request, key)).id, job.id);
  assert.equal(
    (
      await http(
        '/ai-tours/generate',
        'POST',
        { ...request, budgetAmount: 500 },
        1,
        { 'Idempotency-Key': key },
      )
    ).code,
    409,
  );
  assert.equal(
    (
      await http('/ai-tours/generate', 'POST', request, 1, {
        'Idempotency-Key': randomUUID(),
      })
    ).code,
    409,
  );
  assert.equal(
    (await http('/ai-tours/jobs/' + job.id, 'GET', null, 2)).code,
    404,
  );
  const payload = await waitForPayload(job.id);
  assert.equal(payload.travellers.adults + payload.travellers.children, 6);
  assert.equal(payload.totalBudget, 24_000_000);
  assert.equal(
    (
      await callback(payload, 'start', {
        'X-TripHeaven-Job-Token': '0'.repeat(64),
      })
    ).code,
    401,
  );
  assert.equal(
    (await callback(payload, 'start', {}, false, { sequenceNumber: 7 })).code,
    400,
  );
  await apply(payload, ['start']);
  assert.equal(
    (await callback(payload, 'flight')).code,
    409,
    'flight must wait for supervisor',
  );
  await apply(payload, ['supervisor', 'flight']);
  const resumed = (await http('/ai-tours/jobs/' + job.id)).data;
  assert.equal(resumed.tasks.flight, 'COMPLETED');
  assert.equal(resumed.tasks.hotel, 'PENDING');
  assert.equal(resumed.progress.event.taskType, 'flight');
  assert.ok(resumed.progress.reports.flight.durationMs >= 0);
  assert.equal(
    (await callback(payload, 'supervisor')).data.result.status,
    'SKIPPED',
  );
  assert.equal(
    (await http('/ai-tours/jobs/' + job.id)).data.progress.event.taskType,
    'flight',
  );
  await apply(payload);
  const done = (await http('/ai-tours/jobs/' + job.id)).data;
  assert.equal(done.status, 'PARTIALLY_COMPLETED');
  assert.ok(done.tourId);
  assert.ok(done.progress.quality);
  assert.equal(done.progress.reports.validation.status, 'COMPLETED');
  const result = (await http('/ai-tours/' + done.tourId)).data;
  assert.equal(
    (await http('/ai-tours/' + done.tourId, 'GET', null, 2)).code,
    404,
  );
  assert.equal((await http('/ai-tours', 'GET', null, 2)).data.length, 0);
  assert.equal(result.plan.days.length, 3);
  assert.equal(result.plan.destinations[0].name, 'Đà Nẵng');
  assert.ok(result.plan.demo);
  assert.ok(result.plan.costItems.every((item) => item.status === 'DEMO'));
  assert.equal(
    (await http('/ai-tours')).data.length,
    1,
    'duplicate final callback must not create an extra tour',
  );
  const editing = {
    version: result.version,
    title: 'Chuyến biển gia đình',
    budgetAmount: 500_000,
    saved: true,
  };
  const edited = await http('/ai-tours/' + done.tourId, 'PATCH', editing);
  assert.equal(edited.code, 200);
  assert.ok(
    edited.data.plan.warnings.some((warning) =>
      warning.includes('cao hơn ngân sách'),
    ),
  );
  assert.equal(
    (await http('/ai-tours/' + done.tourId, 'PATCH', editing)).code,
    409,
  );

  const revision = await http(
    '/ai-tours/' + done.tourId + '/regenerate',
    'POST',
    {
      version: edited.data.version,
      day: 2,
      instruction: 'Để buổi sáng tự do',
    },
    1,
    { 'Idempotency-Key': randomUUID() },
  );
  assert.equal(revision.code, 202);
  const revisionPayload = await waitForPayload(revision.data.id);
  assert.equal(revisionPayload.revision, true);
  await apply(revisionPayload, ['start', 'planner', 'quality', 'validation']);
  const revised = (await http('/ai-tours/' + done.tourId)).data;
  assert.notDeepEqual(revised.plan.days[1], edited.data.plan.days[1]);
  assert.deepEqual(
    [revised.plan.days[0], revised.plan.days[2]],
    [edited.data.plan.days[0], edited.data.plan.days[2]],
  );

  const refresh = await http(
    '/ai-tours/' + done.tourId + '/regenerate',
    'POST',
    {
      version: revised.version,
      service: 'hotel',
    },
    1,
    { 'Idempotency-Key': randomUUID() },
  );
  assert.equal(refresh.code, 202);
  await apply(await waitForPayload(refresh.data.id), [
    'start',
    'planner',
    'quality',
    'validation',
  ]);
  const refreshed = (await http('/ai-tours/' + done.tourId)).data;
  assert.deepEqual(refreshed.plan.days, revised.plan.days);
  assert.deepEqual(refreshed.plan.selectedRefs, revised.plan.selectedRefs);

  const land = await generate({
    ...request,
    transport: 'CAR',
    destinationIds: [2],
    endDate: request.startDate,
  });
  const landPayload = await waitForPayload(land.id);
  await apply(landPayload, ['start', 'supervisor']);
  const landRunning = (await http('/ai-tours/jobs/' + land.id)).data;
  assert.equal(landRunning.tasks.flight, 'SKIPPED');
  assert.equal(landRunning.tasks.hotel, 'SKIPPED');
  assert.equal(
    (await http('/ai-tours/jobs/' + land.id + '/cancel', 'POST')).data.status,
    'CANCELLED',
  );
  await apply(landPayload, ['flight', 'validation']);
  assert.equal((await http('/ai-tours/jobs/' + land.id)).data.tourId, null);
  const retry = await http('/ai-tours/jobs/' + land.id + '/retry', 'POST');
  assert.equal(retry.code, 202);
  const retryPayload = await waitForPayload(land.id, 2);
  assert.equal((await callback(landPayload, 'validation')).code, 401);
  await apply(
    retryPayload,
    steps.filter((step) => step !== 'discovery' && step !== 'quality'),
    true,
  );
  const landDone = (await http('/ai-tours/jobs/' + land.id)).data;
  assert.equal(
    (await http('/ai-tours/' + landDone.tourId)).data.plan.days.length,
    1,
  );

  const providerJob = await generate(
    { ...request, rooms: 1, guestsPerRoom: 6 },
    randomUUID(),
    2,
  );
  const providerPayload = await waitForPayload(providerJob.id);
  command('psql', [
    ...psql,
    '-c',
    "UPDATE ai_tour_jobs SET demo = false WHERE id = '" + providerJob.id + "'",
  ]);
  await apply(providerPayload);
  const providerResult = (
    await http('/ai-tours/jobs/' + providerJob.id, 'GET', null, 2)
  ).data;
  assert.equal(providerResult.status, 'PARTIALLY_COMPLETED');
  assert.equal(providerResult.tasks.flight, 'FAILED');
  assert.equal(providerResult.tasks.hotel, 'FAILED');
  assert.equal(providerResult.tasks.planner, 'UNAVAILABLE');
  assert.equal(providerResult.progress.reports.flight.providerRequests, 1);
  assert.equal(providerResult.progress.reports.planner.aiRequests, 1);
  const unpriced = (
    await http('/ai-tours/' + providerResult.tourId, 'GET', null, 2)
  ).data;
  assert.deepEqual(unpriced.plan.costItems, []);
  assert.equal(unpriced.plan.demo, false);

  const researchPath = '/ai-tours/research/' + providerResult.tourId;
  const inquiry = { question: 'Giờ mở cửa bảo tàng?', consent: true };
  assert.equal((await http(researchPath, 'POST', inquiry)).code, 404);
  assert.equal((await http(researchPath, 'POST', { ...inquiry, consent: false }, 2)).code, 400);
  const grounded = await http(researchPath, 'POST', inquiry, 2);
  assert.equal(grounded.code, 200, JSON.stringify(grounded));
  assert.equal(grounded.data.result.sources[0].href, 'https://example.test/visitor');
  assert.match(grounded.data.result.suggestions, /www.google.com\/search/);
  assert.equal((await http(researchPath, 'POST', inquiry, 2)).code, 429);

  const quotePath = '/ai-tours/quotes/tour/' + providerResult.tourId;
  assert.equal((await http('/ai-tours/quotes/tour/' + done.tourId, 'POST', { version: 1 })).code, 400);
  assert.equal((await http(quotePath, 'POST', { version: unpriced.version })).code, 404);
  const quoteRequest = await http(quotePath, 'POST', { version: unpriced.version }, 2);
  assert.equal(quoteRequest.code, 201, JSON.stringify(quoteRequest));
  const quote = quoteRequest.data.quote;
  assert.equal(quote.status, 'PENDING_REVIEW');
  const reviewPath = '/admin/ai-tour-quotes/' + quote.id + '/review';
  const createBooking = '/ai-tours/quotes/' + quote.id + '/booking';
  const bookingInput = { accepted: true, version: quote.version, tourVersion: quote.tourVersion,
    name: 'Khách kiểm thử', email: 'b@example.test', phone: '0900000000' };
  assert.equal((await http(createBooking, 'POST', bookingInput, 2)).code, 409);
  assert.equal((await http(createBooking, 'POST', bookingInput)).code, 404);
  const selections = unpriced.plan.selectedServices.map(service => ({
    category: service.task, serviceRef: service.ref, label: service.name, amount: 120000,
    evidence: 'Xác minh với nhà cung cấp kiểm thử',
  }));
  const missing = unpriced.request.includedCosts.filter(category => !selections.some(line => line.category === category));
  const verified = {
    version: quote.version, action: 'confirm', verified: true, note: 'Ghi nhận giá kiểm thử',
    expiresAt: new Date(Date.now() + 3600000).toISOString(),
    lines: [...selections, ...missing.map(category => ({
      category, label: category, amount: 200000, evidence: 'Xác minh với nhà cung cấp kiểm thử',
    }))],
  };
  assert.equal((await http(reviewPath, 'POST', verified, 2)).code, 403);
  assert.equal((await http(reviewPath, 'POST', { ...verified, lines: [] }, 3)).code, 400);
  assert.equal((await http(reviewPath, 'POST', { ...verified, version: quote.version + 1 }, 3)).code, 409);
  const reviewed = await http(reviewPath, 'POST', verified, 3);
  assert.equal(reviewed.code, 201, JSON.stringify(reviewed));
  const total = verified.lines.reduce((sum, line) => sum + line.amount, 0);
  assert.equal(reviewed.data.quote.total, total);
  command('psql', [...psql, '-c', "UPDATE ai_tour_quotes SET expires_at = NOW() - INTERVAL '1 minute' WHERE id = '" + quote.id + "'"]);
  assert.equal((await http(quotePath, 'GET', null, 2)).data.quote.status, 'EXPIRED');
  assert.equal((await http(createBooking, 'POST', bookingInput, 2)).code, 409);
  command('psql', [...psql, '-c', "UPDATE ai_tour_quotes SET expires_at = NOW() + INTERVAL '1 hour' WHERE id = '" + quote.id + "'"]);
  assert.equal((await http(createBooking, 'POST', { ...bookingInput, tourVersion: quote.tourVersion + 1 }, 2)).code, 409);
  const newBookings = await Promise.all([http(createBooking, 'POST', bookingInput, 2), http(createBooking, 'POST', bookingInput, 2)]);
  assert.ok(newBookings.every(item => item.code === 201), JSON.stringify(newBookings));
  const { bookingId } = newBookings[0].data;
  assert.equal(newBookings[1].data.bookingId, bookingId);
  const detailPath = '/booking/' + bookingId;
  const bookingDetail = await http(detailPath, 'GET', null, 2);
  assert.equal(bookingDetail.data.booking_type, 'AI_TOUR');
  assert.equal(Number(bookingDetail.data.total_price), total);
  assert.equal((await http(detailPath)).code, 404);
  const paymentPath = detailPath + '/payos-payment';
  const paymentLink = await http(paymentPath, 'POST', {}, 2);
  assert.equal(paymentLink.code, 201, JSON.stringify(paymentLink));
  assert.equal(paymentLink.data.amount, total);
  const orderCode = paymentLink.data.orderCode;
  assert.equal((await http(paymentPath, 'POST', {}, 2)).data.orderCode, orderCode);
  const webhook = (amount) => {
    const data = { amount, orderCode, paymentLinkId: 'fixture-link-' + orderCode, code: '00' };
    const canonical = Object.keys(data).sort().map(key => key + '=' + data[key]).join('&');
    const signature = createHmac('sha256', payosChecksum).update(canonical).digest('hex');
    return http('/payments/payos/webhook', 'POST', { success: true, code: '00', data, signature }, null);
  };
  assert.equal((await webhook(total + 1)).outcome, 'review_required');
  assert.equal((await http(detailPath, 'GET', null, 2)).data.status, 'pending');
  assert.equal((await webhook(total)).outcome, 'succeeded');
  assert.equal((await webhook(total)).outcome, 'duplicate');
  assert.equal((await http(detailPath, 'GET', null, 2)).data.status, 'confirmed');

  // Existing catalog and guest chatbot use independent endpoints and tables.
  assert.ok(
    (await http('/tours/all', 'GET', null, null)).data.some(
      (tour) => tour.slug === 'tour-bien',
    ),
  );
  const booked = await http('/booking', 'POST', {
    tour_id: 1,
    departure_date: new Date(
      Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() + 1, 1),
    )
      .toISOString()
      .slice(0, 10),
    adults: 2,
    customer_name: 'Khách kiểm thử',
    customer_email: 'a@example.test',
    customer_phone: '0900000000',
    payment_method: 'later',
  });
  assert.equal(booked.code, 201, JSON.stringify(booked));
  assert.equal(Number(booked.data.total_price), 4_000_000);
  const existingPayment = await http('/booking/' + booked.data.booking_id + '/payos-payment', 'POST', {});
  assert.equal(existingPayment.code, 201, JSON.stringify(existingPayment));
  assert.equal(existingPayment.data.amount, 4_000_000);
  const chat = (await http('/chat/conversations', 'POST', {}, null)).data;
  const chatHeaders = {
    'Content-Type': 'application/json',
    'X-Chat-Guest-Token': chat.guest_token,
  };
  const send = async (message) =>
    fetch(
      api +
        '/chat/conversations/' +
        chat.conversation.conversation_id +
        '/messages',
      {
        method: 'POST',
        headers: chatHeaders,
        body: JSON.stringify({ message }),
      },
    ).then((reply) => reply.text());
  assert.match(await send('Tết này mình muốn đi biển.'), /đi cùng gia đình/);
  assert.match(
    await send('Gia đình mình có 6 người.'),
    /dự trù khoảng bao nhiêu/,
  );
  assert.match(
    await send('2 triệu.'),
    /2 triệu là ngân sách mỗi người hay cho cả gia đình 6 người/,
  );
  assert.match(await send('Mỗi người.'), /gia đình 6 người là khoảng 12 triệu/);
  assert.ok(payloadWasReceived);
  command('psql', [
    ...psql,
    '-c',
    `
    INSERT INTO tours (name,slug,duration_days,tour_type_id,status,created_at)
    VALUES ('Tour ẩn','tour-an',1,1,'inactive',NOW()),
           ('Tour riêng Đà Lạt','tour-rieng',1,1,'active',NOW()),
           ('Tour mới Đà Nẵng','tour-moi',2,1,'active',(SELECT created_at FROM tours WHERE tour_id = 1));
    INSERT INTO tour_destinations (tour_id,destination_id) VALUES (1,2), (2,1), (3,2), (4,1);
    INSERT INTO tour_images (tour_id,image_url,display_order)
    VALUES (1,'https://example.test/second.jpg',2), (1,'https://example.test/first.jpg',1);
    `,
  ]);
  const destinationTours = await http('/tours/destination/slug/da-nang', 'GET', null, null);
  assert.equal(destinationTours.code, 200);
  assert.deepEqual(destinationTours.data.map((tour) => tour.tour_id), [4, 1]);
  const combinedTour = destinationTours.data[1];
  assert.deepEqual(
    combinedTour.destinations.map((destination) => destination.slug).sort(),
    ['da-lat', 'da-nang'],
  );
  assert.deepEqual(combinedTour.images.map((image) => image.display_order), [1, 2]);
  assert.equal(Number(combinedTour.price_options[0].price), 2_000_000);
  assert.deepEqual(
    (await http('/tours/destination/slug/unknown-fixture', 'GET', null, null)).data,
    [],
  );
  if (process.env.AI_TOUR_TEST_CHROME) {
    await require('./ai-tour-browser.cjs').browserCheck({
      repository: resolve(root, '../..'),
      temp,
      api,
      token: sign(
        { user_id: 1, username: 'fixture-1', role: 'Customer' },
        jwtSecret,
        { expiresIn: '5m' },
      ),
      tourId: done.tourId,
      startDate: request.startDate,
      completeJob: async (id) => apply(await waitForPayload(id)),
    });
  }
  console.log(
    'PASS: isolated PostgreSQL + Nest API. Conversation, grounding, workflow callbacks, revisions, quotes, standard and AI bookings, payment signatures, catalog and guest chat verified.',
  );
}

run()
  .catch((error) => {
    console.error(error);
    console.error('Isolated test logs:', temp);
    process.exitCode = 1;
  })
  .finally(() => {
    backend?.kill();
    n8n.close();
    if (dbRunning)
      command('pg_ctl', ['-D', join(temp, 'db'), '-m', 'fast', '-w', 'stop']);
  });
