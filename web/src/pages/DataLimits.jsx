import React from "react";
import { PageShell, DataTable, number } from "@kareem/portfolio-ui";

export default function DataLimits({ overview }) {
  const { meta, subsets } = overview;
  const order = ["FD001", "FD002", "FD003", "FD004"];

  return (
    <PageShell
      eyebrow="Data and limits"
      title="What the data is, and what it cannot answer"
      subtitle="The C-MAPSS turbofan set is a simulation from 2008 that became the standard benchmark for remaining-life models. Its limits are as well known as its numbers, and they belong on the page rather than in a footnote."
      badge={meta.licence}
      footer={`Citation: ${meta.citation}. Licence ${meta.licence}, DOI ${meta.doi}. File hashes are recorded in data/processed/manifest.json.`}
    >
      <section className="section">
        <h2 className="section-title">The dataset</h2>
        <p className="section-note">
          Each row is one operational cycle of one engine: three operating settings and 21 sensor
          readings. Training trajectories run to failure, so the remaining life at every cycle is known
          by construction. Test trajectories stop at an unknown point, and the true remaining life is
          published separately, one value per engine.
        </p>
        <DataTable
          columns={[
            { key: "subset", label: "Subset" },
            { key: "conditions", label: "Conditions" },
            { key: "faults", label: "Fault modes" },
            { key: "train", label: "Train engines", align: "right" },
            { key: "test", label: "Test engines", align: "right" },
            { key: "rows", label: "Train cycles", align: "right" },
            { key: "sensors", label: "Sensors kept", align: "right" },
          ]}
          rows={order.map((key) => ({
            id: key,
            subset: key,
            conditions: subsets[key].regimes === 1 ? "One" : "Six",
            faults: key === "FD003" || key === "FD004" ? "Two" : "One",
            train: number(subsets[key].trainUnits),
            test: number(subsets[key].testUnits),
            rows: number(subsets[key].trainRows),
            sensors: `${21 - subsets[key].droppedSensors.length} of 21`,
          }))}
        />
      </section>

      <section className="section">
        <h2 className="section-title">What the data cannot answer</h2>
        <ul className="list-tight">
          <li><strong>Cost.</strong> No failure cost, replacement cost, downtime or revenue loss. The
            decision page runs entirely on stated assumptions.</li>
          <li><strong>Time between failures.</strong> No calendar, no flight hours, no maintenance
            history. A cycle is a unit of run time, not a day.</li>
          <li><strong>Real sensor behaviour.</strong> The data is simulated, with sensor noise added by
            the simulator. Real engines drift, get recalibrated, and produce missing readings.</li>
          <li><strong>Fleet context.</strong> Engines are independent. There is no shared maintenance
            crew, no spare-parts constraint, no scheduling.</li>
          <li><strong>Failure mode at prediction time.</strong> FD003 and FD004 contain two failure
            modes, and the dataset does not label which one an engine is heading for. A model can only
            predict how long, not what will break.</li>
          <li><strong>Anything about state of the art.</strong> This benchmark has been worked on since
            2008. Published RMSE on FD001 sits well below what is reported here, usually with sequence
            models, and those numbers are not comparable unless the protocol matches. The claim on this
            site is the protocol, not a leaderboard position.</li>
        </ul>
      </section>

      <section className="section">
        <h2 className="section-title">Licence and provenance</h2>
        <p className="section-note">
          {meta.source}. The NASA catalogue entry for this set states no licence and asks for
          acknowledgement, so this build is pinned to the NASA Diagnostics and Prognostics Group copy on
          Zenodo, which is licensed {meta.licence} (DOI {meta.doi}). Both credits are given, and the
          SHA-256 of every raw file is recorded in <code>data/processed/manifest.json</code>.
        </p>
      </section>
    </PageShell>
  );
}
