# B4 synthetic extraction - owner review

On December 5, 2026, I (TEMITOPE MUJEEB) reviewed the six persisted values from run d2bddf40-8e69-4956-b81f-fa81cedd7cb1 of the isolated evaluation database by read-only SQL, compared them with the committed answer key (`b409d36`), and found 6 of 6 matching: no differences.

This review was **not** performed through the application's review screen. No database changes were made, and the suggestion remains unaccepted in the application. The data was synthetic.

| Field | Expected | Persisted | UTF-16 span | Result |
| --- | --- | --- | --- | --- |
| Materials | 1850000 | 1850000 | 63-70 | Match |
| Labour | 675000 | 675000 | 79-85 | Match |
| Availability | available | available | 93-101 | Match |
| Delivery | 2080771200000 | 2080771200000 | 112-122 | Match |
| Valid from | 2077488000000 | 2077488000000 | 135-145 | Match |
| Expiry | 2080684800000 | 2080684800000 | 158-168 | Match |

All six grounding claims were accepted. The application owner-review count remained zero. The terminal displayed the naira symbol incorrectly, but the normalized monetary values and source offsets matched.

One controlled synthetic case passed, and the owner confirmed all six values against the answer key.

This review grants no financial authorization.

Signed: TEMITOPE MUJEEB
Date: December 5, 2026
Method: Explicit owner confirmation following read-only SQL review.
