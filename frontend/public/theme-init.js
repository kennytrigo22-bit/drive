// Applied synchronously, before paint, to avoid a flash of the wrong theme
// while the module script loads. Kept as an external file (not inline) so it
// is allowed by the app's Content-Security-Policy (script-src 'self').
(function () {
  var stored = localStorage.getItem("ed_theme");
  var dark = stored === "dark" || (stored !== "light" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  if (dark) document.documentElement.classList.add("dark");
})();
