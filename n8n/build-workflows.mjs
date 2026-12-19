import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';

const dir = new URL('./workflows/', import.meta.url);
await mkdir(dir, { recursive: true });
const prefix = 'TripHeaven_';
const host = new URL(process.env.TRIPHEAVEN_WORKFLOW_CALLBACK_ORIGIN || 'http://host.docker.internal:3000');
if (!['https:', 'http:'].includes(host.protocol) || host.username || host.password) throw new Error('Invalid TripHeaven callback origin');

const operations = [
  ['start', 'Tour_Start', 'TH_CORE_02_Job_Progress', 'Nhận job và xác định tác vụ được bỏ qua.'],
  ['supervisor', 'Supervisor', 'TH_AI_01_Travel_Supervisor', 'Kiểm tra chiến lược tìm kiếm trong giới hạn khách đã chọn.'],
  ['discovery', 'Destination_Discovery', 'TH_AI_02_Destination_Discovery', 'Chọn một ID có thật từ danh mục trước khi tìm dịch vụ.'],
  ['flight', 'Flight_Research', 'TH_RES_01_Flight_Specialist', 'Tra chuyến bay theo sân bay, thời gian và số khách. Không đặt vé.'],
  ['hotel', 'Hotel_Research', 'TH_RES_02_Hotel_Specialist', 'Tra giá lưu trú theo ngày, sức chứa và giới hạn nhà cung cấp.'],
  ['destination', 'Destination_Research', 'TH_RES_03_Place_Specialist', 'Đọc danh mục điểm đến đã xác nhận.'],
  ['food', 'Food_Research', 'TH_RES_04_Food_Specialist', 'Tìm địa điểm ăn uống theo nhu cầu của nhóm.'],
  ['transport', 'Transport_Research', 'TH_RES_05_Transport_Specialist', 'Tìm tuyến đường chính nếu có dữ liệu.'],
  ['activity', 'Activity_Research', 'TH_RES_06_Activity_Specialist', 'Tìm hoạt động trong danh mục và nguồn du lịch.'],
  ['planner', 'Itinerary_Planner', 'TH_PLAN_01_Itinerary_Architect', 'Lập lịch trình từ các mã nguồn đã thu thập.'],
  ['quality', 'Quality_Gate', 'TH_QA_01_Quality_Gate', 'Kiểm lịch, mã nguồn, ràng buộc và tính ngân sách bằng code.'],
  ['optimizer', 'Budget_Optimizer', 'TH_PLAN_02_Budget_Optimizer', 'Thử phương án có giá tốt hơn trong số vòng giới hạn.'],
  ['validation', 'Tour_Validation', 'TH_OUT_01_Result_Delivery', 'Kiểm tra lại và lưu tour trong cùng giao dịch với job.'],
  ['error', 'Tour_Error_Handler', 'TH_CORE_03_Error_Handler', 'Báo lỗi callback bằng mã an toàn, bỏ qua sự kiện đến muộn.'],
];
const revision = ['planner', 'Tour_Revision', 'TH_OUT_02_Tour_Revision', 'Chỉ tạo lại ngày hoặc nhóm dịch vụ người dùng chọn.'];
const fields = ['jobId', 'attempt', 'callbackToken', 'executionId'];
const settings = { executionOrder: 'v1', saveDataSuccessExecution: 'none', saveDataErrorExecution: 'none', saveExecutionProgress: false, saveManualExecutions: false };
const nodeId = (name, type, position) => createHash('sha256').update([name, type, position.join(',')].join(':')).digest('hex').slice(0, 32);
const node = (name, type, typeVersion, position, parameters, extra = {}) =>
  ({ parameters, id: nodeId(name, type, position), name, type: 'n8n-nodes-base.' + type, typeVersion, position, ...extra });
const forward = (name) => [{ node: name, type: 'main', index: 0 }];
const groupNames = { CORE: 'Core & Gateway', AI: 'Intelligence', RES: 'Research Specialists', PLAN: 'Planning & Optimization', QA: 'Quality Assurance', OUT: 'Delivery & Revision' };
const workflow = (key, name, nodes, connections) => {
  const group = name.split('_')[1];
  return { id: prefix + key, name, active: false, nodes, connections, settings, pinData: {},
    tags: [{ id: createHash('sha256').update('TripHeaven:n8n:' + group).digest('hex').slice(0, 16), name: 'TH · ' + groupNames[group] }],
  };
};
const write = (item) => writeFile(new URL(item.id + '.json', dir), JSON.stringify(item, null, 2) + '\n');
const sticky = (title, body, position, width, height, color) => node(title, 'stickyNote', 1, position,
  { content: '## ' + title + '\n' + body, width, height, color });
