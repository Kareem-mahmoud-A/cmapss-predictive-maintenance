import React, { useMemo, useState } from "react";
import {
  CartesianGrid, Line, LineChart, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { PageShell, ChartFrame, DataTable, KpiCard, number, money, axisX, axisY, gridProps } from "@kareem/portfolio-ui";

const DEFAULTS = { cFail: 100, cPlan: 12, cDiscard: 0.35, horizon: 30 };

function costCurve(actual, predicted, assumptions) {
  const rows = [];
  for (let tau = 0; tau <= 150; tau += 1) {
    let total = 0;
    let replaced = 0;
    let falseAlarms = 0;
    let missed = 0;
    for (let index = 0; index < actual.length; index += 1) {
      const truth = actual[index];
      const prediction = predicted[index];
      const replace = prediction <= tau;
      if (replace) {
        replaced += 1;
        if (truth > tau) falseAlarms += 1;
        total += assumptions.cPlan + assumptions.cDiscard * Math.max(truth, 0);
      } else {
        if (truth <= tau) missed += 1;
        total += truth <= assumptions.horizon ? assumptions.cFail : assumptions.cPlan;
      }
    }
    rows.push({
      tau,
      cost: total / actual.length,
      replaceShare: (100 * replaced) / actual.length,
      falseAlarms,
      missed,
    });
  }
  return rows;
}

export default function Decision({ overview, predictions, decision }) {
  const order = ["FD001", "FD002", "FD003", "FD004"].filter((key) => key in overview.subsets);
  const [subsetKey, setSubsetKey] = useState(order[0]);
  const [modelKey, setModelKey] = useState("hist_gbm");
  const [assumptions, setAssumptions] = useState(DEFAULTS);
  const subset = overview.subsets[subsetKey];
  const actual = predictions[subsetKey].actual;
  const predicted = predictions[subsetKey].predicted[modelKey] || predictions[subsetKey].predicted[subset.best];

  const curve = useMemo(() => costCurve(actual, predicted, assumptions), [actual, predicted, assumptions]);
  const best = useMemo(() => curve.reduce((low, row) => (row.cost < low.cost ? row : low), curve[0]), [curve]);
  const none = curve[0];
  const exported = decision.subsets[subsetKey]?.[modelKey]?.best;

  const update = (key) => (event) => setAssumptions({ ...assumptions, [key]: Number(event.target.value) });

  // What actually moves the threshold: the same policy re-run with one
  // assumption changed at a time, from the values the reader has set.
  const scenarios = useMemo(() => {
    const runs = [
      { id: "as-set", label: "As set above", assumptions },
      { id: "fail2", label: "Failure cost ×2", assumptions: { ...assumptions, cFail: 2 * assumptions.cFail } },
      { id: "fail10", label: "Failure cost ×10", assumptions: { ...assumptions, cFail: 10 * assumptions.cFail } },
      { id: "short", label: "Next slot in 15 cycles", assumptions: { ...assumptions, horizon: 15 } },
      { id: "long", label: "Next slot in 60 cycles", assumptions: { ...assumptions, horizon: 60 } },
    ];
    return runs.map((run) => {
      const rows = costCurve(actual, predicted, run.assumptions);
      const low = rows.reduce((bestRow, row) => (row.cost < bestRow.cost ? row : bestRow), rows[0]);
      return { ...run, tau: low.tau, replaceShare: low.replaceShare, cost: low.cost, missed: low.missed };
    });
  }, [actual, predicted, assumptions]);

  return (
    <PageShell
      eyebrow="Decision"
      title="A threshold, under assumptions you can move"
      subtitle="C-MAPSS has no cost, no lead time and no maintenance calendar. Anything that turns a prediction into a schedule therefore rests on assumptions, and the honest thing is to show them as controls rather than bury them in a paragraph."
      badge={`${subset.testUnits} engines`}
      filters={
        <div className="control-row">
          <div className="field">
            <label>Subset</label>
            <div className="segmented">
              {order.map((key) => (
                <button key={key} type="button" aria-pressed={key === subsetKey}
                        onClick={() => setSubsetKey(key)}>{key}</button>
              ))}
            </div>
          </div>
          <div className="field">
            <label>Model</label>
            <div className="segmented">
              {["hist_gbm", "xgboost"].map((key) => (
                <button key={key} type="button" aria-pressed={key === modelKey}
                        onClick={() => setModelKey(key)}>{key === "hist_gbm" ? "Hist GBM" : "XGBoost"}</button>
              ))}
            </div>
          </div>
        </div>
      }
    >
      <div className="control-row" style={{ borderBottom: 0, paddingBottom: 0, marginBottom: 0 }}>
        <div className="slider">
          <label htmlFor="cFail">Cost of an in-service failure</label>
          <input id="cFail" type="range" min="20" max="400" step="5" value={assumptions.cFail} onChange={update("cFail")} />
          <output>{money(assumptions.cFail)} · assumed</output>
        </div>
        <div className="slider">
          <label htmlFor="cPlan">Cost of a planned replacement</label>
          <input id="cPlan" type="range" min="2" max="60" step="1" value={assumptions.cPlan} onChange={update("cPlan")} />
          <output>{money(assumptions.cPlan)} · assumed</output>
        </div>
        <div className="slider">
          <label htmlFor="cDiscard">Cost per cycle of life discarded</label>
          <input id="cDiscard" type="range" min="0" max="2" step="0.05" value={assumptions.cDiscard} onChange={update("cDiscard")} />
          <output>{money(assumptions.cDiscard)} · assumed</output>
        </div>
        <div className="slider">
          <label htmlFor="horizon">Cycles to the next maintenance slot</label>
          <input id="horizon" type="range" min="5" max="90" step="1" value={assumptions.horizon} onChange={update("horizon")} />
          <output>{assumptions.horizon} cycles · assumed</output>
        </div>
      </div>

      <p className="assumption-note">
        Policy: at the last observed cycle, replace the engine if the predicted remaining life is at or
        below the threshold. A replacement now costs the planned replacement plus the life it throws
        away. Skipping an engine that fails before the next maintenance slot costs a failure; skipping
        one that lasts until the slot costs a planned replacement anyway. Nothing on this page is a
        measurement: the four numbers above are assumptions, and the curve below is what they imply.
      </p>

      <div className="kpi-grid">
        <KpiCard label="Threshold at lowest cost" value={`${best.tau} cycles`} hint="Under the assumptions currently set" />
        <KpiCard label="Cost per engine" value={money(best.cost)} hint="At that threshold" />
        <KpiCard label="Replaced now" value={`${best.replaceShare.toFixed(0)}%`} hint="Share of the fleet the rule would take out of service" />
        <KpiCard label="False alarms / missed" value={`${best.falseAlarms} / ${best.missed}`}
                 hint="Engines replaced too early, and engines that fail after being left alone" />
      </div>

      <section className="section">
        <ChartFrame title={`Cost per engine against the threshold, ${subsetKey}`}
                    note="Every engine costs at least one replacement, so the curve starts flat and rises once false alarms start discarding healthy life. The marker is the lowest point under the current assumptions."
                    height={320}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={curve} margin={{ top: 6, right: 14, bottom: 6, left: 4 }}>
              <CartesianGrid {...gridProps} />
              <XAxis {...axisX} dataKey="tau" type="number" domain={[0, 150]} />
              <YAxis {...axisY} type="number" domain={["auto", "auto"]} tickFormatter={(value) => value.toFixed(0)} />
              <Tooltip contentStyle={{ background: "var(--surface-2)", border: "1px solid var(--hairline-strong)", fontSize: 12 }}
                       formatter={(value) => money(value)} labelFormatter={(label) => `Threshold ${label} cycles`} />
              <Line type="monotone" dataKey="cost" stroke="var(--accent)" strokeWidth={2} dot={false} />
              <ReferenceDot x={best.tau} y={best.cost} r={4} fill="var(--accent-strong)" stroke="var(--surface)" />
            </LineChart>
          </ResponsiveContainer>
        </ChartFrame>
      </section>

      <div className="grid-2">
        <ChartFrame title="What moves the threshold"
                    note="One assumption changed at a time, everything else as you set it. On FD001 the failure cost barely matters, because with these predictions no engine that fails before the next slot is left unreplaced; the horizon moves it far more. On FD002 the failure cost does move it."
                    height="auto">
          <DataTable
            columns={[
              { key: "label", label: "Scenario" },
              { key: "tau", label: "Threshold", align: "right" },
              { key: "replace", label: "Replaced", align: "right" },
              { key: "missed", label: "Missed", align: "right" },
            ]}
            rows={scenarios.map((row) => ({
              id: row.id,
              label: row.label,
              tau: `${row.tau} cycles`,
              replace: `${row.replaceShare.toFixed(0)}%`,
              missed: row.missed,
            }))}
          />
        </ChartFrame>
        <ChartFrame title="What the exported default says" note="The same policy run in Python with the assumptions written in cmapss/decision.py, as a check that the browser and the report agree." height="auto">
          <DataTable
            columns={[
              { key: "item", label: "Run" },
              { key: "tau", label: "Threshold", align: "right" },
              { key: "cost", label: "Cost / engine", align: "right" },
            ]}
            rows={exported ? [
              { id: "exported", item: "Python, default assumptions", tau: `${exported.tau} cycles`, cost: money(exported.cost_per_engine) },
              { id: "browser", item: "This page, current sliders", tau: `${best.tau} cycles`, cost: money(best.cost) },
              { id: "none", item: "Replace nothing", tau: "—", cost: money(none.cost) },
            ] : []}
          />
        </ChartFrame>
      </div>
    </PageShell>
  );
}
