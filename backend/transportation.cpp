#include "transportation.h"

#include <algorithm>
#include <numeric>
#include <stdexcept>
#include <utility>

namespace transportation {
namespace {

void validate_values(const std::vector<Quantity>& values, const std::string& name) {
  for (const Quantity value : values) {
    if (value < 0) {
      throw std::invalid_argument(name + " values cannot be negative.");
    }
    if (value > kMaxInputValue) {
      throw std::invalid_argument(name + " values cannot exceed " +
                                  std::to_string(kMaxInputValue) + ".");
    }
  }
}

Quantity sum_values(const std::vector<Quantity>& values) {
  return std::accumulate(values.begin(), values.end(), Quantity{0});
}

}  // namespace

Result solve(const Input& input) {
  if (input.supply.empty() || input.demand.empty()) {
    throw std::invalid_argument("Enter at least one factory and one warehouse.");
  }
  if (input.supply.size() > kMaxDimension || input.demand.size() > kMaxDimension) {
    throw std::invalid_argument("Each dimension must be between 1 and " +
                                std::to_string(kMaxDimension) + ".");
  }
  if (input.supply.size() > kMaxCostCells / input.demand.size()) {
    throw std::invalid_argument("The transportation matrix cannot exceed " +
                                std::to_string(kMaxCostCells) + " route cells.");
  }
  if (input.costs.size() != input.supply.size()) {
    throw std::invalid_argument("The cost matrix must have one row per factory.");
  }
  for (const auto& row : input.costs) {
    if (row.size() != input.demand.size()) {
      throw std::invalid_argument("Every cost row must have one value per warehouse.");
    }
    validate_values(row, "Transportation cost");
  }
  validate_values(input.supply, "Supply");
  validate_values(input.demand, "Demand");

  Result result;
  result.original_total_supply = sum_values(input.supply);
  result.original_total_demand = sum_values(input.demand);
  result.originally_balanced = result.original_total_supply == result.original_total_demand;
  result.adjusted_supply = input.supply;
  result.adjusted_demand = input.demand;
  auto costs = input.costs;

  for (std::size_t index = 0; index < input.supply.size(); ++index) {
    result.factory_labels.push_back("Factory " + std::to_string(index + 1));
  }
  for (std::size_t index = 0; index < input.demand.size(); ++index) {
    result.warehouse_labels.push_back("Warehouse " + std::to_string(index + 1));
  }

  if (result.original_total_supply > result.original_total_demand) {
    const Quantity difference = result.original_total_supply - result.original_total_demand;
    result.adjustment = BalancingAdjustment{"dummy_warehouse", "Dummy warehouse", difference};
    result.adjusted_demand.push_back(difference);
    result.warehouse_labels.push_back("Dummy warehouse");
    for (auto& row : costs) row.push_back(0);
  } else if (result.original_total_demand > result.original_total_supply) {
    const Quantity difference = result.original_total_demand - result.original_total_supply;
    result.adjustment = BalancingAdjustment{"dummy_factory", "Dummy factory", difference};
    result.adjusted_supply.push_back(difference);
    result.factory_labels.push_back("Dummy factory");
    costs.emplace_back(result.adjusted_demand.size(), 0);
  }

  result.adjusted_total_supply = sum_values(result.adjusted_supply);
  result.adjusted_total_demand = sum_values(result.adjusted_demand);
  if (result.adjusted_total_supply != result.adjusted_total_demand) {
    throw std::logic_error("Internal balancing invariant failed.");
  }

  const std::size_t factory_count = result.adjusted_supply.size();
  const std::size_t warehouse_count = result.adjusted_demand.size();
  result.adjusted_costs = costs;
  result.allocation.assign(factory_count, std::vector<Quantity>(warehouse_count, 0));
  auto remaining_supply = result.adjusted_supply;
  auto remaining_demand = result.adjusted_demand;

  std::size_t factory = 0;
  std::size_t warehouse = 0;
  while (factory < factory_count && warehouse < warehouse_count) {
    const std::size_t current_factory = factory;
    const std::size_t current_warehouse = warehouse;
    const Quantity available_supply = remaining_supply[current_factory];
    const Quantity available_demand = remaining_demand[current_warehouse];
    const Quantity quantity = std::min(available_supply, available_demand);
    const Quantity unit_cost = costs[current_factory][current_warehouse];
    const Quantity route_cost = quantity * unit_cost;
    result.total_transportation_cost += route_cost;

    // Preserve the original North-West Corner allocation rule and traversal.
    result.allocation[current_factory][current_warehouse] = quantity;
    remaining_supply[current_factory] -= quantity;
    remaining_demand[current_warehouse] -= quantity;

    std::string movement;
    if (remaining_supply[current_factory] == 0 && remaining_demand[current_warehouse] == 0) {
      movement = "Advance to the next factory and warehouse.";
      ++factory;
      ++warehouse;
    } else if (remaining_supply[current_factory] == 0) {
      movement = "Advance to the next factory.";
      ++factory;
    } else {
      movement = "Advance to the next warehouse.";
      ++warehouse;
    }

    result.steps.push_back(CalculationStep{
        result.steps.size() + 1,
        current_factory,
        current_warehouse,
        available_supply,
        available_demand,
        quantity,
        remaining_supply[current_factory],
        remaining_demand[current_warehouse],
        unit_cost,
        route_cost,
        result.total_transportation_cost,
        remaining_supply,
        remaining_demand,
        std::move(movement)});
  }

  result.allocated_supply_totals.assign(factory_count, 0);
  result.allocated_demand_totals.assign(warehouse_count, 0);
  for (std::size_t row = 0; row < factory_count; ++row) {
    for (std::size_t column = 0; column < warehouse_count; ++column) {
      const Quantity quantity = result.allocation[row][column];
      result.allocated_supply_totals[row] += quantity;
      result.allocated_demand_totals[column] += quantity;
    }
  }

  for (std::size_t row = 0; row < factory_count; ++row) {
    for (std::size_t column = 0; column < warehouse_count; ++column) {
      const Quantity quantity = result.allocation[row][column];
      if (quantity == 0) continue;
      const Quantity unit_cost = costs[row][column];
      const Quantity route_cost = quantity * unit_cost;
      result.details.push_back(TransportationDetail{
          result.factory_labels[row], result.warehouse_labels[column],
          quantity, unit_cost, route_cost});
    }
  }

  return result;
}

}  // namespace transportation
