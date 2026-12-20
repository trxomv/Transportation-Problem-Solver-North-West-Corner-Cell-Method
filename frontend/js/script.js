const MAX_DIMENSION = 20;
const MAX_INPUT_VALUE = 1_000_000;
const numberFormat = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 0,
});

const setupForm = document.querySelector("#setup-form");
const factoryCountInput = document.querySelector("#factory-count");
const warehouseCountInput = document.querySelector("#warehouse-count");
const calculateButton = document.querySelector("#calculate-button");
const formMessage = document.querySelector("#form-message");
const calculationStatus = document.querySelector("#calculation-status");
const resultsSection = document.querySelector("#results");
let generatedDimensions = { factories: 0, warehouses: 0 };

function showFormMessage(message) {
  formMessage.textContent = message;
  formMessage.hidden = !message;
}

function setStatus(message, state = "") {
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
  const input = element("input", { className: "data-input" });
  input.type = "number";
  input.min = "0";
  input.max = String(MAX_INPUT_VALUE);
  input.step = "1";
  input.required = true;
  input.inputMode = "numeric";
  input.autocomplete = "off";
  input.id = `${kind}-${row}-${column}`;
  input.dataset.kind = kind;
  input.dataset.row = String(row);
  input.dataset.column = String(column);
  input.setAttribute("aria-label", label);
  return input;
}

function makeTable(headers, className = "") {
  const table = element("table", {
    className: `data-table ${className}`.trim(),
  });
  const thead = element("thead");
  const headerRow = element("tr");
  headers.forEach((text) => {
    const th = element("th", { text, scope: "col" });
    headerRow.append(th);
  });
  thead.append(headerRow);
  const tbody = element("tbody");
  table.append(thead, tbody);
  return { table, tbody };
}

function makeQuantityTable(
  container,
  count,
  prefix,
  kind,
  columnHeading,
  labelText,
) {
  const { table, tbody } = makeTable([
    prefix === "F" ? "Factory" : "Warehouse",
    columnHeading,
  ]);
  for (let row = 0; row < count; row += 1) {
    const tr = element("tr");
    tr.append(element("th", { text: `${prefix}${row + 1}`, scope: "row" }));
    const cell = element("td");
    cell.append(
      makeNumberInput({
        kind,
        row,
        label: `${labelText} for ${prefix === "F" ? "Factory" : "Warehouse"} ${row + 1}`,
      }),
    );
    tr.append(cell);
    tbody.append(tr);
  }
  container.replaceChildren(table);
}

function makeCostTable(factories, warehouses) {
  const headers = [
    "Factory",
    ...Array.from({ length: warehouses }, (_, index) => `W${index + 1}`),
  ];
  const { table, tbody } = makeTable(headers, "matrix-table");
  for (let row = 0; row < factories; row += 1) {
    const tr = element("tr");
    tr.append(element("th", { text: `F${row + 1}`, scope: "row" }));
    for (let column = 0; column < warehouses; column += 1) {
      const cell = element("td");
      cell.append(
        makeNumberInput({
          kind: "cost",
          row,
          column,
          label: `Transportation cost from Factory ${row + 1} to Warehouse ${column + 1}`,
        }),
      );
      tr.append(cell);
    }
    tbody.append(tr);
  }
  document.querySelector("#cost-inputs").replaceChildren(table);
}

function generateTables(factories, warehouses, focusFirstInput = true) {
  makeQuantityTable(
    document.querySelector("#supply-inputs"),
    factories,
    "F",
    "supply",
    "Available supply",
    "Supply",
  );
  makeQuantityTable(
    document.querySelector("#demand-inputs"),
    warehouses,
    "W",
    "demand",
    "Required demand",
    "Demand",
  );
  makeCostTable(factories, warehouses);
  generatedDimensions = { factories, warehouses };
  document.querySelector("#supply-count").textContent = String(
    factories,
  ).padStart(2, "0");
  document.querySelector("#demand-count").textContent = String(
    warehouses,
  ).padStart(2, "0");
  document.querySelector("#matrix-size").textContent =
    `${factories} × ${warehouses}`;
  calculateButton.disabled = false;
  resultsSection.hidden = true;
  showFormMessage("");
  setStatus("Input tables are ready. Enter all values to calculate.");
  if (focusFirstInput)
    document
      .querySelector("#supply-inputs input")
      ?.focus({ preventScroll: true });
}

function parseDimension(input, label) {
  const raw = input.value.trim();
  const value = Number(raw);
  if (!raw || !Number.isInteger(value) || value < 1 || value > MAX_DIMENSION) {
    throw new Error(
      `${label} must be a whole number between 1 and ${MAX_DIMENSION}.`,
    );
  }
  return value;
}

