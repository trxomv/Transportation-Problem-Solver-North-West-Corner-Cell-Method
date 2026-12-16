#pragma once

#include <cstddef>
#include <cstdint>
#include <optional>
#include <string>
#include <vector>

namespace transportation {

using Quantity = std::int64_t;

inline constexpr std::size_t kMaxDimension = 100;
inline constexpr std::size_t kMaxCostCells = 2'500;
inline constexpr Quantity kMaxInputValue = 1'000'000;

struct Input {
  std::vector<Quantity> supply;
  std::vector<Quantity> demand;
  std::vector<std::vector<Quantity>> costs;
};

struct BalancingAdjustment {
  std::string type;
  std::string label;
  Quantity quantity{};
};

struct CalculationStep {
  std::size_t number{};
  std::size_t factory_index{};
  std::size_t warehouse_index{};
  Quantity available_supply{};
  Quantity remaining_demand{};
  Quantity allocated_quantity{};
  Quantity updated_remaining_supply{};
  Quantity updated_remaining_demand{};
  Quantity unit_cost{};
  Quantity route_cost{};
  Quantity cumulative_cost{};
  std::vector<Quantity> remaining_supply;
  std::vector<Quantity> remaining_demand_by_warehouse;
  std::string movement;
};

struct TransportationDetail {
  std::string factory;
  std::string warehouse;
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
  std::vector<Quantity> adjusted_supply;
  std::vector<Quantity> adjusted_demand;
  std::vector<std::string> factory_labels;
  std::vector<std::string> warehouse_labels;
  std::vector<std::vector<Quantity>> adjusted_costs;
  std::optional<BalancingAdjustment> adjustment;
  std::vector<std::vector<Quantity>> allocation;
  std::vector<Quantity> allocated_supply_totals;
  std::vector<Quantity> allocated_demand_totals;
  std::vector<CalculationStep> steps;
  std::vector<TransportationDetail> details;
  Quantity total_transportation_cost{};
};

// Validates the complete input, balances it if necessary, then runs the
// original North-West Corner traversal and records every allocation step.
// Throws std::invalid_argument for invalid user input.
Result solve(const Input& input);

}  // namespace transportation
