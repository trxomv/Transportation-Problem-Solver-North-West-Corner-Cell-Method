cmake_minimum_required(VERSION 3.24)
project(TransportationProblemSolver VERSION 1.0.0 LANGUAGES CXX)

include(FetchContent)
include(CTest)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

# This local HTTP application does not need TLS or compression dependencies.
set(HTTPLIB_USE_OPENSSL_IF_AVAILABLE OFF CACHE BOOL "" FORCE)
set(HTTPLIB_USE_ZLIB_IF_AVAILABLE OFF CACHE BOOL "" FORCE)
set(HTTPLIB_USE_BROTLI_IF_AVAILABLE OFF CACHE BOOL "" FORCE)
set(HTTPLIB_USE_ZSTD_IF_AVAILABLE OFF CACHE BOOL "" FORCE)
set(HTTPLIB_INSTALL OFF CACHE BOOL "" FORCE)

FetchContent_Declare(
  cpp_httplib
  GIT_REPOSITORY https://github.com/yhirose/cpp-httplib.git
  GIT_TAG v0.70.0
  GIT_SHALLOW TRUE
)
FetchContent_Declare(
  nlohmann_json
  URL https://github.com/nlohmann/json/releases/download/v3.12.0/json.tar.xz
  URL_HASH SHA256=42f6e95cad6ec532fd372391373363b62a14af6d771056dbfc86160e6dfff7aa
  DOWNLOAD_EXTRACT_TIMESTAMP TRUE
)
FetchContent_MakeAvailable(cpp_httplib nlohmann_json)

add_library(transportation_core
  backend/transportation.cpp
  backend/original_algorithm_adapter.cpp
)
target_include_directories(transportation_core PUBLIC "${CMAKE_CURRENT_SOURCE_DIR}/backend")
target_compile_features(transportation_core PUBLIC cxx_std_17)
if(CMAKE_CXX_COMPILER_ID MATCHES "GNU|Clang")
  # The preserved source prints route products using int arithmetic. Its
  # total-cost calculation is widened; define wrapping for that display-only
  # expression without editing the authoritative source file.
  target_compile_options(transportation_core PRIVATE -fwrapv)
endif()

add_executable(transportation-server backend/main.cpp backend/server.cpp)
target_link_libraries(transportation-server PRIVATE
  transportation_core
  httplib::httplib
  nlohmann_json::nlohmann_json
)
target_compile_definitions(transportation-server PRIVATE
  TRANSPORTATION_FRONTEND_DIR="${CMAKE_CURRENT_SOURCE_DIR}/frontend"
)

if(MSVC)
  target_compile_options(transportation_core PRIVATE /W4 /permissive-)
  target_compile_options(transportation-server PRIVATE /W4 /permissive-)
else()
  target_compile_options(transportation_core PRIVATE -Wall -Wextra -Wpedantic)
  target_compile_options(transportation-server PRIVATE -Wall -Wextra -Wpedantic)
endif()

if(BUILD_TESTING)
  add_executable(transportation-tests tests/transportation_tests.cpp)
  target_link_libraries(transportation-tests PRIVATE transportation_core)
  add_test(NAME transportation-core COMMAND transportation-tests)
endif()