function collectValues() {
  const inputs = [...document.querySelectorAll(".data-input")];
  const supply = Array(generatedDimensions.factories);
  const demand = Array(generatedDimensions.warehouses);
  const costs = Array.from({ length: generatedDimensions.factories }, () =>
    Array(generatedDimensions.warehouses),
  );

  for (const input of inputs) {
    const raw = input.value.trim();
    const value = Number(raw);
    if (
      !raw ||
      !Number.isSafeInteger(value) ||
      value < 0 ||
      value > MAX_INPUT_VALUE
    ) {
      input.setAttribute("aria-invalid", "true");
      throw new Error(
        `${input.getAttribute("aria-label")} must be a whole number from 0 to ${numberFormat.format(MAX_INPUT_VALUE)}.`,
      );
    }
    input.removeAttribute("aria-invalid");
    const row = Number(input.dataset.row);
    const column = Number(input.dataset.column);
    if (input.dataset.kind === "supply") supply[row] = value;
    else if (input.dataset.kind === "demand") demand[row] = value;
    else costs[row][column] = value;
  }
  return { supply, demand, costs };
}

function createResultTable(headers, rows, options = {}) {
  const table = element("table", { className: "result-table" });
  const thead = element("thead");
  const headRow = element("tr");
  headers.forEach((header, index) => {
    const th = element("th", { text: header, scope: "col" });
    if (options.numericColumns?.includes(index)) th.classList.add("numeric");
    headRow.append(th);
  });
  thead.append(headRow);
  const tbody = element("tbody");
  for (const row of rows) {
    const tr = element("tr");
    row.forEach((value, index) => {
      const cell =
        index === 0
          ? element("th", { text: String(value), scope: "row" })
          : element("td", { text: String(value) });
      if (options.numericColumns?.includes(index))
        cell.classList.add("numeric");
      if (String(value).startsWith("Dummy ")) cell.classList.add("dummy-label");
      tr.append(cell);
    });
    tbody.append(tr);
  }
  if (rows.length === 0 && options.emptyMessage) {
    const tr = element("tr");
    const td = element("td", { text: options.emptyMessage });
    td.colSpan = headers.length;
    tr.append(td);
    tbody.append(tr);
  }
  table.append(thead, tbody);
  return table;
}

function renderAllocation(result) {
  const headers = ["Factory", ...result.warehouseLabels, "Allocated supply"];
  const rows = result.allocation.map((allocations, rowIndex) => [
    result.factoryLabels[rowIndex],
    ...allocations.map((quantity) => numberFormat.format(quantity)),
    numberFormat.format(result.allocatedSupplyTotals[rowIndex]),
  ]);
  const totals = result.allocatedDemandTotals;
  rows.push([
    "Demand allocated",
    ...totals.map(numberFormat.format),
    numberFormat.format(result.adjustedTotals.supply),
  ]);
  document
    .querySelector("#allocation-table")
    .replaceChildren(
      createResultTable(headers, rows, {
        numericColumns: Array.from(
          { length: headers.length - 1 },
          (_, index) => index + 1,
        ),
      }),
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
  document
    .querySelector("#details-table")
    .replaceChildren(
      createResultTable(
        ["Factory", "Warehouse", "Allocated units", "Unit cost", "Route cost"],
        rows,
        {
          numericColumns: [2, 3, 4],
          emptyMessage:
            "All adjusted supplies and demands are zero; no positive allocations were required.",
        },
      ),
    );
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
    step.movement,
  ]);
  document
    .querySelector("#steps-table")
    .replaceChildren(
      createResultTable(
        [
          "Step",
          "Current cell",
          "Available supply",
          "Remaining demand",
          "Allocated",
          "Updated supply",
          "Updated demand",
          "Next movement",
        ],
        rows,
        { numericColumns: [0, 2, 3, 4, 5, 6] },
      ),
    );
}