const uuid = '/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i';
const validateCall = `const e = $input.first().json;
if (!${uuid}.test(e.jobId) || !Number.isInteger(e.attempt) || e.attempt < 1 || e.attempt > 5 ||
    typeof e.executionId !== 'string' || !e.executionId || e.executionId.length > 64 || !/^[a-f0-9]{64}$/.test(e.callbackToken)) {
  throw new Error('INVALID_SPECIALIST_INPUT');
}
return [{json: { jobId: e.jobId, attempt: e.attempt, executionId: e.executionId, callbackToken: e.callbackToken }}];`;

for (const [step, key, name, description] of [...operations, revision]) {
  const sequence = operations.findIndex(([value]) => value === step) + 1;
  const gatewayOnly = step === 'start' || step === 'error';
  const event = `{ schemaVersion: 1, eventId: $json.executionId + ':' + $json.attempt + ':${step}', jobId: $json.jobId, taskId: $json.jobId + ':${step}', executionId: $json.executionId, stage: '${step}', taskType: '${step}', status: '${step === 'error' ? 'FAILED' : 'RUNNING'}', messageCode: '${step === 'error' ? 'CALLBACK_FAILURE' : 'STEP_STARTED'}', occurredAt: $now.toISO(), attempt: $json.attempt, sequenceNumber: ${sequence} }`;
  const taskResult = `const reply = $input.first().json;
const response = reply.data ?? reply;
const result = response.result;
if (!response.acknowledged${gatewayOnly ? '' : ` || !result || result.schemaVersion !== 1 || result.jobId !== $('Validate task envelope').first().json.jobId ||
  result.taskId !== result.jobId + ':${step}' || result.specialistType !== '${step}' ||
  !['SUCCESS','PARTIAL','FAILED','SKIPPED'].includes(result.status) ||
  !Array.isArray(result.candidates) || !Array.isArray(result.sources) || !Array.isArray(result.warnings) || !Array.isArray(result.errors)`}) {
  throw new Error('INVALID_SPECIALIST_RESULT');
}
return [{json: result ?? { acknowledged: true }}];`;
  await write(workflow(key, name, [
    node('Accept orchestrator task', 'executeWorkflowTrigger', 1.1, [0, 120], {
      workflowInputs: { values: fields.map((field) => ({ name: field, type: field === 'attempt' ? 'number' : 'string' })) },
    }),
    node('Validate task envelope', 'code', 2, [235, 120], { jsCode: validateCall }),
    node('Invoke TripHeaven', 'httpRequest', 4.2, [470, 120], {
      method: 'POST', url: '={{ ' + JSON.stringify(host.origin + '/internal/ai-tours/jobs/') + ' + $json.jobId + "/step" }}',
      sendHeaders: true,
      headerParameters: { parameters: [{ name: 'X-TripHeaven-Job-Token', value: '={{ $json.callbackToken }}' }] },
      sendBody: true, specifyBody: 'json',
      jsonBody: `={{ JSON.stringify({ attempt: $json.attempt, executionId: $json.executionId, step: "${step}", event: ${event} }) }}`,
      options: { timeout: 120000, redirect: { redirect: { followRedirects: false } } },
    }),
    node('Verify task result', 'code', 2, [705, 120], { jsCode: taskResult }),
    sticky('Nhiệm vụ', description + '\n\n**Input:** job, lần chạy, mã thực thi. **Output:** kết quả có phiên bản.\n\n**Phụ thuộc:** NestJS và token ký theo job. Credential provider nằm ở backend. Lỗi provider trả kết quả từng phần, lỗi giao tiếp về workflow lỗi.', [-45, -105], 945, 380, 4),
  ], {
    'Accept orchestrator task': { main: [forward('Validate task envelope')] },
    'Validate task envelope': { main: [forward('Invoke TripHeaven')] },
    'Invoke TripHeaven': { main: [forward('Verify task result')] },
  }));
}

