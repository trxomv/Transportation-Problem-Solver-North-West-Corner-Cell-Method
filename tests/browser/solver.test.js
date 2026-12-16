const assert = require('node:assert/strict');
const fs = require('node:fs');
const { after, before, test } = require('node:test');
const { Builder, By, Key, until } = require('selenium-webdriver');
const chrome = require('selenium-webdriver/chrome');
const { startServer, stopServer } = require('../helpers/server');
const axeSource = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

let server;
let driver;

before(async () => {
  server = await startServer();
  const options = new chrome.Options();
  options.setChromeBinaryPath(process.env.CHROME_BIN || '/usr/bin/chromium');
  options.addArguments('--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu');
  driver = await new Builder().forBrowser('chrome').setChromeOptions(options).build();
  await driver.manage().setTimeouts({ implicit: 0, pageLoad: 15_000, script: 5_000 });
});

after(async () => {
  try {
    if (driver) await driver.quit();
  } finally {
    await stopServer(server?.child);
  }
});

async function fillInput(id, value) {
  const input = await driver.findElement(By.id(id));
  await input.clear();
  await input.sendKeys(String(value));
}

async function fillCosts(rows) {
  for (let row = 0; row < rows.length; row += 1) {
    for (let column = 0; column < rows[row].length; column += 1) {
      await fillInput(`cost-${row}-${column}`, rows[row][column]);
    }
  }
}

async function clickVisible(id) {
  const target = await driver.findElement(By.id(id));
  await driver.executeScript("arguments[0].scrollIntoView({ block: 'center', inline: 'nearest' });", target);
  await driver.wait(async () => driver.executeScript(
    'const rect = arguments[0].getBoundingClientRect(); return rect.top >= 0 && rect.bottom <= window.innerHeight;',
    target,
  ), 5_000, `${id} should finish scrolling into view`);
  await target.click();
}

async function auditAccessibility() {
  await driver.executeScript(axeSource);
  return driver.executeAsyncScript((done) => {
    window.axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    }).then((results) => done(results.violations.map((violation) => ({
      id: violation.id,
      impact: violation.impact,
      help: violation.help,
      targets: violation.nodes.map((node) => node.target),
    }))));
  });
}

