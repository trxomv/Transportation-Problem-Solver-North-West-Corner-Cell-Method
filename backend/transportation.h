#pragma once

#include <cstddef>
#include <cstdint>
#include <optional>
#include <string>
#include <vector>

using namespace std;

namespace transportation {

using Quantity = int64_t;

inline constexpr size_t kMaxDimension = 100;
inline constexpr size_t kMaxCostCells = 2'500;
inline constexpr Quantity kMaxInputValue = 1'000'000;

struct Input {
  vector<Quantity> supply;
  vector<Quantity> demand;
  vector<vector<Quantity>> costs;
};

struct BalancingAdjustment {
  string type;
  string label;
  Quantity quantity{};
};

struct CalculationStep {
  size_t number{};
  size_t factory_index{};
  size_t warehouse_index{};
  Quantity available_supply{};
  Quantity remaining_demand{};
  Quantity allocated_quantity{};
  Quantity updated_remaining_supply{};
  Quantity updated_remaining_demand{};
  Quantity unit_cost{};
  Quantity route_cost{};
  Quantity cumulative_cost{};
  vector<Quantity> remaining_supply;
  vector<Quantity> remaining_demand_by_warehouse;
  string movement;
};

struct TransportationDetail {
  string factory;
  string warehouse;
  Quantity quantity{};
  Quantity unit_cost{};
  Quantity total_cost{};
};

struct Result {
  Quantity original_total_supply{};
  Quantity original_total_demand{};
  bool originally_balanced{};
  Quantity adjusted_total_supply{};
  Quantity adjusted_total_demand{};
  vector<Quantity> adjusted_supply;
  vector<Quantity> adjusted_demand;
  vector<string> factory_labels;
  vector<string> warehouse_labels;
  vector<vector<Quantity>> adjusted_costs;
  optional<BalancingAdjustment> adjustment;
  vector<vector<Quantity>> allocation;
  vector<Quantity> allocated_supply_totals;
  vector<Quantity> allocated_demand_totals;
  vector<CalculationStep> steps;
  vector<TransportationDetail> details;
  Quantity total_transportation_cost{};
};

// Validates the complete input, balances it if necessary, then runs the
// original North-West Corner traversal and records every allocation step.
// Throws invalid_argument for invalid user input.
Result solve(const Input& input);

}  // namespace transportation