const validation = `const input = $input.first().json.body;
const date = (value) => typeof value === 'string' && /^\\d{4}-\\d{2}-\\d{2}$/.test(value) && Number.isFinite(Date.parse(value));
if (!input || input.schemaVersion !== 1 || !${uuid}.test(input.jobId) ||
  !Number.isInteger(input.attempt) || input.attempt < 1 || input.attempt > 5 ||
  !/^[a-f0-9]{64}$/.test(input.callbackToken) ||
  !Number.isFinite(Date.parse(input.deadlineAt)) || Date.parse(input.deadlineAt) <= Date.now() ||
  typeof input.revision !== 'boolean' || typeof input.suggestDestination !== 'boolean' || typeof input.lodging !== 'boolean' ||
  !['AIR','AUTO','TRAIN','BUS','CAR'].includes(input.transport) || input.locale !== 'vi-VN' || input.currency !== 'VND' ||
  !date(input.startDate) || !date(input.endDate) || !Number.isInteger(input.durationDays) || input.durationDays < 1 || input.durationDays > 14 ||
  (Date.parse(input.endDate) - Date.parse(input.startDate)) / 86400000 + 1 !== input.durationDays ||
  !Number.isSafeInteger(input.totalBudget) || input.totalBudget < 1 ||
  !Number.isInteger(input.travellers?.adults) || !Number.isInteger(input.travellers?.children) ||
  input.travellers.adults < 1 || input.travellers.children < 0 || input.travellers.adults + input.travellers.children > 30 ||
  !Array.isArray(input.destinations) || !input.destinations.length || input.destinations.length > 30 ||
  input.destinations.some((item) => !Number.isInteger(item?.id) || item.id < 1 || typeof item.name !== 'string' || !item.name.trim()) ||
  (input.flightType !== undefined && !['ONE_WAY', 'ROUND_TRIP'].includes(input.flightType))) {
  throw new Error('INVALID_TOUR_ENVELOPE');
}
return [{ json: { jobId: input.jobId, attempt: input.attempt, callbackToken: input.callbackToken,
  executionId: String($execution.id), revision: input.revision, needsDiscovery: input.suggestDestination,
  needsFlight: ['AIR', 'AUTO'].includes(input.transport), needsHotel: input.lodging } }];`;
const link = (name, position, envelope = 'Validate envelope') => node(name, 'executeWorkflow', 1.2, position, {
  workflowId: { __rl: true, mode: 'id', value: prefix + name },
  workflowInputs: {
    mappingMode: 'defineBelow',
    value: Object.fromEntries(fields.map((field) => [field, "={{ $('" + envelope + "').first().json." + field + ' }}'])),
    matchingColumns: [], schema: fields.map((id) => ({ id, displayName: id, type: id === 'attempt' ? 'number' : 'string', canBeUsedToMatch: true, required: false, defaultMatch: false, display: true })),
    attemptToConvertTypes: false, convertFieldsToString: false,
  },
  mode: 'once', options: { waitForSubWorkflow: true },
}, name === 'Tour_Error_Handler' ? {} : { onError: 'continueErrorOutput' });

const research = link('Activity_Research', [500, 0], 'Validate research context');
delete research.onError;
await write(workflow('Itinerary_Research', 'TH_RES_00_Itinerary_Research', [
  node('Receive itinerary research', 'executeWorkflowTrigger', 1.1, [0, 0], {
    workflowInputs: { values: fields.map(name => ({ name, type: name === 'attempt' ? 'number' : 'string' })) },
  }),
  node('Validate research context', 'code', 2, [245, 0], { jsCode: validateCall }),
  research,
  sticky('Nguồn lịch trình', 'Kiểm job token và điều phối chuyên viên hoạt động.\nInput: job/lần chạy/token. Output: tập ứng viên SerpApi và danh mục TripHeaven.\nLỗi callback được chuyển cho Orchestrator. Google Search Grounding chỉ trả trực tiếp cho chủ tour và không lưu ở đây.', [-50, -205], 790, 370, 4),
], {
  'Receive itinerary research': { main: [forward('Validate research context')] },
  'Validate research context': { main: [forward('Activity_Research')] },
}));

