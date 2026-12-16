const MAX_DIMENSION = 100;
const MAX_COST_CELLS = 2_500;
const MAX_INPUT_VALUE = 1_000_000;
const numberFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

const setupForm = document.querySelector('#setup-form');
const factoryCountInput = document.querySelector('#factory-count');
const warehouseCountInput = document.querySelector('#warehouse-count');
const calculateButton = document.querySelector('#calculate-button');
const formMessage = document.querySelector('#form-message');
const calculationStatus = document.querySelector('#calculation-status');
const resultsSection = document.querySelector('#results');
let generatedDimensions = { factories: 0, warehouses: 0 };
let inputRevision = 0;
let animationResult = null;
let animationView = null;
let visibleStepCount = 0;
let playbackTimer = null;
let isPlaying = false;
let hasPlaybackStarted = false;

function showFormMessage(message) {
  formMessage.textContent = message;
  formMessage.hidden = !message;
}

function setStatus(message, state = '') {
  calculationStatus.textContent = message;
  if (state) calculationStatus.dataset.state = state;
  else delete calculationStatus.dataset.state;
}

function element(tagName, options = {}) {
  const node = document.createElement(tagName);
  if (options.className) node.className = options.className;
  if (options.text !== undefined) node.textContent = options.text;
  if (options.scope) node.scope = options.scope;
  return node;
}

function makeNumberInput({ kind, row, column = 0, label }) {
  const input = element('input', { className: 'data-input' });
  input.type = 'number';
  input.min = '0';
  input.max = String(MAX_INPUT_VALUE);
  input.step = '1';
  input.required = true;
  input.inputMode = 'numeric';
  input.autocomplete = 'off';
  input.id = `${kind}-${row}-${column}`;
  input.dataset.kind = kind;
  input.dataset.row = String(row);
  input.dataset.column = String(column);
  input.setAttribute('aria-label', label);
  return input;
}

function makeTable(headers, className = '') {
  const table = element('table', { className: `data-table ${className}`.trim() });
  const thead = element('thead');
  const headerRow = element('tr');
  headers.forEach((text) => headerRow.append(element('th', { text, scope: 'col' })));
  thead.append(headerRow);
  const tbody = element('tbody');
  table.append(thead, tbody);
  return { table, tbody };
}

function makeQuantityTable(container, count, prefix, kind, columnHeading, labelText) {
  const { table, tbody } = makeTable([prefix === 'F' ? 'Factory' : 'Warehouse', columnHeading]);
  for (let row = 0; row < count; row += 1) {
    const tr = element('tr');
    tr.append(element('th', { text: `${prefix}${row + 1}`, scope: 'row' }));
    const cell = element('td');
    cell.append(makeNumberInput({ kind, row, label: `${labelText} for ${prefix === 'F' ? 'Factory' : 'Warehouse'} ${row + 1}` }));
    tr.append(cell);
    tbody.append(tr);
  }
  container.replaceChildren(table);
}

function makeCostTable(factories, warehouses) {
  const headers = ['Factory', ...Array.from({ length: warehouses }, (_, index) => `W${index + 1}`)];
  const { table, tbody } = makeTable(headers, 'matrix-table');
  for (let row = 0; row < factories; row += 1) {
    const tr = element('tr');
    tr.append(element('th', { text: `F${row + 1}`, scope: 'row' }));
    for (let column = 0; column < warehouses; column += 1) {
      const cell = element('td');
      cell.append(makeNumberInput({
        kind: 'cost', row, column,
        label: `Transportation cost from Factory ${row + 1} to Warehouse ${column + 1}`,
      }));
      tr.append(cell);
    }
    tbody.append(tr);
  }
  document.querySelector('#cost-inputs').replaceChildren(table);
}

