# Transportation Problem Solver

A responsive web application that solves balanced and unbalanced transportation problems with the North-West Corner Cell Method. A C++17 REST backend performs all balancing, allocation, cost, and calculation-step work. The vanilla JavaScript frontend collects inputs, sends JSON requests, and presents the returned solution.

## Assignment and objectives

The project implements the university assignment to solve balanced and unbalanced transportation problems using the North-West Corner Cell Method. It refactors the supplied console program into a modular C++ application and adds an English-language interface for entering and reviewing a transportation problem.

The supplied source is preserved unchanged at [`docs/original-source.c++`](docs/original-source.c++). Its SHA-256 checksum is `7a095e8023a81637fdd8abe6fe26b21f0e55d6c4c6e7213f4c820d2824a7c5ff`. The refactored implementation retains the original allocation rule, including advancing both indices when a factory’s remaining supply and a warehouse’s remaining demand reach zero in the same step.

## Features

- Configure 1–20 factories and 1–20 warehouses, then generate editable supply, demand, and cost tables.
- Validate dimensions and require whole-number quantities and costs from 0 to 1,000,000.
- Solve balanced problems directly in C++.
- Balance surplus supply by adding a zero-cost dummy warehouse. Balance surplus demand by adding a zero-cost dummy factory.
- Show original and adjusted totals, the adjustment, the full allocation matrix, positive transportation routes, total transportation cost, and the backend-generated step trace.
- Use responsive desktop and mobile layouts, keyboard-accessible controls, visible focus indicators, and reduced-motion styling.
- Return clear HTTP 400 errors for invalid requests and expose a service health endpoint.

## Technologies and dependencies

