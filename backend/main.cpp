#include <filesystem>
#include <iostream>
#include <charconv>
#include <cstdlib>
#include <stdexcept>
#include <string>

using namespace std;

int run_server(const string& host, int port, const filesystem::path& frontend_dir);

namespace {
int parse_port(const string& value, const string& name) {
  int port = 0;
  const auto parsed = from_chars(value.data(), value.data() + value.size(), port);
  if (value.empty() || parsed.ec != errc{} || parsed.ptr != value.data() + value.size()) {
    throw invalid_argument(name + " must be a valid integer.");
  }
  if (port < 1 || port > 65535) {
    throw invalid_argument(name + " must be between 1 and 65535.");
  }
  return port;
}
}  // namespace

int main(int argc, char* argv[]) {
  string host = "0.0.0.0";
  int port = 8080;
  filesystem::path frontend_dir = TRANSPORTATION_FRONTEND_DIR;
  const char* render_port = getenv("PORT");
  if (render_port) host = "0.0.0.0";
  bool port_overridden = false;

  for (int index = 1; index < argc; ++index) {
    const string argument = argv[index];
    if (argument == "--host" && index + 1 < argc) {
      host = argv[++index];
    } else if (argument == "--port" && index + 1 < argc) {
      try {
        port = parse_port(argv[++index], "Port");
        port_overridden = true;
      } catch (const invalid_argument& error) {
        cerr << error.what() << '\n';
        return 2;
      }
    } else if (argument == "--web-root" && index + 1 < argc) {
      frontend_dir = argv[++index];
    } else if (argument == "--help") {
      cout << "Usage: transportation-server [--host HOST] [--port PORT] [--web-root PATH]\n"
                "Defaults to 127.0.0.1:8080 locally; when PORT is set, defaults to 0.0.0.0:$PORT.\n";
      return 0;
    } else {
      cerr << "Unknown or incomplete option: " << argument << '\n';
      return 2;
    }
  }

  if (render_port && !port_overridden) {
    try {
      port = parse_port(render_port, "PORT");
    } catch (const invalid_argument& error) {
      cerr << error.what() << '\n';
      return 2;
    }
  }

  return run_server(host, port, frontend_dir);
}