const decision = (name, expression, position) => node(name, 'if', 2.2, position, {
  conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 },
    conditions: [{ id: nodeId(name, 'condition', position), leftValue: expression, rightValue: '', operator: { type: 'boolean', operation: 'true', singleValue: true } }],
    combinator: 'and' }, options: {},
});
const flag = (name) => "={{ $('Validate envelope').first().json." + name + " }}";
const errorLine = forward('Tour_Error_Handler');
const stage = (normal) => ({ main: [normal ? forward(normal) : [], errorLine] });
const branch = (yes, no) => ({ main: [forward(yes), forward(no)] });
const nodes = [
  node('Authenticated webhook', 'webhook', 2.1, [0, 0],
    { httpMethod: 'POST', path: 'tripheaven-ai-tour', authentication: 'headerAuth', responseMode: 'onReceived', options: {} },
    { webhookId: 'tripheaven-ai-tour' }),
  node('Validate envelope', 'code', 2, [224, 0], { jsCode: validation }),
  link('Tour_Start', [448, 0]), decision('Is a revision', flag('revision'), [672, 0]),
  link('Supervisor', [928, 0]), decision('Needs destination discovery', flag('needsDiscovery'), [1152, 0]), link('Destination_Discovery', [1376, 0]),
  decision('Needs flights', flag('needsFlight'), [1648, 0]), link('Flight_Research', [1872, 0]),
  decision('Needs lodging', flag('needsHotel'), [2096, 0]), link('Hotel_Research', [2320, 0]),
  link('Destination_Research', [2544, 0]), link('Food_Research', [2768, 0]), link('Transport_Research', [2992, 0]), link('Itinerary_Research', [3216, 0]),
  link('Itinerary_Planner', [3504, 0]), link('Tour_Revision', [3504, -300]),
  link('Quality_Gate', [3760, 0]),
  decision('Needs budget repair', "={{ !$('Validate envelope').first().json.revision && $json.quality?.repairable === true }}", [3984, 0]),
  link('Budget_Optimizer', [4208, 0]), link('Tour_Validation', [4480, 0]), link('Tour_Error_Handler', [4480, 300]),
  sticky('01 · Gateway', 'Xác thực Header Auth, kiểm payload và nhận job.\nInput: yêu cầu từ TripHeaven. Output: job context.', [-60, -190], 900, 395, 7),
  sticky('02 · Intelligence', 'Supervisor xác định chiến lược. Discovery chỉ chạy khi khách chưa chọn điểm đến.\nOutput: điểm đến có ID xác thực.', [870, -190], 700, 395, 4),
  sticky('03 · Research', 'Flight và Hotel lọc theo nhu cầu. Các kết quả được chuẩn hóa và tích lũy trong NestJS.\nProvider lỗi trả trạng thái từng phần. Không yêu cầu worker hoặc Redis.', [1580, -190], 1810, 395, 5),
  sticky('04 · Planning', 'Lập lịch từ nguồn đã thu thập. Revision chạy nhánh riêng.', [3440, -460], 275, 665, 6),
  sticky('05 · Quality & Budget', 'Kiểm toán chi phí và ràng buộc bằng code. Tối ưu chỉ khi có phương án khả dụng.', [3720, -190], 690, 395, 3),
  sticky('06 · Delivery', 'Kiểm tra lần cuối và lưu tour vào PostgreSQL theo job.', [4415, -190], 290, 395, 4),
  sticky('07 · Error handling', 'Báo lỗi hạ tầng bằng mã đã định nghĩa. Token theo job. Không trả stack trace.', [4415, 225], 340, 290, 2),
];

const connections = {
  'Authenticated webhook': { main: [forward('Validate envelope')] },
  'Validate envelope': { main: [forward('Tour_Start')] },
  Tour_Start: stage('Is a revision'),
  'Is a revision': branch('Tour_Revision', 'Supervisor'),
  Supervisor: stage('Needs destination discovery'),
  'Needs destination discovery': branch('Destination_Discovery', 'Needs flights'),
  Destination_Discovery: stage('Needs flights'),
  'Needs flights': branch('Flight_Research', 'Needs lodging'),
  Flight_Research: stage('Needs lodging'),
  'Needs lodging': branch('Hotel_Research', 'Destination_Research'),
  Hotel_Research: stage('Destination_Research'),
  Destination_Research: stage('Food_Research'),
  Food_Research: stage('Transport_Research'),
  Transport_Research: stage('Itinerary_Research'),
  Itinerary_Research: stage('Itinerary_Planner'),
  Itinerary_Planner: stage('Quality_Gate'),
  Tour_Revision: stage('Quality_Gate'),
  Quality_Gate: stage('Needs budget repair'),
  'Needs budget repair': branch('Budget_Optimizer', 'Tour_Validation'),
  Budget_Optimizer: stage('Tour_Validation'),
  Tour_Validation: stage(),
};
await write(workflow('AI_Tour_Main', 'TH_CORE_01_Tour_Orchestrator', nodes, connections));
