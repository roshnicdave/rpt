#include <bundle.h>
#include <chrono>
#include <cstdlib>
#include <fcntl.h>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <quickjs.h>
#include <raylib.h>
#include <stdexcept>
#include <string>
#include <sys/stat.h>
#include <thread>
#ifdef _WIN32
#include <io.h>
#include <share.h>
#else
#include <sys/file.h>
#include <unistd.h>
#endif
namespace fs = std::filesystem;
using namespace std;
struct Lock {
  int fd;
  Lock(fs::path p) {
#ifdef _WIN32
    for (int i = 0; i < 200; i++) {
      fd = _wsopen(p.c_str(), _O_RDWR | _O_CREAT, _SH_DENYRW,
                   _S_IREAD | _S_IWRITE);
      if (fd >= 0)
        return;
      this_thread::sleep_for(chrono::milliseconds(10));
    }
    throw runtime_error("Busy session");
#else
    fd = open(p.c_str(), O_RDWR | O_CREAT, 0600);
    if (fd < 0 || flock(fd, LOCK_EX))
      throw runtime_error("Cannot lock session");
#endif
  }
  ~Lock() {
#ifdef _WIN32
    _close(fd);
#else
    close(fd);
#endif
  }
};
#ifdef __APPLE__
extern "C" void installGestures();
extern "C" void readGestures(double *, double *, double *);
extern "C" void removeGestures();
#endif
JSContext *ctx;
Font font, mono;
JSValue paint(JSContext *c, JSValueConst, int argc, JSValueConst *a) {
  double v[6] = {};
  for (int i = 0; i < 6; i++)
    JS_ToFloat64(c, v + i, a[i]);
  Color col = GetColor(((unsigned)v[5] << 8) | 255);
  float x = v[1], y = v[2], w = v[3], h = v[4];
  switch ((int)v[0]) {
  case 7:
    DrawRectangleRec({x, y, w, h}, Fade(col, .12f));
    DrawRectangleLinesEx({x, y, w, h}, 1, col);
    break;
  case 6:
    DrawRectangleRec({x, y, w, h}, Fade(col, .78f));
    break;
  case 0:
    DrawRectangleRec({x, y, w, h}, col);
    break;
  case 1:
    DrawLineEx({x, y}, {w, h}, 1.6f, col);
    break;
  case 5:
  case 2: {
    auto str = JS_ToCString(c, a[6]);
    if (h)
      x -= MeasureTextEx(font, str, w, 0.5).x / 2;
    DrawTextEx(v[0] == 5 ? mono : font, str, {x, y}, w, 0.5, col);
    JS_FreeCString(c, str);
    break;
  }
  case 3:
    DrawCircleV({x, y}, w, col);
    break;
  case 4:
    DrawRectangleRounded({x, y, w, h}, h > 100 ? .065f : .35f, 8, col);
    break;
  }
  return JS_UNDEFINED;
}
string call(string fn, string arg) {
  auto g = JS_GetGlobalObject(ctx), f = JS_GetPropertyStr(ctx, g, fn.c_str()),
       a = JS_NewString(ctx, arg.c_str());
  auto r = JS_Call(ctx, f, g, 1, &a);
  if (JS_IsException(r))
    throw runtime_error(JS_ToCString(ctx, JS_GetException(ctx)));
  auto t = JS_ToCString(ctx, r);
  string out = t;
  JS_FreeCString(ctx, t);
  for (auto j : {g, f, a, r})
    JS_FreeValue(ctx, j);
  return out;
}
int main(int argc, char **argv) try {
  auto rt = JS_NewRuntime();
  ctx = JS_NewContext(rt);
  auto g = JS_GetGlobalObject(ctx);
  JS_SetPropertyStr(ctx, g, "paint", JS_NewCFunction(ctx, paint, "paint", 7));
  JS_FreeValue(ctx, g);
  auto r = JS_Eval(ctx, source, sizeof(source) - 1, "rpt", JS_EVAL_TYPE_GLOBAL);
  if (JS_IsException(r))
    throw runtime_error(JS_ToCString(ctx, JS_GetException(ctx)));
  JS_FreeValue(ctx, r);
  const char *home = getenv("HOME");
#ifdef _WIN32
  home = getenv("LOCALAPPDATA");
#endif
  fs::path path = getenv("RPT_HOME") ? fs::path(getenv("RPT_HOME"))
                                     : fs::path(home ? home : ".") / ".rpt";
  fs::create_directories(path);
  auto state = path / "lab.json";
  string cached;
  auto sync = [&](string line) {
    Lock lock(path / "lock");
    ifstream in(state);
    string data;
    if (in) {
      getline(in, data);
      in.close();
    }
    if (data != cached || cached.empty()) {
      call("loadSession", data);
      cached = data;
    }
    if (line.empty())
      return string();
    auto response = call("command", line);
    auto next = call("snapshot", "");
    if (next != cached) {
      auto tmp = path / "lab.tmp";
      ofstream out(tmp);
      out << next;
      out.close();
      if (!out)
        throw runtime_error("Save failed");
      fs::rename(tmp, state);
      cached = next;
    }
    return response;
  };
  if (argc > 1 && string(argv[1]).find("-psn_") != 0 &&
      string(argv[1]) != "--smoke") {
    string line;
    if (string(argv[1]) == "--stdio") {
      while (getline(cin, line))
        if (!line.empty())
          cout << sync(line) << endl;
    } else {
      for (int i = 1; i < argc; i++) {
        if (i > 1)
          line += " ";
        line += argv[i];
      }
      auto reply = sync(line);
      cout << reply << endl;
      if (reply.find("{\"error\"") == 0)
        return 1;
    }
  } else {
    SetTraceLogLevel(LOG_WARNING);
    SetConfigFlags(FLAG_WINDOW_RESIZABLE | FLAG_WINDOW_HIGHDPI);
    InitWindow(1080, 720, "rpt");
#ifndef __APPLE__
    Image icon = LoadImageFromMemory(".png", iconPNG, sizeof(iconPNG));
    SetWindowIcon(icon);
    UnloadImage(icon);
#endif
    SetWindowMinSize(760, 520);
    font = GetFontDefault();
    for (auto p : {"/System/Library/Fonts/Supplemental/Arial.ttf",
                   "C:/Windows/Fonts/segoeui.ttf",
                   "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"})
      if (FileExists(p)) {
        font = LoadFontEx(p, 48, nullptr, 0);
        SetTextureFilter(font.texture, TEXTURE_FILTER_BILINEAR);
        break;
      }
    SetExitKey(KEY_NULL);
    mono = font;
    for (auto p :
         {"/System/Library/Fonts/Monaco.ttf", "C:/Windows/Fonts/consola.ttf",
          "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"})
      if (FileExists(p)) {
        mono = LoadFontEx(p, 48, nullptr, 0);
        SetTextureFilter(mono.texture, TEXTURE_FILTER_BILINEAR);
        break;
      }
#ifdef __APPLE__
    installGestures();
#endif
    double activeUntil = 0;
    double poll = 0;
    int frame = 0;
    string pending;
    while (!WindowShouldClose()) {
      if (GetTime() >= poll || !pending.empty()) {
        sync(pending);
        pending = "";
        poll = GetTime() + 0.2;
      }
      string keys;
      for (int k; (k = GetCharPressed());)
        if (k >= 32 && k < 127)
          keys += (char)k;
      if (IsKeyPressed(KEY_BACKSPACE) || IsKeyPressedRepeat(KEY_BACKSPACE))
        keys += "\b";
      if (IsKeyPressed(KEY_ENTER))
        keys += "\n";
      if (IsKeyPressed(KEY_ESCAPE))
        keys += '\x1b';
      if (IsKeyPressed(KEY_TAB))
        keys += '\t';
      if (IsKeyPressed(KEY_UP))
        keys += '\x01';
      if (IsKeyPressed(KEY_DOWN))
        keys += '\x02';
      if (IsKeyPressed(KEY_LEFT))
        keys += '\x05';
      if (IsKeyPressed(KEY_RIGHT))
        keys += '\x06';
      double horizontal = 0, vertical = 0, pinch = 0;
#ifdef __APPLE__
      readGestures(&horizontal, &vertical, &pinch);
#else
      const auto delta = GetMouseWheelMoveV();
      if (IsKeyDown(KEY_LEFT_CONTROL) || IsKeyDown(KEY_RIGHT_CONTROL))
        pinch = delta.y * .12;
      else {
        horizontal = delta.x * 36;
        vertical = delta.y * 36;
      }
#endif
      if (horizontal || vertical || pinch)
        activeUntil = GetTime() + .2;
      auto wheel = vertical;
      if (wheel > 0 || IsKeyPressed(KEY_PAGE_UP))
        keys += '\x03';
      if (wheel < 0 || IsKeyPressed(KEY_PAGE_DOWN))
        keys += '\x04';
      if (IsKeyDown(KEY_LEFT_CONTROL) && IsKeyPressed(KEY_Z))
        keys = "\x1a";
      if ((IsKeyDown(KEY_LEFT_SUPER) || IsKeyDown(KEY_LEFT_CONTROL)) &&
          IsKeyPressed(KEY_V)) {
        const char *clip = GetClipboardText();
        keys.clear();
        if (clip)
          for (int i = 0; i < 128 && clip[i] && clip[i] != '\n'; i++)
            if (clip[i] >= 32 && clip[i] < 127)
              keys += clip[i];
      }
      if ((IsKeyDown(KEY_LEFT_SUPER) || IsKeyDown(KEY_LEFT_CONTROL)) &&
          IsKeyPressed(KEY_A))
        keys = "\x07";
      string input = TextFormat(
          "%d %d %d %d %d %d %.4f %d %.6f %.6f %.7f ", GetScreenWidth(),
          GetScreenHeight(), GetMouseX(), GetMouseY(), IsMouseButtonPressed(0),
          IsMouseButtonDown(0), GetTime(),
          IsKeyDown(KEY_LEFT_SHIFT) || IsKeyDown(KEY_RIGHT_SHIFT), horizontal,
          vertical, pinch);
      BeginDrawing();
      ClearBackground(GetColor(0x21131dff));
      pending = call("frame", input + keys);
      EndDrawing();
      SetTargetFPS(GetTime() < activeUntil || IsMouseButtonDown(0) ||
                           IsKeyDown(KEY_BACKSPACE)
                       ? 60
                   : IsWindowFocused() ? 30
                                       : 8);
      if (argc > 1 && string(argv[1]) == "--smoke" && ++frame == 65) {
        TakeScreenshot("preview.png");
        break;
      }
    }
#ifdef __APPLE__
    removeGestures();
#endif
    CloseWindow();
  }
  JS_FreeContext(ctx);
  JS_FreeRuntime(rt);
  return 0;
} catch (const exception &e) {
  cerr << e.what() << endl;
  return 1;
}
