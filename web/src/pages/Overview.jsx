import React, { useMemo, useState } from "react";
import {
  PageShell, KpiCard, ChartFrame, DataTable, Alert, ContextStrip, CHART_MARGIN, axisX, axisY, gridProps, number,
} from "@kareem/portfolio-ui";
import {
  Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";

const MODEL_NAMES = {
  hist_gbm: "Hist GBM",
  xgboost: "XGBoost",
  ridge: "Ridge",
  mean: "Mean baseline",
};

const tooltipStyle = {
  background: "var(--surface)",
  border: "1px solid var(--hairline-strong)",
  borderRadius: 8,
  color: "var(--text)",
  fontSize: 12,
};

export default function Overview({ overview, predictions }) {
  const { meta, subsets, headline } = overview;
  const order = ["FD001", "FD002", "FD003", "FD004"].filter((k) => k in subsets);
  const [subsetKey, setSubsetKey] = useState(order[0]);
  const totalTestEngines = order.reduce((sum, key) => sum + subsets[key].testUnits, 0);
  const totalTrainEngines = order.reduce((sum, key) => sum + subsets[key].trainUnits, 0);

  const activeSubset = subsets[subsetKey];
  const activeBest = activeSubset.models.find((m) => m.name === activeSubset.best) || activeSubset.models[0];

  const rulCurve = useMemo(() => {
    const predBlock = predictions?.[subsetKey];
    if (!predBlock) return [];
    const actual = predBlock.actual || [];
    const predicted = predBlock.predicted?.[activeBest.name] || [];
    const paired = actual.map((a, idx) => ({
      engine: idx + 1,
      actual: Number(a.toFixed(1)),
      predicted: Number(Math.max(0, predicted[idx] ?? 0).toFixed(1)),
    }));
    paired.sort((x, y) => x.actual - y.actual);
    return paired.map((row, idx) => ({ ...row, rank: idx + 1 }));
  }, [predictions, subsetKey, activeBest.name]);

  const modelBars = useMemo(() => {
    return order.map((key) => {
      const s = subsets[key];
      const byName = Object.fromEntries(s.models.map((m) => [m.name, Number(m.rmse.toFixed(2))]));
      return {
        subset: key,
        hist_gbm: byName.hist_gbm,
        xgboost: byName.xgboost,
        ridge: byName.ridge,
      };
    });
  }, [subsets, order]);

  const columns = [
    { key: "name", label: "Subset" },
    { key: "conditions", label: "Operating conditions" },
    { key: "units", label: "Train / test engines", align: "right" },
    { key: "best", label: "Best model" },
    { key: "rmse", label: "Test RMSE (cycles)", align: "right" },
    { key: "nasa", label: "NASA score", align: "right" },
  ];
  const rows = order.map((key) => {
    const subset = subsets[key];
    const best = subset.models.find((model) => model.name === subset.best);
    return {
      id: key,
      name: key,
      conditions: subset.regimes === 1 ? "Single regime" : "Six regimes",
      units: `${number(subset.trainUnits)} / ${number(subset.testUnits)}`,
      best: MODEL_NAMES[best.name] || best.name,
      rmse: best.rmse.toFixed(2),
      nasa: number(Math.round(best.nasa)),
    };
  });

  return (
    <PageShell
      eyebrow="NASA C-MAPSS · Aerospace Predictive Maintenance"
      title="How accurately can we predict a turbofan engine's Remaining Useful Life (RUL)?"
      subtitle="Remaining Useful Life (RUL) is the number of flight cycles left before an engine fails. Using 21 simulated sensor channels, this workspace compares models under an honest engine-held-out protocol and translates predictions into maintenance thresholds."
      badge={`${totalTestEngines} test engines · ${subsetKey}`}
      filters={
        <div className="filterbar">
          <div className="field">
            <label>Active Fleet Subset</label>
            <div className="segmented" role="group" aria-label="C-MAPSS subset">
              {order.map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={key === subsetKey}
                  onClick={() => setSubsetKey(key)}
                >
                  {key}
                </button>
              ))}
            </div>
          </div>
          <div className="filter-note">
            Viewing <strong>{subsetKey}</strong> ({activeSubset.regimes === 1 ? "1 operating condition" : "6 operating conditions"}, {number(activeSubset.testUnits)} test engines, best model: <strong>{MODEL_NAMES[activeBest.name] || activeBest.name}</strong> at <strong>{activeBest.rmse.toFixed(2)} cycles RMSE</strong>).
          </div>
        </div>
      }
      footer={`Data: ${meta.source}, ${meta.citation}. Licence ${meta.licence}, DOI ${meta.doi}. Historical benchmark simulation — not live fleet telemetry.`}
    >
      <ContextStrip items={[
        { label: "Data Source & Type", value: "NASA C-MAPSS Turbofan Benchmark (Simulated · Public Domain)" },
        { label: "Fleet Analysed", value: `${number(totalTrainEngines)} train / ${number(totalTestEngines)} held-out test engines` },
        { label: "Target Variable (RUL)", value: "Remaining flight cycles before failure (piece-wise capped at 125)" },
        { label: "Operational Boundary", value: "Historical offline evaluation — not real-time sensor monitoring" },
      ]} />

      <div className="kpi-grid">
        <KpiCard
          label="FD001 Test RMSE"
          value={headline.fd001Rmse.toFixed(2)}
          unit="cycles"
          formula="Root-mean-square error on 100 unseen engines (1 regime)"
        />
        <KpiCard
          label="FD002 Test RMSE"
          value={headline.fd002Rmse.toFixed(2)}
          unit="cycles"
          formula="Same model family across 6 operating regimes (259 engines)"
        />
        <KpiCard
          label="Row-Split Illusion"
          value={headline.leakFd001Row.toFixed(2)}
          unit="cycles"
          formula="Artificially low RMSE when cycles of the same engine leak across split"
        />
        <KpiCard
          label="Held-Out Engines"
          value={number(totalTestEngines)}
          unit="engines"
          formula="One RUL prediction per test engine at its final observed cycle"
        />
      </div>

      <Alert tone="warn" title="Why Validation Protocol Matters More Than Model Choice">
        Splitting rows at random across flight cycles reports an illusionary{" "}
        <strong>{headline.leakFd001Row.toFixed(2)} cycles RMSE</strong> on FD001 because adjacent cycles from the same
        engine sit in both train and test. Holding entire engines out reveals the honest error bar:{" "}
        <strong>{headline.fd001Rmse.toFixed(2)} cycles</strong>.
      </Alert>

      <div className="grid-2">
        <ChartFrame
          title={`How closely do predicted RUL values track actual cycles on ${subsetKey}?`}
          note={`All ${number(activeSubset.testUnits)} held-out test engines sorted from lowest to highest true RUL (${MODEL_NAMES[activeBest.name] || activeBest.name}).`}
          takeaway={`On ${subsetKey}, ${MODEL_NAMES[activeBest.name] || activeBest.name} achieves ${activeBest.rmse.toFixed(2)} cycles RMSE (NASA asymmetric score: ${number(Math.round(activeBest.nasa))}). Over-predicting life near failure (left side) is the costliest error.`}
          height={280}
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={rulCurve} margin={{ ...CHART_MARGIN, left: 6, bottom: 8 }}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="rank" {...axisX} />
              <YAxis {...axisY} unit=" cyc" />
              <Tooltip contentStyle={tooltipStyle} formatter={(v, name) => [`${v} cycles`, name]} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Line isAnimationActive={false} type="monotone" dataKey="actual" name="Actual RUL" stroke="var(--series-1)" strokeWidth={2.2} dot={false} />
              <Line isAnimationActive={false} type="monotone" dataKey="predicted" name="Predicted RUL" stroke="var(--series-2)" strokeWidth={1.6} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </ChartFrame>

        <ChartFrame
          title="How does prediction error change across 1 vs 6 operating regimes?"
          note="Test RMSE (cycles, lower is better) across all four NASA subsets on held-out engines."
          takeaway="Multi-regime subsets (FD002, FD004) exhibit ~1.7× higher RMSE (~29 cycles) than single-regime subsets (~17 cycles) because operating-condition shifts mask degradation."
          height={280}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={modelBars} margin={{ ...CHART_MARGIN, left: 6, bottom: 8 }}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="subset" {...axisX} />
              <YAxis {...axisY} />
              <Tooltip contentStyle={tooltipStyle} formatter={(v, name) => [`${v} cycles RMSE`, name]} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar isAnimationActive={false} dataKey="hist_gbm" name="Hist GBM" fill="var(--series-1)" radius={[3, 3, 0, 0]} />
              <Bar isAnimationActive={false} dataKey="xgboost" name="XGBoost" fill="var(--series-2)" radius={[3, 3, 0, 0]} />
              <Bar isAnimationActive={false} dataKey="ridge" name="Ridge" fill="var(--series-3)" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartFrame>
      </div>

      <section className="section">
        <h2 className="section-title">Subset-by-Subset Evaluation Summary</h2>
        <p className="section-note">
          Every model sees identical sensor features and engine-held-out evaluation. Use the{" "}
          <strong>Maintenance decision</strong> tab to explore how RUL thresholds translate to assumed inspection vs
          failure costs.
        </p>
        <DataTable columns={columns} rows={rows} />
      </section>

      <Alert tone="info" title="Scope & Simulation Limits">
        C-MAPSS data is simulated (cleaner than real airline fleets), RUL is capped at 125 cycles, and no real
        maintenance cost or lead-time table is included. Thresholds on the Decision tab reflect user-stated cost
        assumptions, not a live maintenance schedule.
      </Alert>
    </PageShell>
  );
}