function generateTables(factories, warehouses, focusFirstInput = true) {
  makeQuantityTable(document.querySelector('#supply-inputs'), factories, 'F', 'supply', 'Available supply', 'Supply');
  makeQuantityTable(document.querySelector('#demand-inputs'), warehouses, 'W', 'demand', 'Required demand', 'Demand');
  makeCostTable(factories, warehouses);
  generatedDimensions = { factories, warehouses };
  inputRevision += 1;
  document.querySelector('#supply-count').textContent = String(factories).padStart(2, '0');
  document.querySelector('#demand-count').textContent = String(warehouses).padStart(2, '0');
  document.querySelector('#matrix-size').textContent = `${factories} × ${warehouses}`;
  calculateButton.disabled = false;
  resultsSection.hidden = true;
  stopPlayback();
  animationResult = null;
  animationView = null;
  hasPlaybackStarted = false;
  showFormMessage('');
  setStatus('Input tables are ready. Enter all values to calculate.');
  if (focusFirstInput) document.querySelector('#supply-inputs input')?.focus({ preventScroll: true });
}

function parseDimension(input, label) {
  const raw = input.value.trim();
  const value = Number(raw);
  if (!raw || !Number.isInteger(value) || value < 1 || value > MAX_DIMENSION) {
    throw new Error(`${label} must be a whole number between 1 and ${MAX_DIMENSION}.`);
  }
  return value;
}

function validateCostCellBudget(factories, warehouses) {
  if (factories > Math.floor(MAX_COST_CELLS / warehouses)) {
    throw new Error(`The transportation matrix can contain at most ${numberFormat.format(MAX_COST_CELLS)} route cells.`);
  }
}

function collectValues() {
  const inputs = [...document.querySelectorAll('.data-input')];
  const supply = Array(generatedDimensions.factories);
  const demand = Array(generatedDimensions.warehouses);
  const costs = Array.from({ length: generatedDimensions.factories }, () => Array(generatedDimensions.warehouses));

  for (const input of inputs) {
    const raw = input.value.trim();
    const value = Number(raw);
    if (!raw || !Number.isSafeInteger(value) || value < 0 || value > MAX_INPUT_VALUE) {
      input.setAttribute('aria-invalid', 'true');
      throw new Error(`${input.getAttribute('aria-label')} must be a whole number from 0 to ${numberFormat.format(MAX_INPUT_VALUE)}.`);
    }
    input.removeAttribute('aria-invalid');
    const row = Number(input.dataset.row);
    const column = Number(input.dataset.column);
    if (input.dataset.kind === 'supply') supply[row] = value;
    else if (input.dataset.kind === 'demand') demand[row] = value;
    else costs[row][column] = value;
  }
  return { supply, demand, costs };
}

function createResultTable(headers, rows, options = {}) {
  const table = element('table', { className: 'result-table' });
  const thead = element('thead');
  const headRow = element('tr');
  headers.forEach((header, index) => {
    const th = element('th', { text: header, scope: 'col' });
    if (options.numericColumns?.includes(index)) th.classList.add('numeric');
    headRow.append(th);
  });
  thead.append(headRow);
  const tbody = element('tbody');
  for (const row of rows) {
    const tr = element('tr');
    row.forEach((value, index) => {
      const cell = index === 0 ? element('th', { text: String(value), scope: 'row' }) : element('td', { text: String(value) });
      if (options.numericColumns?.includes(index)) cell.classList.add('numeric');
      if (String(value).startsWith('Dummy ')) cell.classList.add('dummy-label');
      tr.append(cell);
    });
    tbody.append(tr);
  }
  if (rows.length === 0 && options.emptyMessage) {
    const tr = element('tr');
    const td = element('td', { text: options.emptyMessage });
    td.colSpan = headers.length;
    tr.append(td);
    tbody.append(tr);
  }
  table.append(thead, tbody);
  return table;
}

function renderAllocation(result) {
  const headers = ['Factory', ...result.warehouseLabels, 'Allocated supply'];
  const rows = result.allocation.map((allocations, rowIndex) => [
    result.factoryLabels[rowIndex],
    ...allocations.map((quantity) => numberFormat.format(quantity)),
    numberFormat.format(result.allocatedSupplyTotals[rowIndex]),
  ]);
  rows.push(['Demand allocated', ...result.allocatedDemandTotals.map(numberFormat.format), numberFormat.format(result.adjustedTotals.supply)]);
  document.querySelector('#allocation-table').replaceChildren(
    createResultTable(headers, rows, { numericColumns: Array.from({ length: headers.length - 1 }, (_, index) => index + 1) }),
  );
}

