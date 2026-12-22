cmake_minimum_required(VERSION 3.20)
project(rpt LANGUAGES C CXX)
include(FetchContent)
set(CMAKE_POLICY_VERSION_MINIMUM 3.5)
set(BUILD_EXAMPLES OFF CACHE BOOL "" FORCE)
FetchContent_Declare(raylib GIT_REPOSITORY https://github.com/raysan5/raylib.git GIT_TAG 5.5 GIT_SHALLOW TRUE)
FetchContent_Declare(quickjs GIT_REPOSITORY https://github.com/quickjs-ng/quickjs.git GIT_TAG v0.10.1 GIT_SHALLOW TRUE)
FetchContent_MakeAvailable(raylib quickjs)
add_custom_command(OUTPUT ${CMAKE_CURRENT_BINARY_DIR}/bundle.h
 COMMAND node embed.js ${CMAKE_CURRENT_BINARY_DIR}/bundle.h
 WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR}
 DEPENDS embed.js desktop.js art.js engine.js lesson.js VERBATIM)
add_executable(rpt MACOSX_BUNDLE native.cpp ${CMAKE_CURRENT_BINARY_DIR}/bundle.h)
target_compile_features(rpt PRIVATE cxx_std_17)
target_include_directories(rpt PRIVATE ${CMAKE_CURRENT_BINARY_DIR})
target_link_libraries(rpt PRIVATE raylib qjs)
set_target_properties(rpt PROPERTIES MACOSX_BUNDLE_BUNDLE_NAME rpt MACOSX_BUNDLE_GUI_IDENTIFIER com.roshnicdave.rpt)
enable_testing()
add_test(NAME shared_session COMMAND node ${CMAKE_CURRENT_SOURCE_DIR}/integration.js $<TARGET_FILE:rpt>)
# QuickJS 0.10.1 assigns strrchr(base_name, '/') to a mutable pointer
# but only subtracts it from base_name. Keep GCC's const warning visible.
if(CMAKE_C_COMPILER_ID STREQUAL "GNU")
  target_compile_options(qjs PRIVATE -Wno-error=discarded-qualifiers)
endif()
