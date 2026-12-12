// Lets the phone's back gesture / back button close the popup or page on top instead of leaving the app.
// Each open popup or page pushes one history entry; going back closes the most recent one.

const stack = [];
let suppress = 0; // history.back() calls we made ourselves, whose popstate must be ignored
let installed = false;

function install() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  window.addEventListener("popstate", () => {
    if (suppress > 0) { suppress -= 1; return; }
    const close = stack.pop();
    if (close) close();
  });
}

// Registers a layer; returns a function that unregisters it (used when it is closed by a button)
export function pushLayer(onBack) {
  install();
  let timer = setTimeout(() => {
    timer = null;
    window.history.pushState({ betvault: true }, "");
    stack.push(onBack);
  }, 0);
  return () => {
    if (timer !== null) { clearTimeout(timer); return; }
    const i = stack.indexOf(onBack);
    if (i < 0) return; // already closed by the back gesture
    stack.splice(i, 1);
    suppress += 1;
    window.history.back();
  };
}
