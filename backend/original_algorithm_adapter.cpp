#include "original_algorithm_adapter.h"

#include <charconv>
#include <cctype>
#include <iostream>
#include <mutex>
#include <sstream>
#include <stdexcept>
#include <string>
#include <system_error>
#include <utility>
#include <vector>

#define main transportation_original_console_main
#include "../docs/original-source.c++"
#undef main

namespace transportation {
using namespace std;
namespace {

mutex console_mutex;

class RedirectedConsoleStreams {
 public:
  RedirectedConsoleStreams(istream& input, ostream& output)
      : old_input_buffer_(cin.rdbuf()),
        old_output_buffer_(cout.rdbuf()),
        old_input_state_(cin.rdstate()),
        old_output_state_(cout.rdstate()) {
    cin.rdbuf(input.rdbuf());
    cin.clear();
    cout.rdbuf(output.rdbuf());
    cout.clear();
  }

  RedirectedConsoleStreams(const RedirectedConsoleStreams&) = delete;
  RedirectedConsoleStreams& operator=(const RedirectedConsoleStreams&) = delete;

  ~RedirectedConsoleStreams() {
    cout.flush();
    cin.rdbuf(old_input_buffer_);
    cin.clear(old_input_state_);
    cout.rdbuf(old_output_buffer_);
    cout.clear(old_output_state_);
  }

 private:
  streambuf* old_input_buffer_;
  streambuf* old_output_buffer_;
  ios::iostate old_input_state_;
  ios::iostate old_output_state_;
};

string serialize_input(const Input& input) {
  ostringstream serialized;
  serialized << input.supply.size() << '\n' << input.demand.size() << '\n';
  for (const Quantity value : input.supply) serialized << value << '\n';
  for (const Quantity value : input.demand) serialized << value << '\n';
  for (const auto& row : input.costs) {
    for (const Quantity value : row) serialized << value << '\n';
  }
  return serialized.str();
}

bool parse_factory_row_number(const string& label, size_t& row_number) {
  if (label.size() < 2 || label.front() != 'F' ||
      !isdigit(static_cast<unsigned char>(label[1]))) {
    return false;
  }
  const char* first = label.data() + 1;
  const char* last = label.data() + label.size();
  const auto parsed = from_chars(first, last, row_number);
  return parsed.ec == errc{} && parsed.ptr == last;
}

OriginalConsoleResult parse_original_output(const string& output,
                                             size_t factory_count,
                                             size_t warehouse_count) {
  if (output.find("The problem is BALANCED.") == string::npos) {
    throw runtime_error("The preserved C++ program did not accept the balanced adapter input.");
  }

  const size_t table_position = output.find("ALLOCATION TABLE");
  if (table_position == string::npos) {
    throw runtime_error("The preserved C++ program did not print its allocation table.");
  }

  OriginalConsoleResult result;
  istringstream table_lines(output.substr(table_position));
  string line;
  while (getline(table_lines, line)) {
    istringstream row_stream(line);
    string label;
    if (!(row_stream >> label)) continue;

    size_t row_number = 0;
    if (!parse_factory_row_number(label, row_number)) continue;
    if (row_number != result.allocation.size() + 1 || row_number > factory_count) {
      throw runtime_error("The preserved C++ program printed an unexpected allocation row.");
    }

    vector<Quantity> row;
    row.reserve(warehouse_count);
    Quantity value = 0;
    while (row_stream >> value) row.push_back(value);
    if (row.size() != warehouse_count) {
      throw runtime_error("The preserved C++ program printed an incomplete allocation row.");
    }
    result.allocation.push_back(move(row));
  }

  if (result.allocation.size() != factory_count) {
    throw runtime_error("The preserved C++ program printed an incomplete allocation matrix.");
  }

  constexpr char total_marker[] = "Total Transportation Cost =";
  const size_t total_position = output.find(total_marker);
  if (total_position == string::npos) {
    throw runtime_error("The preserved C++ program did not print its total transportation cost.");
  }
  istringstream total_stream(output.substr(total_position + sizeof(total_marker) - 1));
  if (!(total_stream >> result.total_transportation_cost)) {
    throw runtime_error("The preserved C++ program printed an invalid total transportation cost.");
  }

  return result;
}

}  // namespace

OriginalConsoleResult run_original_console_solver(const Input& balanced_input) {
  if (balanced_input.supply.empty() || balanced_input.demand.empty() ||
      balanced_input.costs.size() != balanced_input.supply.size()) {
    throw invalid_argument("The original C++ adapter requires a complete non-empty balanced problem.");
  }
  for (const auto& row : balanced_input.costs) {
    if (row.size() != balanced_input.demand.size()) {
      throw invalid_argument("The original C++ adapter requires a rectangular cost matrix.");
    }
  }

  istringstream input_stream(serialize_input(balanced_input));
  ostringstream output_stream;
  int program_status = 0;
  {
    const lock_guard<mutex> lock(console_mutex);
    RedirectedConsoleStreams redirected(input_stream, output_stream);
    program_status = transportation_original_console_main();
    cout.flush();
  }
  if (program_status != 0) {
    throw runtime_error("The preserved C++ program returned a failure status.");
  }

  return parse_original_output(output_stream.str(), balanced_input.supply.size(),
                               balanced_input.demand.size());
}

}  // namespace transportation
