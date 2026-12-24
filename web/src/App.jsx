import React, { useEffect, useState } from "react";

import Overview from "./pages/Overview.jsx";
import Protocol from "./pages/Protocol.jsx";
import ModelPage from "./pages/ModelPage.jsx";
import Decision from "./pages/Decision.jsx";
import DataLimits from "./pages/DataLimits.jsx";

const PAGES = [
  { id: "overview", label: "Overview", component: Overview },
  { id: "protocol", label: "Protocol", component: Protocol },
  { id: "model", label: "Model & errors", component: ModelPage },
  { id: "decision", label: "Decision", component: Decision },
  { id: "data", label: "Data & limits", component: DataLimits },
];

const DATA_FILES = ["overview", "predictions", "protocol", "decision"];

export default function App() {
  const readHash = () => {
    const id = window.location.hash.replace(/^#\/?/, "");
    return PAGES.some((page) => page.id === id) ? id : PAGES[0].id;
  };
  const [pageId, setPageId] = useState(readHash);
  const [store, setStore] = useState(null);
  const [error, setError] = useState(null);
  const [theme, setTheme] = useState(() => localStorage.getItem("cmapss-theme") || "light");

  useEffect(() => {
    const onHash = () => setPageId(readHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    if (readHash() !== pageId) window.history.replaceState(null, "", `#/${pageId}`);
  }, [pageId]);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("cmapss-theme", theme);
  }, [theme]);

  useEffect(() => {
    const base = import.meta.env.BASE_URL;
    Promise.all(DATA_FILES.map((name) =>
      fetch(`${base}data/${name}.json`).then((response) => {
        if (!response.ok) throw new Error(`${name}.json (${response.status})`);
        return response.json();
      })
    ))
      .then(([overview, predictions, protocol, decision]) =>
        setStore({ overview, predictions, protocol, decision }))
      .catch((err) => setError(err.message));
  }, []);

  const page = PAGES.find((item) => item.id === pageId);
  const Component = page.component;

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">Kareem Mahmoud</div>
          <div className="brand-sub">Data &amp; AI portfolio</div>
        </div>
        <nav className="nav" aria-label="Sections">
          <div className="nav-eyebrow">Sections</div>
          {PAGES.map((item) => (
            <button key={item.id} type="button" onClick={() => setPageId(item.id)}
                    aria-current={item.id === pageId ? "page" : undefined}>
              {item.label}
            </button>
          ))}
        </nav>
        <div className="sidebar-foot">
          <button type="button" className="ghost" onClick={() => setTheme(theme === "light" ? "dark" : "light")}>
            {theme === "light" ? "Dark mode" : "Light mode"}
          </button>
        </div>
        <div className="sidebar-note">
          NASA C-MAPSS<br />
          Turbofan degradation<br />
          Python · scikit-learn · React
        </div>
      </aside>
      {error ? (
        <main className="main"><div className="empty">Could not load the data: {error}</div></main>
      ) : store ? (
        <Component {...store} />
      ) : (
        <main className="main"><div className="empty">Loading the exported results…</div></main>
      )}
    </div>
  );
}
