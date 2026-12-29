#import <Cocoa/Cocoa.h>

// GLFW exposes only the last wheel event per frame and no pinch. Collect
// every trackpad delta on the main thread, in Cocoa points.
static double dx, dy, magnification;
static id monitor;

static NSEvent *collect(NSEvent *event) {
  if (!event.window || event.window != NSApp.keyWindow) return event;
  if (event.type == NSEventTypeMagnify) {
    magnification += event.magnification;
  } else {
    double scale = event.hasPreciseScrollingDeltas ? 1 : 36;
    if (event.modifierFlags & (NSEventModifierFlagControl | NSEventModifierFlagCommand)) {
      magnification += scale * event.scrollingDeltaY / 300;
    } else {
      dx += scale * event.scrollingDeltaX;
      dy += scale * event.scrollingDeltaY;
    }
  }
  return event;
}

void installGestures(void) {
  NSEventMask mask = NSEventMaskMagnify | NSEventMaskScrollWheel;
  monitor = [NSEvent addLocalMonitorForEventsMatchingMask:mask
      handler:^NSEvent *(NSEvent *event) { return collect(event); }];
}

void readGestures(double *x, double *y, double *zoom) {
  *x = dx;
  *y = dy;
  *zoom = magnification;
  dx = dy = magnification = 0;
}

void removeGestures(void) { [NSEvent removeMonitor:monitor]; }
