# Original C++ integration architecture

## Authoritative source

`docs/original-source.c++` is the unchanged, authoritative console implementation. Its SHA-256 is `7a095e8023a81637fdd8abe6fe26b21f0e55d6c4c6e7213f4c820d2824a7c5ff`, matching the teammate source supplied for this project.

The source uses `main`, `std::cin`, and `std::cout`, and emits a final allocation table and total cost but no intermediate step records. To integrate it without editing or copying its implementation, `backend/original_algorithm_adapter.cpp` includes that file directly and applies a preprocessor rename to the `main` token while compiling it. The original function body and source bytes are preserved. The adapter serializes a validated problem to an input stream, redirects the standard input/output streams under a mutex, invokes the unchanged program, and parses the printed allocation matrix and 64-bit total cost.

## Request flow

1. The API validates the user’s original supply, demand, and cost matrix.
2. If totals differ, the backend adds the required zero-cost dummy warehouse or factory. This is separate balancing behavior; the original console program itself still rejects unbalanced problems.
3. The adapter invokes the unchanged program with the now-balanced data. The allocation matrix and total cost in its output are authoritative.
4. The backend walks the returned matrix in the original north-west-to-south-east order to build animation snapshots. At each visited cell it reads the quantity from the original program’s matrix, checks that this value matches the current supply/demand state, updates the remaining balances, and records the original tie movement. It does not choose or overwrite allocation quantities.
5. The frontend displays the C++ API result and its recorded steps; it contains no allocation solver.

Because the source exposes only final results, intermediate animation states are reconstructed from its returned matrix and the source’s explicit traversal/tie rules. They are not claimed to be emitted directly by the original program. Runtime checks fail the request if the matrix, reconstructed state, or traced total disagrees with the original program’s output.

## Build and numeric notes

The Docker build explicitly includes `docs/original-source.c++`; the production image needs only the compiled server and frontend. The source’s total-cost calculation promotes multiplication to `long long`, while its route-detail print expression multiplies two `int` values. For GNU and Clang builds, the C++ core uses `-fwrapv` to make that display-only overflow deterministic; the adapter uses the parsed 64-bit total, and the API calculates per-route display costs with 64-bit values. The original source file itself remains unchanged.

The application currently limits each input value to 1,000,000, each dimension to 100, and the input matrix to 2,500 route cells. These limits also keep supply and demand totals within the original program’s `int` range. On compilers other than GNU/Clang, extreme per-route products may still encounter the original source’s `int` route-detail overflow behavior even though the total-cost calculation is widened; this should be kept in mind when changing supported limits or compiler targets.