test('responsive page validates inputs and displays real C++ balanced and unbalanced results', async () => {
  await driver.manage().window().setRect({ width: 1440, height: 1000, x: 0, y: 0 });
  await driver.get(server.baseUrl);
  await driver.wait(until.elementLocated(By.id('engine-status')), 10_000);
  await driver.wait(async () => (await driver.findElement(By.id('engine-status')).getText()).includes('ready'), 10_000);
  assert.match(await driver.getTitle(), /Transportation Problem Solver/);
  await driver.actions().sendKeys(Key.TAB).perform();
  assert.equal(await driver.executeScript('return document.activeElement.className'), 'skip-link');
  await driver.actions().sendKeys(Key.ENTER).perform();
  assert.equal(await driver.executeScript('return document.activeElement.id'), 'top');
  assert.equal(await driver.executeScript('return getComputedStyle(document.activeElement).outlineStyle'), 'solid');
  const initialA11yViolations = await auditAccessibility();
  assert.deepEqual(initialA11yViolations, [], `initial page accessibility violations: ${JSON.stringify(initialA11yViolations)}`);

  await fillInput('factory-count', 0);
  await clickVisible('generate-button');
  const dimensionValidation = await driver.findElement(By.id('form-message'));
  await driver.wait(async () => dimensionValidation.isDisplayed(), 5_000);
  assert.match(await dimensionValidation.getText(), /between 1 and 100/);

  await fillInput('factory-count', 51);
  await fillInput('warehouse-count', 50);
  await clickVisible('generate-button');
  await driver.wait(async () => (await dimensionValidation.getText()).includes('2,500 route cells'), 5_000);

  await fillInput('factory-count', 4);
  await fillInput('warehouse-count', 5);
  await clickVisible('generate-button');
  assert.equal((await driver.findElements(By.css('#cost-inputs .data-input'))).length, 20);
  assert.equal(await driver.findElement(By.id('matrix-size')).getText(), '4 × 5');

  for (const [row, value] of [3, 2, 1, 4].entries()) await fillInput(`supply-${row}-0`, value);
  for (const [row, value] of [2, 1, 3, 4, 0].entries()) await fillInput(`demand-${row}-0`, value);
  await fillCosts([[1, 2, 3, 4, 5], [2, 3, 4, 5, 6], [3, 4, 5, 6, 7], [4, 5, 6, 7, 8]]);
  await clickVisible('calculate-button');
  await driver.wait(async () => (await driver.findElement(By.id('calculation-status')).getText()).includes('calculated by the C++ backend'), 10_000);
  assert.equal(await driver.findElement(By.id('total-cost')).getText(), '45');
  assert.equal((await driver.findElements(By.css('#allocation-table tbody tr'))).length, 5);
  assert.equal((await driver.findElements(By.css('#animation-matrix .animation-cell'))).length, 20);
  await clickVisible('show-all-steps');
  assert.equal(await driver.findElement(By.id('cumulative-cost')).getText(), '45');
  assert.match(await driver.findElement(By.id('animation-progress')).getText(), /5 of 5 allocations shown/);

  await fillInput('factory-count', 2);
  await fillInput('warehouse-count', 2);
  await clickVisible('generate-button');
  assert.equal((await driver.findElements(By.css('#supply-inputs .data-input'))).length, 2);
  assert.equal((await driver.findElements(By.css('#demand-inputs .data-input'))).length, 2);
  assert.equal((await driver.findElements(By.css('#cost-inputs .data-input'))).length, 4);

  await clickVisible('calculate-button');
  const validation = await driver.wait(until.elementLocated(By.id('form-message')), 5_000);
  await driver.wait(async () => (await validation.isDisplayed()) && (await validation.getText()).includes('whole number'), 5_000);

  await fillInput('supply-0-0', 3);
  await fillInput('supply-1-0', 2);
  await fillInput('demand-0-0', 3);
  await fillInput('demand-1-0', 2);
  await fillCosts([[1, 4], [3, 2]]);
  await clickVisible('calculate-button');
  await driver.wait(async () => (await driver.findElement(By.id('calculation-status')).getText()).includes('calculated by the C++ backend'), 10_000);
  assert.equal(await driver.findElement(By.id('total-cost')).getText(), '7');
  assert.match(await driver.findElement(By.id('allocation-table')).getText(), /3[\s\S]*2/);
  assert.equal(await driver.findElement(By.id('problem-status')).getText(), 'Originally balanced');
  assert.equal((await driver.findElements(By.css('#steps-table tbody tr'))).length, 2);
  assert.equal(await driver.findElement(By.css('#allocation-table tbody tr:first-child td:last-child')).getText(), '3');
  assert.equal(await driver.findElement(By.css('#allocation-table tbody tr:last-child td:last-child')).getText(), '5');
  assert.equal((await driver.findElements(By.css('#animation-matrix .animation-cell'))).length, 4);
  await clickVisible('show-all-steps');
  assert.match(await driver.findElement(By.id('animation-progress')).getText(), /2 of 2 allocations shown/);
  assert.equal(await driver.findElement(By.id('cumulative-cost')).getText(), '7');
  await clickVisible('restart-animation');
  assert.match(await driver.findElement(By.id('animation-progress')).getText(), /0 of 2 allocations applied/);
  await clickVisible('next-step');
  assert.equal(await driver.findElement(By.css('#animation-matrix tbody tr:first-child td.animation-cell strong')).getText(), '3');
  assert.equal(await driver.findElement(By.id('cumulative-cost')).getText(), '3');
  assert.deepEqual(await driver.findElements(By.css('#remaining-supply .balance-list li strong')).then(async (items) => Promise.all(items.map((item) => item.getText()))), ['0', '2']);
  await clickVisible('previous-step');
  assert.equal(await driver.findElement(By.css('#animation-matrix tbody tr:first-child td.animation-cell strong')).getText(), '—');
  assert.equal(await driver.findElement(By.id('cumulative-cost')).getText(), '0');
  assert.deepEqual(await driver.findElements(By.css('#remaining-supply .balance-list li strong')).then(async (items) => Promise.all(items.map((item) => item.getText()))), ['3', '2']);
  await driver.executeScript("document.querySelector('#animation-speed').value = '350'; document.querySelector('#animation-speed').dispatchEvent(new Event('change'));");
  assert.equal(await driver.executeScript("return document.querySelector('#animation-speed').value"), '350');
  await driver.executeScript("document.querySelector('#animation-speed').value = '1500'; document.querySelector('#animation-speed').dispatchEvent(new Event('change'));");
  await clickVisible('animation-toggle');
  await driver.wait(async () => (await driver.findElement(By.id('animation-progress')).getText()).includes('playing'), 5_000);
  await clickVisible('animation-toggle');
  assert.equal(await driver.findElement(By.id('animation-toggle')).getText(), 'Resume animation');
  await clickVisible('animation-toggle');
  await driver.wait(async () => (await driver.findElement(By.id('animation-progress')).getText()).includes('2 of 2 allocations shown'), 5_000);

  await driver.executeScript(`
    const originalFetch = window.fetch.bind(window);
    window.fetch = (...args) => {
      if (args[0] !== '/api/calculate') return originalFetch(...args);
      return originalFetch(...args).then(async (response) => {
        const body = await response.text();
        return new Promise((resolve) => {
          window.__releaseDelayedCalculation = () => {
            window.fetch = originalFetch;
            resolve(new Response(body, {
              status: response.status,
              headers: { 'Content-Type': 'application/json' },
            }));
          };
        });
      });
    };
  `);
  await clickVisible('calculate-button');
  await driver.wait(async () => driver.executeScript(
    'return typeof window.__releaseDelayedCalculation === "function";',
  ), 5_000, 'the delayed calculation response should be ready');
  await fillInput('supply-0-0', 4);
  await driver.executeScript('window.__releaseDelayedCalculation();');
  await driver.wait(async () => driver.findElement(By.id('calculate-button')).isEnabled(), 5_000);
  assert.equal(await driver.findElement(By.id('results')).isDisplayed(), false);
  assert.equal(await driver.findElement(By.id('calculation-status')).getText(), 'Inputs changed. Calculate again to refresh the results.');

  await fillInput('supply-0-0', 4);
  await fillInput('supply-1-0', 3);
  await fillInput('demand-0-0', 2);
  await fillInput('demand-1-0', 3);
  await fillCosts([[1, 2], [3, 4]]);
  await clickVisible('calculate-button');
  await driver.wait(async () => (await driver.findElement(By.id('adjustment-banner')).isDisplayed()), 10_000);
  assert.match(await driver.findElement(By.id('adjustment-banner')).getText(), /dummy warehouse.*2/);
  assert.equal(await driver.findElement(By.id('total-cost')).getText(), '10');
  assert.match(await driver.findElement(By.id('allocation-table')).getText(), /Dummy warehouse/);
  assert.equal(await driver.findElement(By.css('#allocation-table tbody tr:first-child td:last-child')).getText(), '4');
  assert.equal(await driver.findElement(By.css('#allocation-table tbody tr:last-child td:last-child')).getText(), '7');
  assert.equal((await driver.findElements(By.css('#steps-table tbody tr'))).length, 4);
  const resultsA11yViolations = await auditAccessibility();
  assert.deepEqual(resultsA11yViolations, [], `results accessibility violations: ${JSON.stringify(resultsA11yViolations)}`);

  await driver.manage().window().setRect({ width: 390, height: 844, x: 0, y: 0 });
  await driver.wait(async () => await driver.executeScript('return window.innerWidth === 390'), 5_000);
  const overflow = await driver.executeScript('return document.documentElement.scrollWidth > window.innerWidth');
  assert.equal(overflow, false, 'page should not have unintended horizontal overflow on mobile');
  assert.equal(await driver.findElement(By.id('calculate-button')).isDisplayed(), true);
});

