const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { startServer, stopServer } = require('./helpers/server');

let server;
let baseUrl;

before(async () => {
  server = await startServer();
  baseUrl = server.baseUrl;
});

after(async () => {
  await stopServer(server?.child);
});

async function calculate(payload) {
  return fetch(`${baseUrl}/api/calculate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify(payload),
  });
}

test('health reports the C++ service ready', async () => {
  const response = await fetch(`${baseUrl}/api/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'ok', service: 'transportation-solver' });
});

test('balanced tie exhaustion preserves the original allocation and movement rule', async () => {
  const response = await calculate({ supply: [3, 2], demand: [3, 2], costs: [[1, 4], [3, 2]] });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.status, 'balanced');
  assert.equal(result.adjustment, null);
  assert.deepEqual(result.allocation, [[3, 0], [0, 2]]);
  assert.deepEqual(result.allocatedSupplyTotals, [3, 2]);
  assert.deepEqual(result.allocatedDemandTotals, [3, 2]);
  assert.equal(result.totalTransportationCost, 7);
  assert.equal(result.steps.length, 2);
  assert.equal(result.steps[0].movement, 'Advance to the next factory and warehouse.');
  assert.equal(result.steps[1].factory, 'Factory 2');
  assert.equal(result.steps[1].warehouse, 'Warehouse 2');
  assert.equal(result.steps[0].availableSupply, 3);
  assert.equal(result.steps[0].remainingDemand, 3);
  assert.equal(result.steps[0].allocatedQuantity, 3);
  assert.equal(result.steps[0].updatedRemainingSupply, 0);
  assert.equal(result.steps[0].updatedRemainingDemand, 0);
  assert.equal(result.steps[0].factoryIndex, 0);
  assert.equal(result.steps[0].warehouseIndex, 0);
  assert.equal(result.steps[0].unitCost, 1);
  assert.equal(result.steps[0].routeCost, 3);
  assert.equal(result.steps[0].cumulativeCost, 3);
  assert.deepEqual(result.steps[0].remainingSupply, [0, 2]);
  assert.deepEqual(result.steps[0].remainingDemandByWarehouse, [0, 2]);
  assert.deepEqual(result.adjustedCosts, [[1, 4], [3, 2]]);
});

test('surplus supply adds a zero-cost dummy warehouse before the same method runs', async () => {
  const response = await calculate({ supply: [4, 3], demand: [2, 3], costs: [[1, 2], [3, 4]] });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.status, 'unbalanced');
  assert.deepEqual(result.originalTotals, { supply: 7, demand: 5 });
  assert.deepEqual(result.adjustedTotals, { supply: 7, demand: 7 });
  assert.deepEqual(result.adjustment, { type: 'dummy_warehouse', label: 'Dummy warehouse', quantity: 2 });
  assert.deepEqual(result.adjustedDemand, [2, 3, 2]);
  assert.deepEqual(result.allocation, [[2, 2, 0], [0, 1, 2]]);
  assert.deepEqual(result.allocatedSupplyTotals, [4, 3]);
  assert.deepEqual(result.allocatedDemandTotals, [2, 3, 2]);
  assert.equal(result.warehouseLabels[2], 'Dummy warehouse');
  assert.equal(result.transportationDetails.at(-1).unitCost, 0);
  assert.equal(result.totalTransportationCost, 10);
  assert.equal(result.steps.length, 4);
  assert.equal(result.steps.at(-1).unitCost, 0);
  assert.equal(result.steps.at(-1).cumulativeCost, result.totalTransportationCost);
  assert.deepEqual(result.steps.at(-1).remainingSupply, [0, 0]);
  assert.deepEqual(result.steps.at(-1).remainingDemandByWarehouse, [0, 0, 0]);
  assert.equal(result.adjustedCosts[0].at(-1), 0);
});

test('surplus demand adds a zero-cost dummy factory before the same method runs', async () => {
  const response = await calculate({ supply: [2, 3], demand: [3, 4], costs: [[1, 5], [3, 2]] });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.deepEqual(result.adjustment, { type: 'dummy_factory', label: 'Dummy factory', quantity: 2 });
  assert.deepEqual(result.adjustedSupply, [2, 3, 2]);
  assert.deepEqual(result.allocation, [[2, 0], [1, 2], [0, 2]]);
  assert.deepEqual(result.allocatedSupplyTotals, [2, 3, 2]);
  assert.deepEqual(result.allocatedDemandTotals, [3, 4]);
  assert.equal(result.factoryLabels[2], 'Dummy factory');
  assert.equal(result.transportationDetails.at(-1).unitCost, 0);
  assert.equal(result.totalTransportationCost, 9);
  assert.equal(result.steps.at(-1).unitCost, 0);
  assert.equal(result.steps.at(-1).cumulativeCost, result.totalTransportationCost);
  assert.deepEqual(result.steps.at(-1).remainingSupply, [0, 0, 0]);
  assert.deepEqual(result.steps.at(-1).remainingDemandByWarehouse, [0, 0]);
  assert.equal(result.adjustedCosts.at(-1).every((cost) => cost === 0), true);
});