function renderDetails(result) {
  const rows = result.transportationDetails.map((detail) => [
    detail.factory,
    detail.warehouse,
    numberFormat.format(detail.quantity),
    numberFormat.format(detail.unitCost),
    numberFormat.format(detail.totalCost),
  ]);
  document.querySelector('#details-table').replaceChildren(createResultTable(
    ['Factory', 'Warehouse', 'Allocated units', 'Unit cost', 'Route cost'],
    rows,
    { numericColumns: [2, 3, 4], emptyMessage: 'All adjusted supplies and demands are zero; no positive allocations were required.' },
  ));
}

function renderSteps(result) {
  const rows = result.steps.map((step) => [
    String(step.number),
    `${step.factory} → ${step.warehouse}`,
    numberFormat.format(step.availableSupply),
    numberFormat.format(step.remainingDemand),
    numberFormat.format(step.allocatedQuantity),
    numberFormat.format(step.updatedRemainingSupply),
    numberFormat.format(step.updatedRemainingDemand),
    numberFormat.format(step.cumulativeCost),
    step.movement,
  ]);
  document.querySelector('#steps-table').replaceChildren(createResultTable(
    ['Step', 'Current cell', 'Available supply', 'Remaining demand', 'Allocated', 'Updated supply', 'Updated demand', 'Cumulative cost', 'Next movement'],
    rows,
    { numericColumns: [0, 2, 3, 4, 5, 6, 7] },
  ));
}

function stopPlayback() {
  if (playbackTimer !== null) window.clearInterval(playbackTimer);
  playbackTimer = null;
  isPlaying = false;
}

function syncAnimationControls() {
  const toggle = document.querySelector('#animation-toggle');
  const previous = document.querySelector('#previous-step');
  const next = document.querySelector('#next-step');
  const hasResult = Boolean(animationResult);
  const complete = hasResult && visibleStepCount >= animationResult.steps.length;
  toggle.textContent = isPlaying ? 'Pause animation' : (hasPlaybackStarted ? 'Resume animation' : 'Start animation');
  previous.disabled = !hasResult || visibleStepCount === 0 || isPlaying;
  next.disabled = !hasResult || complete || isPlaying;
  document.querySelector('#restart-animation').disabled = !hasResult || (visibleStepCount === 0 && !isPlaying);
  document.querySelector('#show-all-steps').disabled = !hasResult || (complete && !isPlaying);
}

function makeStateList(container, labels, values) {
  const list = element('ul', { className: 'balance-list' });
  const items = labels.map((label, index) => {
    const item = element('li', { className: values[index] === 0 ? 'is-complete' : '' });
    const value = element('strong', { text: numberFormat.format(values[index]) });
    item.append(element('span', { text: label }), value);
    list.append(item);
    return { item, value };
  });
  container.replaceChildren(list);
  return items;
}