function renderResult(result) {
  document.querySelector("#problem-status").textContent =
    result.status === "balanced"
      ? "Originally balanced"
      : "Originally unbalanced";
  document.querySelector("#problem-status").dataset.status = result.status;
  document.querySelector("#original-supply").textContent = numberFormat.format(
    result.originalTotals.supply,
  );
  document.querySelector("#original-demand").textContent = numberFormat.format(
    result.originalTotals.demand,
  );
  document.querySelector("#total-cost").textContent = numberFormat.format(
    result.totalTransportationCost,
  );

  const adjustmentBanner = document.querySelector("#adjustment-banner");
  if (result.adjustment) {
    const quantity = numberFormat.format(result.adjustment.quantity);
    adjustmentBanner.textContent =
      result.adjustment.type === "dummy_warehouse"
        ? `A zero-cost ${result.adjustment.label.toLowerCase()} with demand ${quantity} was added because supply exceeds demand.`
        : `A zero-cost ${result.adjustment.label.toLowerCase()} with supply ${quantity} was added because demand exceeds supply.`;
    adjustmentBanner.hidden = false;
  } else {
    adjustmentBanner.textContent = "";
    adjustmentBanner.hidden = true;
  }
  const adjustedTotals = document.querySelector("#adjusted-totals");
  adjustedTotals.replaceChildren(
    element("strong", { text: "Balanced totals after adjustment" }),
    element("span", {
      text: `Supply ${numberFormat.format(result.adjustedTotals.supply)} units`,
    }),
    element("span", {
      text: `Demand ${numberFormat.format(result.adjustedTotals.demand)} units`,
    }),
  );
  renderAllocation(result);
  renderDetails(result);
  renderSteps(result);
  resultsSection.hidden = false;
  setStatus("Solution calculated by the C++ backend.", "success");
  resultsSection.scrollIntoView({
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "auto"
      : "smooth",
    block: "start",
  });
}

async function checkHealth() {
  const statusText = document.querySelector("#engine-status");
  const methodCard = document.querySelector(".method-card");
  try {
    const response = await fetch("/api/health", { cache: "no-store" });
    if (!response.ok) throw new Error("Service unavailable");
    const health = await response.json();
    statusText.textContent =
      health.status === "ok"
        ? "C++ calculation engine ready"
        : "C++ engine unavailable";
    methodCard.classList.toggle("engine-offline", health.status !== "ok");
  } catch {
    statusText.textContent = "C++ engine unavailable";
    methodCard.classList.add("engine-offline");
  }
}

setupForm.addEventListener("submit", (event) => {
  event.preventDefault();
  try {
    const factories = parseDimension(factoryCountInput, "Factories");
    const warehouses = parseDimension(warehouseCountInput, "Warehouses");
    generateTables(factories, warehouses);
  } catch (error) {
    showFormMessage(error.message);
    (factoryCountInput.value.trim()
      ? warehouseCountInput
      : factoryCountInput
    ).focus();
  }
});

for (const input of [factoryCountInput, warehouseCountInput]) {
  input.addEventListener("input", () => {
    showFormMessage("");
    const factories = Number(factoryCountInput.value);
    const warehouses = Number(warehouseCountInput.value);
    const dimensionsMatch =
      Number.isInteger(factories) &&
      Number.isInteger(warehouses) &&
      factories === generatedDimensions.factories &&
      warehouses === generatedDimensions.warehouses;
    calculateButton.disabled = !dimensionsMatch;
    if (!dimensionsMatch) {
      resultsSection.hidden = true;
      setStatus("Generate input tables again to apply the changed dimensions.");
    }
  });
}

document.querySelector("#supply-inputs").addEventListener("input", (event) => {
  if (event.target.matches(".data-input")) {
    resultsSection.hidden = true;
    setStatus("Inputs changed. Calculate again to refresh the results.");
  }
});
document.querySelector("#demand-inputs").addEventListener("input", (event) => {
  if (event.target.matches(".data-input")) {
    resultsSection.hidden = true;
    setStatus("Inputs changed. Calculate again to refresh the results.");
  }
});
document.querySelector("#cost-inputs").addEventListener("input", (event) => {
  if (event.target.matches(".data-input")) {
    resultsSection.hidden = true;
    setStatus("Inputs changed. Calculate again to refresh the results.");
  }
});

calculateButton.addEventListener("click", async () => {
  showFormMessage("");
  if (calculateButton.disabled) {
    setStatus(
      "Generate input tables again to apply the changed dimensions.",
      "error",
    );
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

  calculateButton.disabled = true;
  calculateButton.querySelector(".button-label").textContent = "Calculating…";
  setStatus("Sending the problem to the C++ calculation engine…");
  try {
    const response = await fetch("/api/calculate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok)
      throw new Error(
        body.error || `Calculation failed (HTTP ${response.status}).`,
      );
    renderResult(body);
  } catch (error) {
    setStatus(
      error instanceof TypeError
        ? "Could not reach the C++ backend. Confirm the application server is running, then try again."
        : error.message,
      "error",
    );
  } finally {
    calculateButton.disabled =
      Number(factoryCountInput.value) !== generatedDimensions.factories ||
      Number(warehouseCountInput.value) !== generatedDimensions.warehouses;
    calculateButton.querySelector(".button-label").textContent =
      "Calculate solution";
  }
});

generateTables(
  Number(factoryCountInput.value),
  Number(warehouseCountInput.value),
  false,
);
setStatus("Enter all values to calculate.");
checkHealth();
