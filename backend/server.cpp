#include "server.h"
#include "transportation.h"

#include <nlohmann/json.hpp>

#include <filesystem>
#include <iostream>
#include <stdexcept>
#include <string>
#include <system_error>
#include <utility>
#include <vector>

namespace {
using json = nlohmann::json;

void set_json(httplib::Response& response, int status, const json& body) {
  response.status = status;
  response.set_content(body.dump(), "application/json; charset=utf-8");
  response.set_header("Cache-Control", "no-store");
}

transportation::Quantity read_integer(const json& value, const std::string& name) {
  if (!value.is_number_integer() && !value.is_number_unsigned()) {
    throw std::invalid_argument(name + " must be a whole number.");
  }
  if (value.is_number_unsigned()) {
    const auto raw = value.get<std::uint64_t>();
    if (raw > static_cast<std::uint64_t>(transportation::kMaxInputValue)) {
      throw std::invalid_argument(name + " cannot exceed " +
                                  std::to_string(transportation::kMaxInputValue) + ".");
    }
    return static_cast<transportation::Quantity>(raw);
  }
  return value.get<transportation::Quantity>();
}

std::vector<transportation::Quantity> read_vector(const json& object,
                                                   const std::string& key,
                                                   const std::string& label) {
  if (!object.contains(key) || !object.at(key).is_array()) {
    throw std::invalid_argument(label + " must be an array of whole numbers.");
  }
  std::vector<transportation::Quantity> values;
  for (std::size_t index = 0; index < object.at(key).size(); ++index) {
    values.push_back(read_integer(object.at(key).at(index), label + " value " +
                                  std::to_string(index + 1)));
  }
  return values;
}

transportation::Input parse_input(const json& request) {
  if (!request.is_object()) throw std::invalid_argument("Request body must be a JSON object.");
  transportation::Input input;
  input.supply = read_vector(request, "supply", "Supply");
  input.demand = read_vector(request, "demand", "Demand");
  if (!request.contains("costs") || !request.at("costs").is_array()) {
    throw std::invalid_argument("Transportation costs must be a two-dimensional array.");
  }
  for (std::size_t row = 0; row < request.at("costs").size(); ++row) {
    const auto& json_row = request.at("costs").at(row);
    if (!json_row.is_array()) {
      throw std::invalid_argument("Each transportation cost row must be an array.");
    }
    std::vector<transportation::Quantity> costs;
    for (std::size_t column = 0; column < json_row.size(); ++column) {
      costs.push_back(read_integer(json_row.at(column), "Transportation cost"));
    }
    input.costs.push_back(std::move(costs));
  }
  return input;
}

json to_json(const transportation::Result& result) {
  json steps = json::array();
  for (const auto& step : result.steps) {
    steps.push_back({
        {"number", step.number},
        {"factoryIndex", step.factory_index},
        {"warehouseIndex", step.warehouse_index},
        {"factory", result.factory_labels.at(step.factory_index)},
        {"warehouse", result.warehouse_labels.at(step.warehouse_index)},
        {"availableSupply", step.available_supply},
        {"remainingDemand", step.remaining_demand},
        {"allocatedQuantity", step.allocated_quantity},
        {"updatedRemainingSupply", step.updated_remaining_supply},
        {"updatedRemainingDemand", step.updated_remaining_demand},
        {"unitCost", step.unit_cost},
        {"routeCost", step.route_cost},
        {"cumulativeCost", step.cumulative_cost},
        {"remainingSupply", step.remaining_supply},
        {"remainingDemandByWarehouse", step.remaining_demand_by_warehouse},
        {"movement", step.movement}});
  }

  json details = json::array();
  for (const auto& detail : result.details) {
    details.push_back({
        {"factory", detail.factory},
        {"warehouse", detail.warehouse},
        {"quantity", detail.quantity},
        {"unitCost", detail.unit_cost},
        {"totalCost", detail.total_cost}});
  }

  json adjustment = nullptr;
  if (result.adjustment) {
    adjustment = {{"type", result.adjustment->type},
                  {"label", result.adjustment->label},
                  {"quantity", result.adjustment->quantity}};
  }

  return {
      {"status", result.originally_balanced ? "balanced" : "unbalanced"},
      {"originallyBalanced", result.originally_balanced},
      {"originalTotals", {{"supply", result.original_total_supply},
                          {"demand", result.original_total_demand}}},
      {"adjustedTotals", {{"supply", result.adjusted_total_supply},
                          {"demand", result.adjusted_total_demand}}},
      {"adjustment", adjustment},
      {"factoryLabels", result.factory_labels},
      {"warehouseLabels", result.warehouse_labels},
      {"adjustedSupply", result.adjusted_supply},
      {"adjustedDemand", result.adjusted_demand},
      {"adjustedCosts", result.adjusted_costs},
      {"allocation", result.allocation},
      {"allocatedSupplyTotals", result.allocated_supply_totals},
      {"allocatedDemandTotals", result.allocated_demand_totals},
      {"transportationDetails", details},
      {"steps", steps},
      {"totalTransportationCost", result.total_transportation_cost}};
}

}  // namespace

void register_routes(httplib::Server& server) {
  server.Get("/api/health", [](const httplib::Request&, httplib::Response& response) {
    set_json(response, 200, {{"status", "ok"}, {"service", "transportation-solver"}});
  });

  server.Post("/api/calculate", [](const httplib::Request& request, httplib::Response& response) {
    try {
      const json body = json::parse(request.body);
      const auto input = parse_input(body);
      const auto result = transportation::solve(input);
      set_json(response, 200, to_json(result));
    } catch (const std::invalid_argument& error) {
      set_json(response, 400, {{"error", error.what()}});
    } catch (const json::parse_error&) {
      set_json(response, 400, {{"error", "Request body must contain valid JSON."}});
    } catch (const json::exception&) {
      set_json(response, 400, {{"error", "Request JSON has an invalid structure or value."}});
    } catch (const std::exception& error) {
      std::cerr << "Calculation request failed: " << error.what() << '\n';
      set_json(response, 500, {{"error", "The calculation could not be completed."}});
    }
  });
}

int run_server(const std::string& host, int port, const std::filesystem::path& frontend_dir) {
  std::error_code filesystem_error;
  if (!std::filesystem::is_directory(frontend_dir, filesystem_error)) {
    std::cerr << "Frontend directory is unavailable: " << frontend_dir;
    if (filesystem_error) std::cerr << " (" << filesystem_error.message() << ')';
    std::cerr << '\n';
    return 1;
  }

  httplib::Server server;
  register_routes(server);
  if (!server.set_mount_point("/", frontend_dir.string())) {
    std::cerr << "Could not mount frontend directory: " << frontend_dir << '\n';
    return 1;
  }
  server.set_payload_max_length(1024 * 1024);
  std::cout << "Transportation Problem Solver listening at http://" << host << ':' << port << '\n';
  if (!server.listen(host, port)) {
    std::cerr << "Could not start HTTP server on " << host << ':' << port << '\n';
    return 1;
  }
  return 0;
}
