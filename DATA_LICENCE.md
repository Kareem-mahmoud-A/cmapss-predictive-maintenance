# Data licence and provenance

**Dataset:** NASA PCoE turbofan engine degradation simulation (C-MAPSS), four subsets (FD001-FD004).

**Citation:** A. Saxena and K. Goebel (2008). "Turbofan Engine Degradation Simulation Data Set", NASA
Prognostics Data Repository, NASA Ames Research Center, Moffett Field, CA.

**Where this build takes the files from:** the NASA Diagnostics and Prognostics Group copy on Zenodo,
DOI 10.5281/zenodo.15346860, file `6.+Turbofan+Engine+Degradation+Simulation+Data+Set.zip`
(MD5 `a83e8f128c59fc5614a4ca2e42a2e30c`), which states the licence as **Creative Commons Attribution
4.0 International (CC BY 4.0)**.

**Why that copy:** the NASA catalogue entry for the same data
(https://data.nasa.gov/dataset/cmapss-jet-engine-simulated-data) records "License not specified" and
asks users to acknowledge the repository and the donors. A public repository needs a licence it can
stand on, so the build pins the CC BY 4.0 copy, credits both, and records the hash of every raw file
in `data/processed/manifest.json`.

**What that means here:** attribution is required, and it is given in the site footer and in the
README. The derived tables in `data/processed/` and the exported figures in `web/public/data/` are
adaptations of the data and carry the same licence.

**Code:** MIT. See [LICENSE](LICENSE).

## Note on the simulation

C-MAPSS is a simulator, not recorded flight data. The degradation is injected by the Commercial Modular
Aero-Propulsion System Simulation and sensor noise is added synthetically. Any claim made from this data
is a claim about a simulation.
