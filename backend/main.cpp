#include <filesystem>
#include <iostream>
#include <string>

int run_server(const std::string& host, int port, const std::filesystem::path& frontend_dir);

int main(int argc, char* argv[]) {
  std::string host = "127.0.0.1";
  int port = 8080;
  std::filesystem::path frontend_dir = TRANSPORTATION_FRONTEND_DIR;

  for (int index = 1; index < argc; ++index) {
    const std::string argument = argv[index];
    if (argument == "--host" && index + 1 < argc) {
      host = argv[++index];
    } else if (argument == "--port" && index + 1 < argc) {
      try {
        port = std::stoi(argv[++index]);
      } catch (const std::exception&) {
        std::cerr << "Port must be a valid integer.\n";
        return 2;
      }
      if (port < 1 || port > 65535) {
        std::cerr << "Port must be between 1 and 65535.\n";
        return 2;
      }
    } else if (argument == "--web-root" && index + 1 < argc) {
      frontend_dir = argv[++index];
    } else if (argument == "--help") {
      std::cout << "Usage: transportation-server [--host HOST] [--port PORT] [--web-root PATH]\n";
      return 0;
    } else {
      std::cerr << "Unknown or incomplete option: " << argument << '\n';
      return 2;
    }
  }

  return run_server(host, port, frontend_dir);
}