function buildAnimationView(result) {
  const headers = [element('th', { text: 'Factory / cost', scope: 'col' }), element('th', { text: 'Supply left', scope: 'col', className: 'numeric' })];
  const warehouseHeaders = result.warehouseLabels.map((label) => element('th', { text: label, scope: 'col' }));
  headers.push(...warehouseHeaders);
  const headRow = element('tr');
  headers.forEach((header) => headRow.append(header));
  const thead = element('thead');
  thead.append(headRow);
  const tbody = element('tbody');
  const rows = result.factoryLabels.map((factoryLabel, rowIndex) => {
    const row = element('tr');
    const rowHeader = element('th', { text: factoryLabel, scope: 'row' });
    const supplyCell = element('td', { className: 'numeric balance-cell' });
    row.append(rowHeader, supplyCell);
    const cells = result.warehouseLabels.map((warehouseLabel, columnIndex) => {
      const cell = element('td', { className: 'animation-cell' });
      const allocation = element('strong', { className: 'cell-allocation', text: '—' });
      allocation.dataset.factory = String(rowIndex);
      allocation.dataset.warehouse = String(columnIndex);
      cell.append(
        element('span', { className: 'cell-cost', text: `Cost ${numberFormat.format(result.adjustedCosts[rowIndex][columnIndex])}` }),
        allocation,
      );
      row.append(cell);
      return { cell, allocation, factoryLabel, warehouseLabel };
    });
    tbody.append(row);
    return { rowHeader, supplyCell, cells };
  });
  const demandRow = element('tr', { className: 'demand-balance-row' });
  demandRow.append(element('th', { text: 'Demand left', scope: 'row' }), element('td', { text: '—', className: 'numeric balance-cell' }));
  const demandCells = result.warehouseLabels.map(() => {
    const cell = element('td', { className: 'numeric balance-cell' });
    demandRow.append(cell);
    return cell;
  });
  tbody.append(demandRow);
  const table = element('table', { className: 'animation-table' });
  table.append(thead, tbody);
  document.querySelector('#animation-matrix').replaceChildren(table);
  const supplyState = makeStateList(document.querySelector('#remaining-supply'), result.factoryLabels, result.adjustedSupply);
  const demandState = makeStateList(document.querySelector('#remaining-demand'), result.warehouseLabels, result.adjustedDemand);
  const stepByCell = new Map(result.steps.map((step, index) => [`${step.factoryIndex}:${step.warehouseIndex}`, { step, index }]));
  animationView = { rows, demandCells, warehouseHeaders, supplyState, demandState, stepByCell };
}

function setAnimatedValue(node, value) {
  const text = String(value);
  if (node.textContent === text) return;
  node.textContent = text;
  node.classList.remove('value-updated');
  void node.offsetWidth;
  node.classList.add('value-updated');
}

