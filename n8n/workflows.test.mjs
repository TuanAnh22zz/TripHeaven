import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

const dir = new URL('./workflows/', import.meta.url);
const workflows = Object.fromEntries(readdirSync(dir).filter((name) => name.endsWith('.json')).map((name) => {
  const workflow = JSON.parse(readFileSync(new URL(name, dir), 'utf8'));
  return [workflow.id, workflow];
}));
const main = workflows.TripHeaven_AI_Tour_Main;
const validation = new Function('$input', '$execution', main.nodes.find((node) => node.name === 'Validate envelope').parameters.jsCode);
const fixture = {
  schemaVersion: 1, jobId: 'f7444c2a-e5c0-46ea-9e08-78e6610e50cd', attempt: 1, deadlineAt: new Date(Date.now() + 60_000).toISOString(),
  callbackToken: 'a'.repeat(64), revision: false, locale: 'vi-VN', currency: 'VND', transport: 'AIR', lodging: true,
  suggestDestination: false, startDate: '2032-08-10', endDate: '2032-08-12', durationDays: 3, totalBudget: 7_000_000,
  travellers: { adults: 2, children: 0 }, destinations: [{ id: 4, name: 'Đà Nẵng' }],
};
function nodesFor(input, repairable = false) {
  const context = validation({ first: () => ({ json: { body: input } }) }, { id: 'execution-1' })[0].json;
  const visited = [];
  let current = main.nodes[0].name;
  while (current) {
    assert.ok(!visited.includes(current), 'workflow must not enter a cycle');
    visited.push(current);
    const properties = main.nodes.find((node) => node.name === current).parameters;
    const flag = properties.conditions?.conditions[0].leftValue.match(/\.json\.(\w+)/)?.[1];
    const branch = current === 'Needs budget repair' ? repairable && !context.revision : !flag || context[flag];
    current = main.connections[current]?.main[branch ? 0 : 1]?.[0]?.node;
  }
  return visited;
}

test('subworkflow references resolve and every canvas documents purpose and credentials', () => {
  const trigger = main.nodes.find((node) => node.type === 'n8n-nodes-base.webhook');
  assert.equal(trigger.parameters.authentication, 'headerAuth');
  assert.equal(trigger.parameters.responseMode, 'onReceived');
  assert.equal(main.nodes.filter((node) => node.type === 'n8n-nodes-base.stickyNote').length, 7);
  for (const node of main.nodes.filter((node) => node.type === 'n8n-nodes-base.executeWorkflow')) {
    const child = workflows[node.parameters.workflowId.value];
    assert.ok(child, node.name + ' must have an importable workflow');
    assert.match(child.name, /^TH_\w+_\d+_/);
    assert.ok(child.nodes.some((item) => item.type === 'n8n-nodes-base.stickyNote'));
    assert.equal(child.nodes[0].type, 'n8n-nodes-base.executeWorkflowTrigger');
    const work = node.name === 'Itinerary_Research'
      ? workflows[child.nodes.find(item => item.name === 'Activity_Research').parameters.workflowId.value]
      : child;
    const http = work.nodes.find((item) => item.name === 'Invoke TripHeaven').parameters;
    assert.match(http.url, /\/internal\/ai-tours\/jobs\//);
    assert.equal(http.headerParameters.parameters[0].name, 'X-TripHeaven-Job-Token');
    assert.match(http.jsonBody, /sequenceNumber/);
    assert.doesNotMatch(JSON.stringify(child), /credentialId|GEMINI_API_KEY=/);
    if (node.name !== 'Tour_Error_Handler') assert.equal(main.connections[node.name].main[1][0].node, 'Tour_Error_Handler');
  }
});

test('gateway rejects invalid identifiers, dates, headcount and expired token envelope', () => {
  for (const input of [{ ...fixture, callbackToken: 'invalid' }, { ...fixture, jobId: 'not-a-uuid' }, { ...fixture, deadlineAt: new Date(0).toISOString() }, { ...fixture, durationDays: 1 }, { ...fixture, travellers: { adults: 0, children: 2 } }]) {
    assert.throws(() => nodesFor(input), /INVALID_TOUR_ENVELOPE/);
  }
  const output = validation({ first: () => ({ json: { body: { ...fixture, email: 'fixture@example.test' } } }) }, { id: '1' });
  assert.equal(output[0].json.email, undefined);
  assert.equal(output[0].json.executionId, '1');
});

test('discovery precedes flight and hotel when requested and only qualifying jobs call specialists', () => {
  const planned = nodesFor({ ...fixture, suggestDestination: true });
  assert.ok(planned.indexOf('Destination_Discovery') > planned.indexOf('Supervisor'));
  assert.ok(planned.indexOf('Destination_Discovery') < planned.indexOf('Flight_Research'));
  assert.ok(planned.includes('Hotel_Research') && planned.includes('Tour_Validation'));
  assert.ok(planned.indexOf('Itinerary_Research') < planned.indexOf('Itinerary_Planner'));
  assert.ok(planned.indexOf('Itinerary_Research') > planned.indexOf('Transport_Research'));
  const road = nodesFor({ ...fixture, transport: 'CAR', lodging: false });
  assert.ok(!road.includes('Flight_Research') && !road.includes('Hotel_Research') && !road.includes('Destination_Discovery'));
  assert.ok(road.includes('Itinerary_Planner') && road.includes('Tour_Validation'));
});

test('quality precedes bounded optimization and delivery, and revision bypasses research', () => {
  const full = nodesFor(fixture, true);
  assert.ok(full.indexOf('Quality_Gate') < full.indexOf('Budget_Optimizer'));
  assert.ok(full.indexOf('Budget_Optimizer') < full.indexOf('Tour_Validation'));
  assert.ok(!nodesFor(fixture).includes('Budget_Optimizer'));
  const revision = nodesFor({ ...fixture, revision: true });
  assert.ok(revision.includes('Tour_Revision') && revision.includes('Quality_Gate') && revision.includes('Tour_Validation'));
  assert.ok(!revision.includes('Flight_Research') && !revision.includes('Supervisor') && !revision.includes('Budget_Optimizer'));
});
