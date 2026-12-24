PY ?= python3

.PHONY: data results decision export web test all

data:
	$(PY) ingest/load.py

results:
	$(PY) analysis/run_experiments.py
	$(PY) analysis/protocol.py

decision:
	$(PY) analysis/decision_report.py

export:
	$(PY) analysis/export_json.py

web:
	cd web && npm install && npm run build

test:
	$(PY) -m pytest -q

all: data results decision export web test
