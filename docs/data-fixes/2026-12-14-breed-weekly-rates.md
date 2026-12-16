# Breed laying rates: weekly values stored as daily, December 14, 2026

The old breed form asked for "Average Weekly Production" and stored the number as-is. The redesign reads
`flocknerd_Breed.averageProduction` as eggs per bird per day, so every old value was 7 times too high.

Every row with `averageProduction > 1` was divided by 7 on December 14, 2026, with Josh's approval. More than one egg per bird
per day isn't possible, and the new forms cap input at 366 eggs a year (1.0 a day), so no correct value was affected.

## Before (22 rows; deleted ones included so restoring a breed doesn't bring back a wrong rate)

| id | breed | count | before | deleted |
|---|---|---|---|---|
| b5g3suikk2p65abcxeac7aw1 | LH | 5 | 4 | no |
| beg7806msq7j584rnvs9ga94 | TB | 4 | 3 | no |
| cl6l76wcu0115u2pebgq0v11m | Barred Rock | 1 | 4.5 | yes |
| cl6l76wcv0117u2pep97pltnk | Rhode Island Red | 2 | 4.5 | yes |
| cl6l79e5w0217u2peaqu24st0 | Austrolarp | 1 | 4.5 | yes |
| cl6l79e5x0220u2peqct9iqdz | Leghorn | 1 | 4.5 | yes |
| cl6l79e5x0222u2petfntju8t | Ameracauna | 0 | 4.5 | yes |
| cl77wpaas0897y0pevoenrb86 | Cinnamon Queen | 10 | 4.5 | no |
| cl780gu8i013509mnc8zatcw7 | Cinnamon Queen | 10 | 4.5 | no |
| cl7hrb5oe176548pe2jl4tzr8 | Cinnamon Queen | 1 | 4.5 | yes |
| clf1xoezb0004pewc16wlpj9w | Barred Rock | 1 | 4.5 | yes |
| clh6ueo990004l6086pd5kh31 | Assorted Bantams | 2 | 4 | no |
| clj60d77k0001mg0ftxpzvyef | Brown Sexlink | 1 | 4.5 | no |
| clj639exx0001x9bowwzwzud3 | Test | 1 | 4.5 | yes |
| huja40ej89c5qn154fdtw34l | (blank) | 20 | 4.5 | no |
| iprt6h2ebkcxxc4y9o07t4mc | H | 3 | 2 | no |
| k8q87ls2mggffiw3nka11hjp | Easter Egger | 1 | 4.5 | yes |
| pnoe7eho4dim29sll0ugrn5r | T | 3 | 2 | no |
| qgig6nducya2n0t6o85y0c7i | RIR | 6 | 4.5 | no |
| ta8uv6dhhtivnuizb979lk22 | RIR | 6 | 4.5 | no |
| tkctmcqkl2lms1pazvh77tzb | Aracauna | 1 | 4.5 | yes |
| tyl318hb8yaeyyalv1bkguse | LH | 5 | 4 | no |

Undo: `update "flocknerd_Breed" set "averageProduction" = "averageProduction" * 7 where id in (<ids above>)`.
