# Design and architecture brief

## Project context

The existing repository was clean on `main` at commit `400f26e` and contained only a short README. The supplied [`original-source.c++`](original-source.c++) is a console application that rejects unbalanced totals. It uses the North-West Corner rule: allocate the minimum of remaining supply and demand, then advance both indices when both are exhausted. The implementation preserves the source unchanged for reference and refactors its algorithm into a reusable backend module.

## Approved design direction

- **Mode:** Greenfield application within the existing repository, with the user-approved navy-and-white university project direction.
- **Audience:** University students, instructors, and project-demo viewers.
- **Visual language:** Calm, restrained, data-first engineering software.
- **Design dials:** Visual variance 3/10; motion 2/10; information density 6/10; asset dependence 1/10; brand fidelity 9/10.
- **Viewing context:** Responsive desktop and phone use, with a grouped editable input form and readable results.

The visual system uses deep navy `#102A43`, white surfaces, a cool gray canvas, muted blue accents, teal success states, and red errors. Interface text uses system sans-serif and numeric tables use system monospace. Spacing follows an 8px rhythm, with 10–12px radii, fine borders, and one subtle shadow level. Transitions are brief and honor `prefers-reduced-motion`.

The final browser evidence is in [`../screenshots/desktop-results.png`](../screenshots/desktop-results.png) and [`../screenshots/mobile-results.png`](../screenshots/mobile-results.png).

## Mathematical and integration contracts

- North-West Corner remains the only allocation method. The app does not optimize the result.
- Preserve the original traversal and tie behavior, including simultaneous row-and-column advancement.
- When supply exceeds demand, C++ adds a zero-cost dummy warehouse with the difference as demand.
- When demand exceeds supply, C++ adds a zero-cost dummy factory with the difference as supply.
- The interface displays original and adjusted totals and identifies the dummy row or column.
- C++ owns all balancing, allocation, route costs, total cost, and per-step trace generation.
- JavaScript is limited to input-table generation, client-side validation, JSON transport, status feedback, and rendering backend results.

## Implemented architecture

- **Domain:** `backend/transportation.h` and `backend/transportation.cpp` contain input/result types, limits, validation, balancing, North-West Corner allocation, cost summation, and step generation.
- **HTTP and JSON:** `backend/server.h` and `backend/server.cpp` implement `GET /api/health`, `POST /api/calculate`, JSON conversion, error responses, and static frontend serving.
- **Entrypoint:** `backend/main.cpp` configures the host, port, and frontend directory.
- **Frontend:** `frontend/index.html`, `frontend/css/style.css`, and `frontend/js/script.js` implement the semantic UI, responsive styling, dynamic tables, validation, API requests, result rendering, and reversible playback of backend step snapshots.
- **Build and dependencies:** CMake 3.24 or newer uses C++17 and pins cpp-httplib v0.70.0 and nlohmann/json v3.12.0.

The app accepts up to 100 original rows and columns and at most 2,500 original route cells. This practical UI/resource budget permits different rectangular and larger-than-legacy problems without allowing uncontrolled matrix generation. Quantities and unit costs are integers from 0 to 1,000,000; aggregate route costs stay within signed 64-bit integer and JavaScript safe-integer ranges.

Each backend calculation step carries its zero-based row and column indexes, allocation, route and cumulative costs, and complete remaining-supply and remaining-demand snapshots. The browser uses those snapshots to render, pause, resume, rewind, advance, restart, or show all steps; it never reimplements the allocation rule.

## Verification strategy

- C++ tests verify the original tie behavior, balanced and unbalanced allocation matrices, zero cells, all-zero input, cost totals, conservation, and invalid dimensions and values.
- Node integration tests exercise the live C++ REST service and validate response structure, dummy rows and columns, step snapshots and costs, 4×5 and above-20 dimensions, invalid requests, and all-zero output.
- Selenium browser tests exercise keyboard skip-link use, resource-budget errors, dynamic 4×5 table generation, sample/reset, balanced and unbalanced calculations, animation navigation/playback, stale-response handling during input edits, mobile layout, and axe-core WCAG checks on initial and result states.
- Manual screenshot review caught and fixed an allocation-summary total that had referenced a nonexistent response property. The browser test now asserts the adjusted-supply total in that row.

## Operational note

The C++ server defaults to loopback address `127.0.0.1` and port `8080`. The project is intended for local academic use and has no authentication or TLS layer. It should not be exposed directly to a public network.
