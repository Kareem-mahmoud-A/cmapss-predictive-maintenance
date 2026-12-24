# Remaining useful life on NASA C-MAPSS

**Live: https://kareem-mahmoud-a.github.io/cmapss-predictive-maintenance/**

Predicting how many cycles a turbofan engine has left, and being honest about what that prediction is
worth. The model is the easy half. The half worth reading is the validation protocol that decides
whether the number means anything, and the stated assumptions behind turning it into a maintenance
decision.

## The question

A fleet operator does not want a sensor reading, they want a decision: which engine comes off the wing
before it fails. C-MAPSS gives run-to-failure trajectories from a simulator, 21 sensors per cycle, and
asks for remaining useful life (RUL). Three questions follow, and only the first is a modelling
question:

1. How accurately can RUL be predicted on engines the model has never seen?
2. Does the reported number survive a change of protocol, or does it depend on a split that lets the
   model memorise an engine?
3. What would acting on the prediction cost, given that the dataset contains no cost at all?

## The data

The NASA PCoE turbofan degradation simulation (C-MAPSS), four subsets, 707 test engines in total.
The NASA catalogue entry states no licence and asks for acknowledgement, so this build is pinned to
the NASA Diagnostics and Prognostics Group copy on Zenodo, which is licensed CC BY 4.0
(DOI 10.5281/zenodo.15346860). Both credits are given in the site footer and in
[DATA_LICENCE.md](DATA_LICENCE.md), and the SHA-256 of every raw file is recorded in
`data/processed/manifest.json`.

## What it finds

| Subset | Conditions | Best model | Test RMSE (cycles) | NASA score |
| --- | --- | --- | ---: | ---: |
| FD001 | one | hist gradient boosting | 16.59 | 485 |
| FD002 | six | hist gradient boosting | 29.17 | 22,446 |
| FD003 | one | XGBoost | 17.45 | 1,100 |
| FD004 | six | XGBoost | 28.68 | 6,947 |

Three findings worth the reader's time:

- **The split decides the number.** A random split across cycles, the default in most quick notebooks,
  reports **9.35** RMSE on FD001. Holding engines out reports **18.62**. The model has not changed;
  the question has. On FD002 the same pair is 13.26 against 21.61.
- **Six operating conditions double the error.** FD002 and FD004 carry the same model family to 28-29
  cycles of error, and the validation-to-test gap there is twice as wide as on the single-condition
  subsets. Regime normalisation helps; it does not solve it.
- **The threshold is a cost assumption, not a model property.** Under the stated defaults the
  cost-minimising threshold sits at 36-39 cycles on the single-condition subsets, and it moves far more
  with the maintenance horizon than with the cost of a failure. On FD001 it does not move with failure
  cost at all, because at that threshold no engine that fails before the next slot is left unreplaced.

What this project does **not** claim: state of the art. Published RMSE on FD001 sits well below these
numbers, usually with sequence models, and those results are not comparable unless the protocol
matches. The claim here is a defensible protocol and an honest error bar.

## The protocol

- **Engines, not rows, are held out.** Validation uses leave-engines-out folds; the test set is
  separate engines by construction.
- **Validation asks the same question as the test set.** Each held-out training trajectory is cut at a
  random cycle past 40% of its life and the model is asked for the remaining cycles, instead of being
  scored on a row-level average that flatters it.
- **The RUL cap is swept, not asserted.** 100, 125 and 150 are compared per subset; 125 wins on
  FD001, and FD002 prefers a higher cap for RMSE but a lower one for the asymmetric score.
- **Both metrics are reported.** RMSE says how far predictions land on average; the NASA/PHM08 score
  penalises a late prediction (promising more life than the engine has) far more than an early one.
  A model can win one and lose the other, and on FD002 one does.

## The decision layer

C-MAPSS contains no cost, no lead time and no maintenance calendar, so anything that turns a prediction
into a schedule is an assumption. The site therefore exposes every parameter as a control the reader
can move: cost of an in-service failure, cost of a planned replacement, cost per cycle of discarded
life, and cycles to the next maintenance slot. The output is stated as *under these assumptions the
threshold sits here*, never as a recommendation to schedule maintenance at a given cycle.

## Reproduce it

```bash
python3 ingest/load.py             # parse the raw text files, verify hashes, write parquet
python3 analysis/run_experiments.py # models, grouped validation, test scores  (~2 min)
python3 analysis/protocol.py       # leak comparison and cap sweep             (~90 s)
python3 analysis/decision_report.py # cost curve under the stated assumptions
python3 analysis/export_json.py    # write web/public/data/*.json
cd web && npm install && npm run build
```

Python 3.10 with pandas, scikit-learn and XGBoost. `make data`, `make results`, `make web` wrap the
same commands.

## What is tested

`pytest` covers the parts that would silently produce a wrong number: the NASA score's asymmetry, the
cost policy's accounting (a false alarm pays the discarded life, a miss pays the failure), that the
best threshold really is the minimum of the curve, that constant sensors are dropped, and that features
at a cycle never look forward.

The causality test is the one worth reading. It builds the same engine twice, once with its full
trajectory and once truncated at cycle 60, and asserts the feature row at cycle 60 is identical. It
failed the first time, and the failure was real: sensor standardisation used statistics from the whole
trajectory, so every feature carried a little information about the future. The fix is that scaling now
takes a reference frame, and the test passes because the property holds rather than because the
assertion was relaxed. A leak like that does not show up in a score, which is why it is a test.

## Layout

```
ingest/        raw text to tidy parquet, with a hash manifest
cmapss/        features, models, evaluation metrics, decision policy
analysis/      experiment runner, protocol checks, decision report, JSON export
web/           React site, five pages, consumes @kareem/portfolio-ui
docs/          decisions and the data notes
```

The interface is built on [portfolio-ui](https://github.com/Kareem-mahmoud-A/portfolio-ui), the shared
design system used by the Olist commerce analytics project: same tokens, same chart frame, same KPI
card, same bar list. Version pinned in `web/package.json`.

## Licence

Code: MIT. Data: CC BY 4.0 (Zenodo copy of the NASA PCoE turbofan set). See [DATA_LICENCE.md](DATA_LICENCE.md).