test('reference example is optional, backend-calculated, and resettable', async () => {
  await driver.manage().window().setRect({ width: 1280, height: 900, x: 0, y: 0 });
  await driver.get(server.baseUrl);
  await driver.wait(until.elementLocated(By.id('sample-button')), 5_000);
  await clickVisible('sample-button');
  assert.equal(await driver.findElement(By.id('matrix-size')).getText(), '3 × 3');
  assert.equal(await driver.findElement(By.id('supply-0-0')).getAttribute('value'), '20');
  assert.equal(await driver.findElement(By.id('demand-2-0')).getAttribute('value'), '30');
  await driver.executeScript(`
    const originalMatchMedia = window.matchMedia.bind(window);
    window.matchMedia = (query) => query.includes('prefers-reduced-motion')
      ? { matches: true, media: query, onchange: null, addEventListener() {}, removeEventListener() {} }
      : originalMatchMedia(query);
  `);
  await clickVisible('calculate-button');
  await driver.wait(async () => (await driver.findElement(By.id('calculation-status')).getText()).includes('calculated by the C++ backend'), 10_000);
  assert.equal(await driver.findElement(By.id('total-cost')).getText(), '335');
  assert.equal((await driver.findElements(By.css('#steps-table tbody tr'))).length, 5);
  assert.equal(await driver.findElement(By.id('animation-toggle')).getText(), 'Start animation');
  assert.match(await driver.findElement(By.id('animation-progress')).getText(), /0 of 5 allocations applied/);
  await clickVisible('animation-toggle');
  assert.equal(await driver.findElement(By.id('animation-toggle')).getText(), 'Pause animation');
  await clickVisible('animation-toggle');
  assert.equal(await driver.findElement(By.id('animation-toggle')).getText(), 'Resume animation');
  await clickVisible('show-all-steps');
  assert.equal(await driver.findElement(By.id('cumulative-cost')).getText(), '335');
  await clickVisible('reset-button');
  assert.equal(await driver.findElement(By.id('results')).isDisplayed(), false);
  assert.equal(await driver.findElement(By.id('supply-0-0')).getAttribute('value'), '');
  assert.equal(await driver.findElement(By.id('matrix-size')).getText(), '3 × 3');
});
