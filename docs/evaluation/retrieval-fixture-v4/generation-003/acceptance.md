# Acceptance: retrieval fixture v4, generation 003

Generations 001 and 002 were rejected (see their `review.md` and `validator.txt`). Generation 003 is the first generation that passed both acceptance checks, so it is the scored fixture.

1. Label review: a fresh Claude session accepted it with two label corrections, both kind changes and no change to relevant, meets, due, repeats or checks ([review.md](review.md)).
2. `node scripts/retrieval-arms/validate-round2.cjs` on the reviewed file exited 0 with no failures:

```json
{
  "triggers": 17,
  "nearMisses": 26,
  "negatives": 2,
  "paraphrases": 15,
  "hash": "40e1743e5a640487c3f27a092a234ba4ebfeddd1de1b5195cbe491b7ae9d5c67",
  "checkedConditions": 13
}
```

- Accepted fixture: `tests/fixtures/revisit-replay/fixture-v4.json`, the reviewed file committed unchanged (byte-identical by `cmp`). The separate reviewed copy was removed to keep one copy; `raw.txt` keeps the original.
- Approved SHA-256 (replay content hash): `40e1743e5a640487c3f27a092a234ba4ebfeddd1de1b5195cbe491b7ae9d5c67`.
- Round 2 freeze commit: `589801e`, the commit that added `scripts/retrieval-arms/freeze-round2.json`. The fixture commit descends from it.
- The session that built arm C+F handled every generation and this fixture without opening them; it saw only token counts, validator output and reviewer verdicts with IDs.