function renderAnimationFrame() {
  if (!animationResult || !animationView) return;
  const result = animationResult;
  const steps = result.steps;
  const currentStep = steps[visibleStepCount] || steps.at(-1) || null;
  const processedSteps = steps.slice(0, visibleStepCount);
  const finalFrame = visibleStepCount >= steps.length;
  const remainingSupply = visibleStepCount === 0 ? result.adjustedSupply : steps[visibleStepCount - 1].remainingSupply;
  const remainingDemand = visibleStepCount === 0 ? result.adjustedDemand : steps[visibleStepCount - 1].remainingDemandByWarehouse;

  animationView.warehouseHeaders.forEach((header, index) => {
    header.classList.toggle('is-current', !finalFrame && currentStep?.warehouseIndex === index);
    header.classList.toggle('is-complete', remainingDemand[index] === 0);
  });
  animationView.rows.forEach((row, rowIndex) => {
    row.rowHeader.classList.toggle('is-current', !finalFrame && currentStep?.factoryIndex === rowIndex);
    row.rowHeader.classList.toggle('is-complete', remainingSupply[rowIndex] === 0);
    setAnimatedValue(row.supplyCell, numberFormat.format(remainingSupply[rowIndex]));
    row.supplyCell.classList.toggle('is-complete', remainingSupply[rowIndex] === 0);
    setAnimatedValue(animationView.supplyState[rowIndex].value, numberFormat.format(remainingSupply[rowIndex]));
    animationView.supplyState[rowIndex].item.classList.toggle('is-complete', remainingSupply[rowIndex] === 0);
    row.cells.forEach((viewCell, columnIndex) => {
      const key = `${rowIndex}:${columnIndex}`;
      const allocationEntry = animationView.stepByCell.get(key);
      const wasVisited = allocationEntry && allocationEntry.index < visibleStepCount;
      const isActive = !finalFrame && currentStep?.factoryIndex === rowIndex && currentStep?.warehouseIndex === columnIndex;
      const isCompletedAxis = remainingSupply[rowIndex] === 0 || remainingDemand[columnIndex] === 0;
      viewCell.cell.classList.toggle('is-active', isActive);
      viewCell.cell.classList.toggle('axis-complete', !isActive && isCompletedAxis);
      viewCell.allocation.textContent = wasVisited ? numberFormat.format(allocationEntry.step.allocatedQuantity) : '—';
      viewCell.allocation.classList.toggle('has-allocation', Boolean(wasVisited));
      viewCell.allocation.classList.toggle('is-entering', Boolean(wasVisited && allocationEntry.index === visibleStepCount - 1));
      if (isActive) viewCell.allocation.setAttribute('aria-label', `${currentStep.allocatedQuantity} units planned for ${viewCell.factoryLabel} to ${viewCell.warehouseLabel}`);
      else viewCell.allocation.removeAttribute('aria-label');
    });
  });
  animationView.demandCells.forEach((cell, index) => {
    setAnimatedValue(cell, numberFormat.format(remainingDemand[index]));
    cell.classList.toggle('is-complete', remainingDemand[index] === 0);
    setAnimatedValue(animationView.demandState[index].value, numberFormat.format(remainingDemand[index]));
    animationView.demandState[index].item.classList.toggle('is-complete', remainingDemand[index] === 0);
  });

  const routeCallout = document.querySelector('#route-callout');
  routeCallout.replaceChildren();
  if (currentStep) {
    const heading = element('strong', { text: finalFrame ? `Complete · ${currentStep.factory} → ${currentStep.warehouse}` : `Step ${currentStep.number} · ${currentStep.factory} → ${currentStep.warehouse}` });
    const truck = element('span', { className: 'truck-icon' });
    truck.innerHTML = '<svg viewBox="0 0 40 28" focusable="false"><path d="M3 5h21v15H3zM24 10h7l6 6v4H24z" fill="currentColor"/><path d="M27 12v4h7l-4-4z" fill="#fff"/><circle cx="11" cy="22" r="3" fill="#102a43"/><circle cx="31" cy="22" r="3" fill="#102a43"/><circle cx="11" cy="22" r="1.2" fill="#fff"/><circle cx="31" cy="22" r="1.2" fill="#fff"/></svg>';
    truck.setAttribute('aria-hidden', 'true');
    const statement = element('p', { text: finalFrame
      ? `All ${steps.length} backend-generated allocation steps are shown. Total transportation cost: ${numberFormat.format(result.totalTransportationCost)}.`
      : `Available supply ${numberFormat.format(currentStep.availableSupply)} · Required demand ${numberFormat.format(currentStep.remainingDemand)} · Allocation MIN(${numberFormat.format(currentStep.availableSupply)}, ${numberFormat.format(currentStep.remainingDemand)}) = ${numberFormat.format(currentStep.allocatedQuantity)}.` });
    const outcome = element('p', { className: 'route-outcome', text: finalFrame
      ? currentStep.movement
      : `Remaining supply ${numberFormat.format(currentStep.updatedRemainingSupply)} · Remaining demand ${numberFormat.format(currentStep.updatedRemainingDemand)} · ${currentStep.movement}` });
    routeCallout.append(truck, heading, statement, outcome);
  }

  const progress = document.querySelector('#animation-progress');
  progress.textContent = finalFrame
    ? `All ${steps.length} of ${steps.length} allocations shown${isPlaying ? ' · playing' : ''}.`
    : `${visibleStepCount} of ${steps.length} allocations applied${isPlaying ? ' · playing' : ''}. Next: step ${currentStep?.number ?? 0}.`;
  const completedTerms = processedSteps.filter((step) => step.allocatedQuantity > 0)
    .map((step) => `${numberFormat.format(step.unitCost)} × ${numberFormat.format(step.allocatedQuantity)}`);
  document.querySelector('#cost-expression').textContent = completedTerms.length ? completedTerms.join(' + ') : 'No positive allocations yet';
  const cumulativeCost = visibleStepCount === 0 ? 0 : steps[visibleStepCount - 1].cumulativeCost;
  const costValue = document.querySelector('#cumulative-cost');
  setAnimatedValue(costValue, numberFormat.format(cumulativeCost));
  costValue.setAttribute('aria-label', `Cumulative transportation cost ${numberFormat.format(cumulativeCost)}`);
  syncAnimationControls();
}

