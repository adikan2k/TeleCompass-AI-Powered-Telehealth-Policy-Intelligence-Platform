# The few commands people run most. Each is one line of `python -m telecompass`, so on a machine
# without make (Windows), run the line itself.
#   make evals                 against DATABASE_URL
#   make evals DB=NEON_DATABASE_URL   against the live database

DB ?= DATABASE_URL

.PHONY: evals test

evals:
	uv run python -m telecompass --db $(DB) evals

test:
	uv run --extra dev --extra pipeline pytest -q
