import React from "react";
import { PageShell, ChartFrame, DataTable, BarList, number } from "@kareem/portfolio-ui";

export default function Protocol({ protocol, overview }) {
  const order = ["FD001", "FD002"];
  const { leak, cap, validation } = protocol;

  const capRows = order.flatMap((key) =>
    cap[key].map((row) => ({
      id: `${key}-${row.cap}`,
      subset: key,
      cap: row.cap,
      rmse: row.rmse.toFixed(2),
      nasa: number(Math.round(row.nasa)),
      bias: row.bias.toFixed(2),
    }))
  );

  const validationRows = ["FD001", "FD002", "FD003", "FD004"].map((key) => {
    const subset = overview.subsets[key];
    const best = subset.models.find((model) => model.name === subset.best);
    return {
      id: key,
      subset: key,
      validation: best.validationRmse.toFixed(2),
      test: best.rmse.toFixed(2),
      gap: (best.rmse - best.validationRmse).toFixed(2),
    };
  });

  return (
    <PageShell
      eyebrow="Protocol"
      title="The split decides the number"
      subtitle="Training data is one row per cycle. The task is one prediction per engine. A random split across rows puts cycles from the same engine on both sides of the wall, so the model can recognise a trajectory it has already seen. Holding engines out costs about half the apparent accuracy, and that difference is the honest error bar."
      badge="Leave-engines-out"
    >
      <div className="grid-2">
        {order.map((key) => (
          <ChartFrame key={key} title={`${key}: what the split does to RMSE`}
                      note="Lower is better, so the top bar is the wrong protocol."
                      height="auto">
            <BarList rows={[
              { label: "Random rows", value: leak[key].row_random_split_rmse },
              { label: "Engines held out", value: leak[key].grouped_snapshot_rmse },
            ]} valueFormat={(value) => value.toFixed(2)} />
          </ChartFrame>
        ))}
      </div>

      <section className="section">
        <h2 className="section-title">Validation against test</h2>
        <p className="section-note">
          Validation cuts each training trajectory at a random cycle past 40% of its life and asks for
          the remaining cycles, on engines the model has not seen. The gap to the real test set is the
          honest generalisation cost: FD002 and FD004 run under six operating conditions, and the gap
          there is twice as wide.
        </p>
        <DataTable
          columns={[
            { key: "subset", label: "Subset" },
            { key: "validation", label: "Validation RMSE", align: "right" },
            { key: "test", label: "Test RMSE", align: "right" },
            { key: "gap", label: "Gap", align: "right" },
          ]}
          rows={validationRows}
        />
      </section>

      <section className="section">
        <h2 className="section-title">The cap is a modelling decision</h2>
        <p className="section-note">
          Remaining life is capped at 125 cycles in training: before that point the sensors barely move,
          and asking a model to tell 180 cycles from 200 is asking for noise. The cap is swept rather
          than asserted, and the best cap differs by subset.
        </p>
        <DataTable
          columns={[
            { key: "subset", label: "Subset" },
            { key: "cap", label: "RUL cap", align: "right" },
            { key: "rmse", label: "Test RMSE", align: "right" },
            { key: "nasa", label: "NASA score", align: "right" },
            { key: "bias", label: "Bias (cycles)", align: "right" },
          ]}
          rows={capRows}
        />
      </section>
    </PageShell>
  );
}