function startPlayback() {
  if (!animationResult) return;
  if (visibleStepCount >= animationResult.steps.length) visibleStepCount = 0;
  stopPlayback();
  isPlaying = true;
  hasPlaybackStarted = true;
  renderAnimationFrame();
  const interval = Number(document.querySelector('#animation-speed').value);
  playbackTimer = window.setInterval(() => {
    if (visibleStepCount < animationResult.steps.length) {
      visibleStepCount += 1;
      renderAnimationFrame();
    }
    if (visibleStepCount >= animationResult.steps.length) stopPlaybackAndRender();
  }, interval);
}

function stopPlaybackAndRender() {
  stopPlayback();
  renderAnimationFrame();
}

function pausePlayback() {
  stopPlayback();
  renderAnimationFrame();
}

function renderAnimation(result) {
  stopPlayback();
  animationResult = result;
  animationView = null;
  visibleStepCount = 0;
  hasPlaybackStarted = false;
  buildAnimationView(result);
  renderAnimationFrame();
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) startPlayback();
}

function renderResult(result) {
  document.querySelector('#problem-status').textContent = result.status === 'balanced' ? 'Originally balanced' : 'Originally unbalanced';
  document.querySelector('#problem-status').dataset.status = result.status;
  document.querySelector('#original-supply').textContent = numberFormat.format(result.originalTotals.supply);
  document.querySelector('#original-demand').textContent = numberFormat.format(result.originalTotals.demand);
  document.querySelector('#total-cost').textContent = numberFormat.format(result.totalTransportationCost);

  const adjustmentBanner = document.querySelector('#adjustment-banner');
  if (result.adjustment) {
    const quantity = numberFormat.format(result.adjustment.quantity);
    adjustmentBanner.textContent = result.adjustment.type === 'dummy_warehouse'
      ? `A zero-cost ${result.adjustment.label.toLowerCase()} with demand ${quantity} was added because supply exceeds demand.`
      : `A zero-cost ${result.adjustment.label.toLowerCase()} with supply ${quantity} was added because demand exceeds supply.`;
    adjustmentBanner.hidden = false;
  } else {
    adjustmentBanner.textContent = '';
    adjustmentBanner.hidden = true;
  }
  const adjustedTotals = document.querySelector('#adjusted-totals');
  adjustedTotals.replaceChildren(
    element('strong', { text: 'Balanced totals after adjustment' }),
    element('span', { text: `Supply ${numberFormat.format(result.adjustedTotals.supply)} units` }),
    element('span', { text: `Demand ${numberFormat.format(result.adjustedTotals.demand)} units` }),
  );
  renderAllocation(result);
  renderDetails(result);
  renderSteps(result);
  resultsSection.hidden = false;
  renderAnimation(result);
  setStatus('Solution calculated by the C++ backend.', 'success');
  resultsSection.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
}

function loadSample() {
  factoryCountInput.value = '3';
  warehouseCountInput.value = '3';
  generateTables(3, 3, false);
  const sample = {
    supply: [20, 30, 25],
    demand: [10, 35, 30],
    costs: [[4, 6, 8], [5, 3, 7], [6, 4, 5]],
  };
  sample.supply.forEach((value, row) => { document.querySelector(`#supply-${row}-0`).value = String(value); });
  sample.demand.forEach((value, row) => { document.querySelector(`#demand-${row}-0`).value = String(value); });
  sample.costs.forEach((values, row) => values.forEach((value, column) => {
    document.querySelector(`#cost-${row}-${column}`).value = String(value);
  }));
  setStatus('Reference example loaded. Change any values or dimensions, then calculate.');
}

function resetInputs() {
  factoryCountInput.value = '3';
  warehouseCountInput.value = '3';
  generateTables(3, 3, false);
  setStatus('Inputs reset. Enter a new problem or load the reference example.');
}

async function checkHealth() {
  const statusText = document.querySelector('#engine-status');
  const methodCard = document.querySelector('.method-card');
  try {
    const response = await fetch('/api/health', { cache: 'no-store' });
    if (!response.ok) throw new Error('Service unavailable');
    const health = await response.json();
    statusText.textContent = health.status === 'ok' ? 'C++ calculation engine ready' : 'C++ engine unavailable';
    methodCard.classList.toggle('engine-offline', health.status !== 'ok');
  } catch {
    statusText.textContent = 'C++ engine unavailable';
    methodCard.classList.add('engine-offline');
  }
}

