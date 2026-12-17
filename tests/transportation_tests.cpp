#include "transportation.h"

#include <cstdlib>
#include <iostream>
#include <stdexcept>
#include <string>
#include <vector>

using namespace std;

namespace {
int checks = 0;

void check(bool condition, const string& message) {
  ++checks;
  if (!condition) throw runtime_error(message);
}

void expect_invalid(const transportation::Input& input, const string& label) {
  bool threw = false;
  try {
    (void)transportation::solve(input);
  } catch (const invalid_argument&) {
    threw = true;
  }
  check(threw, label + " must be rejected");
}

void check_conservation(const transportation::Result& result) {
  check(result.allocated_supply_totals == result.adjusted_supply,
        "backend row totals must match adjusted supply");
  check(result.allocated_demand_totals == result.adjusted_demand,
        "backend column totals must match adjusted demand");
  for (size_t row = 0; row < result.allocation.size(); ++row) {
    transportation::Quantity total = 0;
    for (const auto value : result.allocation[row]) total += value;
    check(total == result.adjusted_supply[row], "row allocation must equal adjusted supply");
  }
  for (size_t column = 0; column < result.adjusted_demand.size(); ++column) {
    transportation::Quantity total = 0;
    for (const auto& row : result.allocation) total += row[column];
    check(total == result.adjusted_demand[column], "column allocation must equal adjusted demand");
  }
}

void test_balanced_tie_exhaustion() {
  const transportation::Input input{{3, 2}, {3, 2}, {{1, 4}, {3, 2}}};
  const auto result = transportation::solve(input);
  check(result.originally_balanced, "balanced case status");
  check(!result.adjustment.has_value(), "balanced case has no dummy");
  check(result.allocation == vector<vector<transportation::Quantity>>{{3, 0}, {0, 2}},
        "tie exhaustion allocation");
  check(result.total_transportation_cost == 7, "tie exhaustion total cost");
  check(result.steps.size() == 2, "tie exhaustion step count");
  check(result.steps[0].movement == "Advance to the next factory and warehouse.",
        "simultaneous exhaustion advances both indices");
  check(result.steps[1].factory_index == 1 && result.steps[1].warehouse_index == 1,
        "second step follows the original diagonal tie behavior");
  check_conservation(result);
}

void test_supply_surplus_adds_dummy_warehouse() {
  const transportation::Input input{{4, 3}, {2, 3}, {{1, 2}, {3, 4}}};
  const auto result = transportation::solve(input);
  check(!result.originally_balanced, "surplus supply original status");
  check(result.adjustment && result.adjustment->type == "dummy_warehouse", "dummy warehouse type");
  check(result.adjustment->quantity == 2, "dummy warehouse demand");
  check(result.warehouse_labels.back() == "Dummy warehouse", "dummy warehouse label");
  check(result.adjusted_total_supply == 7 && result.adjusted_total_demand == 7,
        "dummy warehouse balances totals");
  check(result.allocation == vector<vector<transportation::Quantity>>{{2, 2, 0}, {0, 1, 2}},
        "surplus supply allocation");
  check(result.total_transportation_cost == 10, "surplus supply total cost");
  check(result.steps.size() == 4, "surplus supply trace length");
  check(result.steps.back().warehouse_index == 2 && result.steps.back().allocated_quantity == 2,
        "trace includes dummy warehouse allocation");
  check_conservation(result);
}

void test_demand_surplus_adds_dummy_factory() {
  const transportation::Input input{{2, 3}, {3, 4}, {{1, 5}, {3, 2}}};
  const auto result = transportation::solve(input);
  check(result.adjustment && result.adjustment->type == "dummy_factory", "dummy factory type");
  check(result.adjustment->quantity == 2, "dummy factory supply");
  check(result.factory_labels.back() == "Dummy factory", "dummy factory label");
  check(result.adjusted_total_supply == 7 && result.adjusted_total_demand == 7,
        "dummy factory balances totals");
  check(result.allocation == vector<vector<transportation::Quantity>>{{2, 0}, {1, 2}, {0, 2}},
        "surplus demand allocation");
  check(result.total_transportation_cost == 9, "surplus demand total cost");
  check(result.steps.back().factory_index == 2 && result.steps.back().allocated_quantity == 2,
        "trace includes dummy factory allocation");
  check_conservation(result);
}

void test_zero_supply_and_demand_cells() {
  const transportation::Input input{{0, 2, 0, 3}, {1, 0, 4},
                                    {{1, 1, 1}, {2, 3, 4}, {1, 1, 1}, {5, 6, 1}}};
  const auto result = transportation::solve(input);
  check(result.allocation == vector<vector<transportation::Quantity>>{
                                  {0, 0, 0}, {1, 0, 1}, {0, 0, 0}, {0, 0, 3}},
        "zero row/column allocation");
  check(result.total_transportation_cost == 9, "zero row/column total cost");
  check(result.steps.size() == 6, "zero rows and columns remain in trace");
  check(result.steps.front().allocated_quantity == 0, "zero supply traversal is reported");
  check_conservation(result);
}

void test_balanced_unequal_dimensions() {
  const transportation::Input input{{2, 4}, {1, 2, 3}, {{1, 2, 3}, {4, 5, 6}}};
  const auto result = transportation::solve(input);
  check(result.allocation == vector<vector<transportation::Quantity>>{{1, 1, 0}, {0, 1, 3}},
        "unequal dimension allocation");
  check(result.total_transportation_cost == 26, "unequal dimension total cost");
  check(result.steps.size() == 4, "unequal dimension trace length");
  check_conservation(result);
}

void test_dimensions_above_legacy_cap_are_dynamic() {
  transportation::Input input;
  input.supply.assign(25, 1);
  input.demand.assign(25, 1);
  input.costs.assign(25, vector<transportation::Quantity>(25, 2));

  const auto result = transportation::solve(input);
  check(result.allocation.size() == 25, "larger dynamic input preserves all factory rows");
  check(result.allocation.front().size() == 25, "larger dynamic input preserves all warehouse columns");
  check(result.steps.size() == 25, "larger dynamic input generates backend steps");
  check(result.total_transportation_cost == 50, "larger dynamic input cost is calculated");
  check(result.steps.back().cumulative_cost == result.total_transportation_cost,
        "last step cumulative cost matches the solution cost");
  check(result.adjusted_costs.size() == 25 && result.adjusted_costs.front().size() == 25,
        "backend returns the dynamically sized cost matrix");
  check_conservation(result);
}

void test_all_zero_problem() {
  const transportation::Input input{{0}, {0}, {{0}}};
  const auto result = transportation::solve(input);
  check(result.originally_balanced, "all-zero case is balanced");
  check(result.original_total_supply == 0 && result.original_total_demand == 0,
        "all-zero original totals");
  check(result.allocation == vector<vector<transportation::Quantity>>{{0}},
        "all-zero allocation matrix");
  check(result.steps.size() == 1 && result.steps[0].allocated_quantity == 0,
        "all-zero traversal is retained in the trace");
  check(result.details.empty() && result.total_transportation_cost == 0,
        "all-zero problem has no positive-cost details");
  check_conservation(result);
}

void test_original_program_total_with_large_route_cost() {
  const transportation::Input input{{1'000'000}, {1'000'000}, {{1'000'000}}};
  const auto result = transportation::solve(input);
  check(result.allocation == vector<vector<transportation::Quantity>>{{1'000'000}},
        "allocation comes from the original program at maximum supported values");
  check(result.total_transportation_cost == 1'000'000'000'000LL,
        "original program total and backend result retain 64-bit route cost");
  check(result.steps.size() == 1 && result.steps[0].route_cost == 1'000'000'000'000LL,
        "animation route cost is reconstructed from the original allocation");
  check(result.details.size() == 1 && result.details[0].total_cost == 1'000'000'000'000LL,
        "displayed route detail uses a widened multiplication");
  check_conservation(result);
}

void test_invalid_inputs() {
  expect_invalid({{}, {1}, {}}, "empty supply");
  expect_invalid({{1}, {}, {{1}}}, "empty demand");
  expect_invalid({{-1}, {1}, {{1}}}, "negative supply");
  expect_invalid({{1}, {-1}, {{1}}}, "negative demand");
  expect_invalid({{1}, {1}, {{-1}}}, "negative cost");
  expect_invalid({{1, 2}, {3}, {{1}}}, "wrong cost row count");
  expect_invalid({{1}, {1, 2}, {{1}}}, "wrong cost column count");
  expect_invalid({{transportation::kMaxInputValue + 1}, {1}, {{1}}}, "excessive input value");
  vector<transportation::Quantity> oversized(transportation::kMaxDimension + 1, 0);
  vector<vector<transportation::Quantity>> oversized_costs(
      transportation::kMaxDimension + 1,
      vector<transportation::Quantity>{0});
  expect_invalid({oversized, {0}, oversized_costs}, "excessive factory dimension");
  expect_invalid({{0}, oversized, {vector<transportation::Quantity>(oversized.size(), 0)}},
                 "excessive warehouse dimension");
  const vector<transportation::Quantity> too_many_rows(51, 0);
  const vector<transportation::Quantity> too_many_columns(50, 0);
  const vector<vector<transportation::Quantity>> too_many_cells(
      51, vector<transportation::Quantity>(50, 0));
  expect_invalid({too_many_rows, too_many_columns, too_many_cells}, "excessive route-cell count");
}

}  // namespace

int main() {
  try {
    test_balanced_tie_exhaustion();
    test_supply_surplus_adds_dummy_warehouse();
    test_demand_surplus_adds_dummy_factory();
    test_zero_supply_and_demand_cells();
    test_balanced_unequal_dimensions();
    test_dimensions_above_legacy_cap_are_dynamic();
    test_all_zero_problem();
    test_original_program_total_with_large_route_cost();
    test_invalid_inputs();
  } catch (const exception& error) {
    cerr << "FAIL after " << checks << " checks: " << error.what() << '\n';
    return EXIT_FAILURE;
  }
  cout << "PASS: " << checks << " transportation checks\n";
  return EXIT_SUCCESS;
}
