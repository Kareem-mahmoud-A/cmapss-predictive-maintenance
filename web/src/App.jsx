import React, { useEffect, useState } from "react";

import Overview from "./pages/Overview.jsx";
import Protocol from "./pages/Protocol.jsx";
import ModelPage from "./pages/ModelPage.jsx";
import Decision from "./pages/Decision.jsx";
import DataLimits from "./pages/DataLimits.jsx";

const ICONS = {
  overview: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/></svg>,
  protocol: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>,
  model: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>,
  decision: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>,
  data: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>,
};

const PAGES = [
  { id: "overview", label: "Fleet overview", component: Overview },
  { id: "protocol", label: "Validation protocol", component: Protocol },
  { id: "model", label: "Model & errors", component: ModelPage },
  { id: "decision", label: "Maintenance decision", component: Decision },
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
  const [theme, setTheme] = useState(() => localStorage.getItem("cmapss-theme-v2") || "dark");

  useEffect(() => {
    const onHash = () => setPageId(readHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    if (readHash() !== pageId) window.history.replaceState(null, "", `#/${pageId}`);
  }, [pageId]);

  useEffect(() => {
    document.documentElement.setAttribute("data-brand", "cmapss");
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("cmapss-theme-v2", theme);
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
          <div className="brand-mark">
            <span style={{width:28,height:28,borderRadius:6,background:"linear-gradient(135deg,#0284c7,#0369a1)",display:"grid",placeItems:"center",color:"#fff",fontSize:11,fontWeight:800,flex:"none"}}>CM</span>
            <span>C-MAPSS RUL</span>
          </div>
          <div className="brand-sub">Turbofan Health Monitor</div>
        </div>
        <div className="nav-eyebrow">Telemetry</div>
        <nav className="nav" aria-label="Sections">
          {PAGES.map((item) => (
            <button key={item.id} type="button" onClick={() => setPageId(item.id)}
                    aria-current={item.id === pageId ? "page" : undefined}>
              {ICONS[item.id]}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-foot">
          <button type="button" className="ghost" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
            {theme === "dark" ? "Switch to Light" : "Switch to Dark"}
          </button>
        </div>
        <div className="sidebar-note">
          NASA C-MAPSS<br />
          Simulated turbofan fleet<br />
          Python · XGBoost · React
        </div>
      </aside>
      {error ? (
        <main className="main"><div className="empty">Could not load the data: {error}</div></main>
      ) : store ? (
        <Component {...store} />
      ) : (
        <main className="main"><div className="empty">Loading the exported telemetry results…</div></main>
      )}
    </div>
  );
}
