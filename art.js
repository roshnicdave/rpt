export function art(pc) {
  const rect = (x, y, w, h, color) =>
    '<rect x="' +
    x +
    '" y="' +
    y +
    '" width="' +
    w +
    '" height="' +
    h +
    '" fill="#' +
    color +
    '"/>';
  const row = (count, fn) =>
    Array.from({ length: count }, (_, i) => fn(i)).join("");
  const r = rect,
    d = "372332",
    shade = "996465",
    edge = "ffcda1",
    face = "eaa883",
    led = "aceda3";
  return (
    '<svg class="art" viewBox="0 0 64 48" shape-rendering="crispEdges">' +
    (pc
      ? r(13, 1, 38, 33, d) +
        r(14, 2, 36, 31, shade) +
        r(14, 2, 34, 29, face) +
        r(15, 2, 32, 2, edge) +
        r(14, 4, 2, 26, edge) +
        r(18, 6, 26, 20, shade) +
        r(19, 7, 24, 18, "251925") +
        r(20, 8, 22, 16, "46303a") +
        row(8, (i) => r(20, 8 + 2 * i, 22, 1, "392633")) +
        row(5, (i) => r(24 + Math.min(i, 4 - i), 13 + i, 2, 1, "ffaf53")) +
        r(30, 18, 6, 1, "ffaf53") +
        r(39, 28, 4, 1, d) +
        r(40, 28, 2, 1, led) +
        r(18, 33, 27, 2, shade) +
        r(11, 35, 41, 6, shade) +
        r(11, 35, 39, 5, face) +
        r(11, 35, 39, 1, edge) +
        r(35, 37, 11, 1, d) +
        r(15, 37, 3, 1, led) +
        r(9, 43, 38, 4, shade) +
        r(10, 42, 36, 4, edge) +
        row(11, (i) => r(12 + i * 3, 43, 2, 1, shade)) +
        r(21, 45, 14, 1, shade) +
        r(50, 43, 6, 4, shade) +
        r(51, 42, 4, 3, edge)
      : r(2, 20, 60, 15, shade) +
        row(8, (i) => r(10 - i, 12 + i, 44 + 2 * i, 1, "f3bb91")) +
        r(2, 20, 60, 1, edge) +
        r(2, 21, 60, 12, face) +
        r(4, 23, 56, 8, d) +
        row(
          8,
          (i) =>
            r(6 + 6 * i, 25, 5, 5, "85545a") +
            r(7 + 6 * i, 25, 3, 4, "21131d") +
            r(7 + 6 * i, 24, 2, 1, i < 2 ? led : "ff9944"),
        ) +
        r(56, 25, 2, 2, led) +
        r(56, 28, 2, 1, edge) +
        row(6, (i) => r(15 + 2 * i, 15, 1, 3, shade)) +
        r(6, 35, 6, 1, d) +
        r(52, 35, 6, 1, d)) +
    "</svg>"
  );
}
