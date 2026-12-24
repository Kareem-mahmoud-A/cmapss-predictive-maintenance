# Decisions

## Dataset and licence

C-MAPSS turbofan, taken from the Zenodo copy licensed CC BY 4.0 rather than the NASA catalogue entry
that states no licence. A public repository needs a licence it can stand on; the citation and hash
manifest keep provenance intact.

## Why a tree model rather than a sequence model

A gradient-boosted model on window features is reproducible in seconds, inspectable, and enough to make
the protocol the subject of the project. A sequence model would raise the ceiling and hide the point:
the difference between a row split and an engine split is larger than the difference between model
families here.

## Why validation cuts trajectories instead of splitting rows

The training set has one row per cycle and the test set asks one question per engine. A row-level
validation measures a different task from the one being reported, and it lets the model see the same
engine on both sides. Truncated-trajectory validation asks the test question using data whose answer is
known.

## Why the RUL cap is swept

The cap is a modelling decision about how much healthy life the model is asked to resolve. Fixing it at
125 without checking would hide that FD002 prefers a different cap for RMSE than for the asymmetric
score.

## Why the decision layer exposes its assumptions

The dataset contains no costs. A single number for the optimal threshold would be an invented fact
dressed as a result. Every parameter is a control, the output is conditional, and the page says so in
the same breath as the number.

## What was deliberately not built

- No survival model, no conformal prediction intervals. Both are defensible next steps; neither is
  needed to make the protocol point, and a half-built interval would be worse than none.
- No live inference. The site is static and reads exported predictions.
- No leaderboard claim. The benchmark is well trodden and the README says where these numbers sit.
