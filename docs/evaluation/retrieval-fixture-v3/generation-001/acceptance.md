# Acceptance: retrieval fixture v3, generation 001

Generation 001 is the first generation reviewed, and it passed both acceptance checks, so it is the scored fixture. No other generation exists.

1. Label review: accepted with no label corrections ([review.md](review.md)).
2. `node scripts/retrieval-arms/validate-comparison.cjs docs/evaluation/retrieval-fixture-v3/generation-001/reviewed.json` exited 0, and the same command on the committed fixture gave the same output with no failures:

```json
{
  "triggers": 15,
  "nearMisses": 19,
  "negatives": 2,
  "paraphrases": 12,
  "hash": "4ce8fe7192714429e4b679435ed8057c84266db1b6fbec93195020e39a523660"
}
```

- Accepted fixture: `tests/fixtures/revisit-replay/fixture-v3.json`, the reviewed file committed unchanged (byte-identical by `cmp`).
- Approved SHA-256 (replay content hash): `4ce8fe7192714429e4b679435ed8057c84266db1b6fbec93195020e39a523660`. `raw.txt` and the accepted fixture both have this hash.
- Freeze commit: `76e14f3a333c0b9f327bdf2d842973f1cd5eda8d`, the commit that added `scripts/retrieval-arms/freeze.json`. The fixture commit descends from it.
