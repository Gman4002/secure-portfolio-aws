// Apply the saved theme before first paint to avoid a flash.
// Loaded as a blocking script in <head> (a separate file so the CSP needs no inline scripts).
try {
  var t = localStorage.getItem("theme");
  if (t === "light" || t === "dark") document.documentElement.setAttribute("data-theme", t);
} catch (e) {}
