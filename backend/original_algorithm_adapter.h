#pragma once

#include "transportation.h"

namespace transportation {
using namespace std;

struct OriginalConsoleResult {
  vector<vector<Quantity>> allocation;
  Quantity total_transportation_cost{};
};

// Runs the unchanged console program with the supplied balanced problem and
// parses its printed allocation matrix and total transportation cost.
OriginalConsoleResult run_original_console_solver(const Input& balanced_input);

}  // namespace transportation