test('zero supply and demand cells remain visible in the backend-generated trace', async () => {
  const response = await calculate({
    supply: [0, 2, 0, 3], demand: [1, 0, 4],
    costs: [[1, 1, 1], [2, 3, 4], [1, 1, 1], [5, 6, 1]],
  });
  const result = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(result.allocation, [[0, 0, 0], [1, 0, 1], [0, 0, 0], [0, 0, 3]]);
  assert.equal(result.totalTransportationCost, 9);
  assert.equal(result.steps.length, 6);
  assert.equal(result.steps[0].allocatedQuantity, 0);
});

test('balanced unequal dimensions return a rectangular allocation and correct cost', async () => {
  const response = await calculate({ supply: [2, 4], demand: [1, 2, 3], costs: [[1, 2, 3], [4, 5, 6]] });
  const result = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(result.allocation, [[1, 1, 0], [0, 1, 3]]);
  assert.equal(result.totalTransportationCost, 26);
  assert.equal(result.steps.length, 4);
});

test('4×5 input is calculated dynamically and returns matching backend animation states', async () => {
  const payload = {
    supply: [2, 4, 3, 6],
    demand: [1, 2, 3, 4, 5],
    costs: [[1, 2, 3, 4, 5], [2, 3, 4, 5, 6], [3, 4, 5, 6, 7], [4, 5, 6, 7, 8]],
  };
  const response = await calculate(payload);
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.deepEqual(result.allocation, [[1, 1, 0, 0, 0], [0, 1, 3, 0, 0], [0, 0, 0, 3, 0], [0, 0, 0, 1, 5]]);
  assert.equal(result.totalTransportationCost, 83);
  assert.deepEqual(result.adjustedCosts, payload.costs);
  assert.equal(result.steps.length, 7);
  assert.deepEqual(result.steps.at(-1).remainingSupply, [0, 0, 0, 0]);
  assert.deepEqual(result.steps.at(-1).remainingDemandByWarehouse, [0, 0, 0, 0, 0]);
  assert.equal(result.steps.at(-1).cumulativeCost, result.totalTransportationCost);
  for (const step of result.steps) {
    assert.equal(step.factory, result.factoryLabels[step.factoryIndex]);
    assert.equal(step.warehouse, result.warehouseLabels[step.warehouseIndex]);
    assert.equal(step.unitCost, payload.costs[step.factoryIndex][step.warehouseIndex]);
    assert.equal(step.routeCost, step.unitCost * step.allocatedQuantity);
  }
});

test('3×2 input produces a dynamic rectangular allocation', async () => {
  const response = await calculate({
    supply: [1, 2, 3],
    demand: [2, 4],
    costs: [[1, 2], [3, 4], [5, 6]],
  });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.deepEqual(result.allocation, [[1, 0], [1, 1], [0, 3]]);
  assert.equal(result.totalTransportationCost, 26);
  assert.equal(result.steps.length, 4);
});

test('the 100×25 resource-boundary matrix remains solvable through the REST API', async () => {
  const response = await calculate({
    supply: Array(100).fill(1),
    demand: Array(25).fill(4),
    costs: Array.from({ length: 100 }, () => Array(25).fill(0)),
  });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.allocation.length, 100);
  assert.equal(result.allocation[0].length, 25);
  assert.equal(result.steps.length, 100);
  assert.equal(result.totalTransportationCost, 0);
  assert.deepEqual(result.steps.at(-1).remainingSupply, Array(100).fill(0));
  assert.deepEqual(result.steps.at(-1).remainingDemandByWarehouse, Array(25).fill(0));
});

test('all-zero input returns a balanced zero-cost solution and a backend trace', async () => {
  const response = await calculate({ supply: [0], demand: [0], costs: [[0]] });
  const result = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(result.originalTotals, { supply: 0, demand: 0 });
  assert.deepEqual(result.allocation, [[0]]);
  assert.deepEqual(result.allocatedSupplyTotals, [0]);
  assert.deepEqual(result.allocatedDemandTotals, [0]);
  assert.equal(result.totalTransportationCost, 0);
  assert.equal(result.steps.length, 1);
  assert.equal(result.transportationDetails.length, 0);
});

test('invalid, negative, fractional, and malformed data receive a clear 400 response', async () => {
  for (const payload of [
    { supply: [], demand: [0], costs: [] },
    { supply: [0], demand: [], costs: [[]] },
    { supply: [-1], demand: [1], costs: [[1]] },
    { supply: [1], demand: [1], costs: [[-1]] },
    { supply: [1.5], demand: [1], costs: [[1]] },
    { supply: [1], demand: [1], costs: [] },
    { supply: [0], demand: Array(101).fill(0), costs: [Array(101).fill(0)] },
    { supply: Array(51).fill(0), demand: Array(50).fill(0), costs: Array.from({ length: 51 }, () => Array(50).fill(0)) },
    {},
  ]) {
    const response = await calculate(payload);
    assert.equal(response.status, 400);
    assert.equal(typeof (await response.json()).error, 'string');
  }
  const malformed = await fetch(`${baseUrl}/api/calculate`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{not json',
  });
  assert.equal(malformed.status, 400);
  assert.match((await malformed.json()).error, /valid JSON/);
});