setupForm.addEventListener('submit', (event) => {
  event.preventDefault();
  try {
    const factories = parseDimension(factoryCountInput, 'Factories');
    const warehouses = parseDimension(warehouseCountInput, 'Warehouses');
    validateCostCellBudget(factories, warehouses);
    generateTables(factories, warehouses);
  } catch (error) {
    showFormMessage(error.message);
    (factoryCountInput.value.trim() ? warehouseCountInput : factoryCountInput).focus();
  }
});

for (const input of [factoryCountInput, warehouseCountInput]) {
  input.addEventListener('input', () => {
    inputRevision += 1;
    showFormMessage('');
    const factories = Number(factoryCountInput.value);
    const warehouses = Number(warehouseCountInput.value);
    const dimensionsMatch = Number.isInteger(factories) && Number.isInteger(warehouses) &&
      factories === generatedDimensions.factories && warehouses === generatedDimensions.warehouses;
    calculateButton.disabled = !dimensionsMatch;
    if (!dimensionsMatch) {
      resultsSection.hidden = true;
      stopPlayback();
      setStatus('Generate input tables again to apply the changed dimensions.');
    }
  });
}

document.querySelector('.workspace').addEventListener('input', (event) => {
  if (!event.target.matches('.data-input')) return;
  inputRevision += 1;
  resultsSection.hidden = true;
  stopPlayback();
  setStatus('Inputs changed. Calculate again to refresh the results.');
});

document.querySelector('#sample-button').addEventListener('click', loadSample);
document.querySelector('#reset-button').addEventListener('click', resetInputs);
document.querySelector('#animation-toggle').addEventListener('click', () => {
  if (isPlaying) pausePlayback();
  else startPlayback();
});
document.querySelector('#previous-step').addEventListener('click', () => {
  pausePlayback();
  visibleStepCount = Math.max(0, visibleStepCount - 1);
  renderAnimationFrame();
});
document.querySelector('#next-step').addEventListener('click', () => {
  pausePlayback();
  visibleStepCount = Math.min(animationResult.steps.length, visibleStepCount + 1);
  renderAnimationFrame();
});
document.querySelector('#restart-animation').addEventListener('click', () => {
  pausePlayback();
  visibleStepCount = 0;
  hasPlaybackStarted = false;
  renderAnimationFrame();
});
document.querySelector('#show-all-steps').addEventListener('click', () => {
  pausePlayback();
  visibleStepCount = animationResult.steps.length;
  renderAnimationFrame();
});
document.querySelector('#animation-speed').addEventListener('change', () => {
  if (isPlaying) startPlayback();
});

calculateButton.addEventListener('click', async () => {
  showFormMessage('');
  if (calculateButton.disabled) {
    setStatus('Generate input tables again to apply the changed dimensions.', 'error');
    return;
  }
  let payload;
  try {
    payload = collectValues();
  } catch (error) {
    showFormMessage(error.message);
    document.querySelector('[aria-invalid="true"]')?.focus();
    return;
  }

  const submittedRevision = inputRevision;
  calculateButton.disabled = true;
  stopPlayback();
  calculateButton.querySelector('.button-label').textContent = 'Calculating…';
  setStatus('Sending the problem to the C++ calculation engine…');
  try {
    const response = await fetch('/api/calculate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(payload),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || `Calculation failed (HTTP ${response.status}).`);
    if (submittedRevision === inputRevision) renderResult(body);
  } catch (error) {
    if (submittedRevision === inputRevision) {
      setStatus(error instanceof TypeError
        ? 'Could not reach the C++ backend. Confirm the application server is running, then try again.'
        : error.message, 'error');
    }
  } finally {
    calculateButton.disabled = Number(factoryCountInput.value) !== generatedDimensions.factories ||
      Number(warehouseCountInput.value) !== generatedDimensions.warehouses;
    calculateButton.querySelector('.button-label').textContent = 'Calculate solution';
  }
});

generateTables(Number(factoryCountInput.value), Number(warehouseCountInput.value), false);
setStatus('Enter all values to calculate.');
checkHealth();
