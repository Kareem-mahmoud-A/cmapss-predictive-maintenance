import React, { useMemo, useState } from "react";
import {
  CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { PageShell, ChartFrame, DataTable, BarList, KpiCard, number, axisX, axisY, gridProps } from "@kareem/portfolio-ui";

const MODEL_LABELS = { hist_gbm: "Hist gradient boosting", xgboost: "XGBoost", ridge: "Ridge", mean: "Mean baseline" };

export default function ModelPage({ overview, predictions }) {
  const order = ["FD001", "FD002", "FD003", "FD004"].filter((key) => key in overview.subsets);
  const [subsetKey, setSubsetKey] = useState(order[0]);
  const [modelKey, setModelKey] = useState("hist_gbm");
  const subset = overview.subsets[subsetKey];
  const model = subset.models.find((row) => row.name === modelKey) || subset.models[0];
  const actual = predictions[subsetKey].actual;
  const predicted = predictions[subsetKey].predicted[modelKey];

  // A calibration view rather than a raw scatter: predictions are binned and the
  // mean true remaining life in each bin is plotted against the bin centre. A
  // model that is right lands on the diagonal; a model that over-promises life
  // bends above it, which is the failure mode that matters.
  const calibration = useMemo(() => {
    const edges = [0, 20, 40, 60, 80, 100, 120, 145];
    return edges.slice(0, -1).map((low, index) => {
      const high = edges[index + 1];
      const inBin = predicted
        .map((value, position) => ({ predicted: Math.max(0, value), actual: actual[position] }))
        .filter((point) => point.predicted >= low && point.predicted < high);
      const meanActual = inBin.length
        ? inBin.reduce((sum, point) => sum + point.actual, 0) / inBin.length : null;
      return { bin: `${low}-${high}`, centre: (low + high) / 2, meanActual, n: inBin.length };
    }).filter((row) => row.n > 0);
  }, [actual, predicted]);
  const limit = Math.max(...actual, ...predicted.map((value) => Math.max(0, value))) + 10;

  const bandRows = model.bands.map((band) => ({
    label: band.band,
    value: Math.abs(band.bias),
    share: band.bias,
  }));

  return (
    <PageShell
      eyebrow="Model and errors"
      title="Where the model is wrong, and in which direction"
      subtitle="A single RMSE hides the two things a maintenance team cares about: how often the model promises more life than the engine has, and whether the error grows near the end of life, where the decision is actually made."
      badge={`${subset.testUnits} test engines`}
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
              {subset.models.filter((row) => row.name !== "mean").map((row) => (
                <button key={row.name} type="button" aria-pressed={row.name === modelKey}
                        onClick={() => setModelKey(row.name)}>{MODEL_LABELS[row.name] || row.name}</button>
              ))}
            </div>
          </div>
          <p className="filter-note">{subset.description}</p>
        </div>
      }
    >
      <div className="kpi-grid">
        <KpiCard label="Test RMSE" value={model.rmse.toFixed(2)} hint="Cycles of error, engines held out" />
        <KpiCard label="NASA score" value={number(Math.round(model.nasa))} hint="Asymmetric: late predictions cost more than early ones" />
        <KpiCard label="Late share" value={`${model.lateShare.toFixed(1)}%`} hint="Predictions that promised more life than the engine delivered" />
        <KpiCard label="Worst late" value={`${model.worstLate.toFixed(0)} cycles`} hint="The single most dangerous miss on this subset" />
      </div>

      <section className="section">
        <ChartFrame title={`Calibration, ${subsetKey}`}
                    note="Predictions binned in 20-cycle bands; the line is the mean true remaining life in each bin. On the diagonal the model is unbiased. Above it, the model promised more life than the engine had, which is the expensive direction."
                    height={320}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={calibration} margin={{ top: 6, right: 14, bottom: 6, left: 4 }}>
              <CartesianGrid {...gridProps} />
              <XAxis {...axisX} type="number" dataKey="centre" domain={[0, limit]} />
              <YAxis {...axisY} type="number" domain={[0, limit]} />
              <ReferenceLine segment={[{ x: 0, y: 0 }, { x: limit, y: limit }]} stroke="var(--muted)"
                             strokeDasharray="3 3" />
              <Tooltip contentStyle={{ background: "var(--surface-2)", border: "1px solid var(--hairline-strong)", fontSize: 12 }}
                       labelFormatter={(label) => `Predicted around ${label} cycles`}
                       formatter={(value) => [`${Number(value).toFixed(1)} cycles`, "Mean actual"]} />
              <Line type="monotone" dataKey="meanActual" stroke="var(--accent)" strokeWidth={2}
                    dot={{ r: 3, fill: "var(--accent)" }} />
            </LineChart>
          </ResponsiveContainer>
        </ChartFrame>
      </section>

      <div className="grid-2">
        <ChartFrame title="Absolute bias by true remaining life" note="Bars show the size of the bias in each band; the value is the signed bias, so a negative number means the model under-promises life." height="auto">
          <BarList rows={bandRows} valueFormat={(value) => value.toFixed(1)}
                   shareFormat={(value) => value.toFixed(1)} />
        </ChartFrame>
        <ChartFrame title="All models on this subset" note="Validation is engines held out; test is the published test set." height="auto">
          <DataTable
            columns={[
              { key: "name", label: "Model" },
              { key: "validationRmse", label: "Validation", align: "right" },
              { key: "rmse", label: "Test RMSE", align: "right" },
              { key: "nasa", label: "NASA", align: "right" },
            ]}
            rows={subset.models.map((row) => ({
              id: row.name,
              name: MODEL_LABELS[row.name] || row.name,
              validationRmse: row.validationRmse.toFixed(2),
              rmse: row.rmse.toFixed(2),
              nasa: number(Math.round(row.nasa)),
            }))}
          />
        </ChartFrame>
      </div>
    </PageShell>
  );
}