- C++17, CMake 3.24 or newer, and a C++17-capable compiler.
- [cpp-httplib v0.70.0](https://github.com/yhirose/cpp-httplib/releases/tag/v0.70.0) provides the lightweight HTTP server.
- [nlohmann/json v3.12.0](https://github.com/nlohmann/json/releases/tag/v3.12.0) parses and serializes JSON.
- HTML5, CSS3, and vanilla JavaScript provide the frontend. No frontend framework or build step is required.
- Node.js `^22.23.4`, `^24.22.1`, or `>=26.12.1` and npm are required for the integration and browser tests. The browser tests use Selenium WebDriver, axe-core, and Chromium.

CMake fetches the pinned C++ dependencies during configuration. An internet connection is needed for the first configure unless the dependencies are already cached.

## Project structure

```text
backend/
  main.cpp                 Server entry point and command-line options
  server.cpp / server.h    REST API, JSON conversion, and frontend serving
  transportation.cpp/.h    Balancing, North-West Corner method, costs, and trace
frontend/
  index.html               Semantic application structure
  css/style.css            Responsive visual system
  js/script.js             Input interaction, validation, REST calls, rendering
tests/
  transportation_tests.cpp C++ domain tests
  api.integration.test.js  Live REST integration tests
  browser/solver.test.js   Selenium flow, responsive check, and axe audits
  helpers/server.js        Local backend launcher for tests
screenshots/               Captured desktop and mobile solution states
docs/
  design-brief.md           Design and architecture decisions
  original-source.c++       Exact copy of the supplied starting program
Dockerfile                  Multi-stage build and minimal runtime image
.dockerignore               Excludes development-only files from image builds
render.yaml                 Render Docker Web Service Blueprint
```

## Architecture and API

The `transportation` domain module is independent of HTTP. `server.cpp` validates and converts request JSON, calls the domain solver, and serializes its result. The server also serves `frontend/`. The browser never calculates allocations or costs; it only manages the form and renders the C++ response.

- `GET /api/health` returns the service status.
- `POST /api/calculate` accepts a JSON object with `supply`, `demand`, and a rectangular `costs` matrix.

Example request:

```json
{
  "supply": [4, 3],
  "demand": [2, 3],
  "costs": [[1, 2], [3, 4]]
}
```

Example response fields:

```json
{
  "status": "unbalanced",
  "originalTotals": { "supply": 7, "demand": 5 },
  "adjustedTotals": { "supply": 7, "demand": 7 },
  "adjustment": { "type": "dummy_warehouse", "label": "Dummy warehouse", "quantity": 2 },
  "allocation": [[2, 2, 0], [0, 1, 2]],
  "allocatedSupplyTotals": [4, 3],
  "allocatedDemandTotals": [2, 3, 2],
  "totalTransportationCost": 10,
  "steps": [
    {
      "number": 1,
      "factory": "Factory 1",
      "warehouse": "Warehouse 1",
      "availableSupply": 4,
      "remainingDemand": 2,
      "allocatedQuantity": 2,
      "updatedRemainingSupply": 2,
      "updatedRemainingDemand": 0,
      "movement": "Advance to the next warehouse."
    }
  ]
}
```

The response also includes row and column labels, adjusted supply and demand arrays, C++-computed allocation totals for each row and column, and transportation details for each positive allocation. Invalid JSON shapes, dimensions, negative values, fractional values, and values over the limit return HTTP 400 with an `error` string.

## North-West Corner method

The solver begins at the top-left cell. At each cell it allocates the smaller of the remaining supply and remaining demand, subtracts that quantity from both, then advances the exhausted row, column, or both when they are exhausted together. It continues until the balanced problem is fully allocated. The backend records each visit and movement as it runs the same allocation loop.

The method constructs a feasible starting allocation. It does not minimize transportation cost, so the returned cost is not guaranteed to be the least-cost solution.

## Balanced and unbalanced problems

The solver first totals the original supply and demand. If the totals match, the problem is solved as entered. If supply is greater, it adds a dummy warehouse whose demand equals the difference and assigns zero cost from every factory. If demand is greater, it adds a dummy factory whose supply equals the difference and assigns zero cost to every warehouse. The original and adjusted totals, dummy label, and adjustment quantity appear in the response and interface.

For the example above, the supply total is 7 and the demand total is 5. The backend adds a dummy warehouse with demand 2. The North-West Corner allocation is `[[2, 2, 0], [0, 1, 2]]`, and the total cost is 10.

## Build and run

From the repository root:

```bash
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build --parallel
./build/transportation-server --host 127.0.0.1 --port 8080
```

Open [http://127.0.0.1:8080](http://127.0.0.1:8080) in a browser. The server defaults to `127.0.0.1:8080`. Use `--help` to view the optional `--host`, `--port`, and `--web-root` arguments. Keep the default loopback host for local use.

When `PORT` is set, the server binds to `0.0.0.0` and uses that port. Render supplies `PORT` at runtime. The Docker image sets `PORT=10000` as its container-only fallback when no value is supplied; running the executable directly without `PORT` still uses the local `127.0.0.1:8080` defaults. Explicit `--host` and `--port` arguments override those defaults.

Check the API directly:

```bash
curl http://127.0.0.1:8080/api/health

curl -X POST http://127.0.0.1:8080/api/calculate \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json' \
  -d '{"supply":[4,3],"demand":[2,3],"costs":[[1,2],[3,4]]}'
```

## Tests

Build the project before running the C++ and API tests. Install the JavaScript test dependencies with `npm ci`.

```bash
cmake --build build --parallel
ctest --test-dir build --output-on-failure
npm ci
npm test
```

`npm test` runs the REST integration suite and then the Selenium browser test. Chromium must be installed. Set `CHROME_BIN` if its executable is not at `/usr/bin/chromium`. The browser test exercises the balanced and unbalanced paths, dimension and value validation, visible focus after keyboard skip-link use, stale-response handling when inputs change during a request, the 390px mobile layout, and axe-core WCAG checks on the initial and results states.

The test suite covers tie exhaustion, zero supply and demand cells, an all-zero problem, rectangular matrices, both dummy adjustments, exact allocations and costs, calculation trace content, malformed requests, invalid dimensions, and input boundaries.

## Docker and Render deployment

The root [`Dockerfile`](Dockerfile) builds the existing C++17 server in a builder stage, then copies the executable and frontend assets into a Debian slim runtime image. The runtime runs as a non-root user. CMake fetches the pinned `cpp-httplib` and `nlohmann/json` dependencies during the image build; no development-machine files are needed. The [`render.yaml`](render.yaml) Blueprint configures a Docker Web Service on the existing `main` branch and uses `/api/health` for readiness checks.

To deploy from Render:

1. Push the project to the existing GitHub repository and sign in to [Render](https://dashboard.render.com/).
2. Choose **New + → Blueprint**, connect `trxomv/Transportation-Problem-Solver-North-West-Corner-Cell-Method`, and select branch `main`.
3. Review the detected `render.yaml` service (`transportation-problem-solver`, Docker runtime, Free plan, health check `/api/health`) and apply it. No custom build or start command is needed; Render uses the Dockerfile's multi-stage build and `CMD`.
4. When the deployment reports **Live**, open the generated `https://<service-name>.onrender.com` URL. Confirm `GET /api/health` returns HTTP 200 with `{"status":"ok","service":"transportation-solver"}`.

Render supplies `PORT`; the C++ process binds to `0.0.0.0:$PORT`. The Docker image's `PORT=10000` default is only a fallback for container runs where the platform does not inject a port; direct local execution without `PORT` retains the `127.0.0.1:8080` default. HTTPS is handled by Render's public service endpoint. The Free plan may spin down when idle, so the first request after inactivity can take longer. A Docker build or service is not considered deployed until Render provides a public URL and its health check succeeds.

To build and exercise the container locally with Docker:

```bash
docker build -t transportation-problem-solver .
docker run --rm -p 10000:10000 -e PORT=10000 transportation-problem-solver
```

In another terminal, open [http://127.0.0.1:10000](http://127.0.0.1:10000), query `curl http://127.0.0.1:10000/api/health`, and use the example `POST /api/calculate` request shown above.

## Screenshots

The screenshots show the generated solution for the sample unbalanced problem above.

### Desktop

![Desktop application with the unbalanced solution, allocation matrix, transportation details, and calculation trace](screenshots/desktop-results.png)

### Mobile

![Mobile application showing the unbalanced solution summary and the horizontally scrollable allocation table](screenshots/mobile-results.png)

## Limitations

- Each original dimension must be between 1 and 20.
- Each quantity and unit cost must be an integer from 0 to 1,000,000.
- North-West Corner produces a feasible allocation, not an optimal one.
- The application has no authentication and the C++ server does not terminate TLS itself. Render supplies HTTPS at its edge, but the app is public; do not use it for sensitive data or expose the standalone server directly to an untrusted network.
