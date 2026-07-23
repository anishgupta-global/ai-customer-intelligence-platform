"use client";

import { useEffect, useState } from "react";

/** Dark-default with a manual light toggle, matching the portfolio's theme system. */
export function ThemeToggle() {
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  useEffect(() => {
    const saved = (localStorage.getItem("acip-theme") as "dark" | "light") || "dark";
    setTheme(saved);
    document.documentElement.setAttribute("data-theme", saved);
  }, []);

  function toggle() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("acip-theme", next);
  }

  return (
    <button className="theme-toggle" onClick={toggle} aria-label="Toggle color theme">
      <span aria-hidden="true">{theme === "dark" ? "◐" : "◑"}</span>
      {theme === "dark" ? "Dark" : "Light"}
    </button>
  );
}
