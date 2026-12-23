import { useEffect, useState } from "react";

type Choice = "system" | "light" | "dark";

const NEXT: Record<Choice, Choice> = {
  system: "light",
  light: "dark",
  dark: "system",
};

const LABEL: Record<Choice, string> = {
  system: "Auto",
  light: "Light",
  dark: "Dark",
};

function stored(): Choice {
  try {
    const value = localStorage.getItem("theme");
    return value === "light" || value === "dark" ? value : "system";
  } catch {
    return "system";
  }
}

function apply(choice: Choice) {
  const dark =
    choice === "dark" ||
    (choice === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}

/** Cycles system → light → dark. "System" is the default and follows the OS live. */
export function ThemeToggle() {
  // Server render and first client render agree on "system"; the real value is
  // read after hydration so the markup never mismatches.
  const [choice, setChoice] = useState<Choice>("system");

  useEffect(() => setChoice(stored()), []);

  useEffect(() => {
    if (choice !== "system") return;
    const query = matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => apply("system");
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, [choice]);

  function cycle() {
    const next = NEXT[choice];
    try {
      if (next === "system") localStorage.removeItem("theme");
      else localStorage.setItem("theme", next);
    } catch {
      // Storage can be blocked; the choice then lasts for this page only.
    }
    apply(next);
    setChoice(next);
  }

  return (
    <button
      type="button"
      onClick={cycle}
      title="Change theme"
      aria-label={`Theme: ${LABEL[choice]}. Click to change.`}
      className="rounded border border-neutral-700 px-2 py-1 text-xs text-neutral-400 hover:border-neutral-500 hover:text-neutral-200"
    >
      Theme: {LABEL[choice]}
    </button>
  );
}
