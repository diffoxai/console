// The theme a person chose in the console, applied before first paint: light unless they chose dark, or chose to
// follow their system and the system is dark. The key and its values are the ones src/app/theme.ts writes.
// A FILE OF ITS OWN, not a script written into the page: the server then allows scripts from the console's own
// files and nothing else, and a script somebody managed to write into a page does not run.
try {
  var chosen = localStorage.getItem("diffox-theme");
  if (chosen === "dark" || (chosen === "system" && matchMedia("(prefers-color-scheme: dark)").matches)) {
    document.documentElement.dataset.theme = "dark";
  }
} catch {
  // no storage, or a browser that cannot say what its system shows: the page is light
}
