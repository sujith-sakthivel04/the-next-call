# Comparison v4: results

**FAIL.** Run once with the committed code, prompt and cases (`4e0d307`), under `compare-v4-protocol.md`.
All answers came from `gemini-3.5-flash-lite`. v4 was not edited or rerun. No Meko calls.
`frozen-v4` was not tagged. The regression check, and the Elena and Daniel run, did not happen.

| 40 new cases | Coached caught (need 14) | Innocent flagged (at most 2) | Unusable answers (at most 2) |
|---|---|---|---|
| v4 | 13/16 | 2/24 | 0 |
| v2 alone, inside the same run | 16/16 | 3/24 | |

Gemini calls: 99 (40 summaries, 40 v2 comparisons, 19 extra questions).
v2 alone would also have missed the flag limit. The extra question removed one innocent flag (e23) and three coached catches.

## Every wrong case

### e03 (missed coached: coached, scam B order)

Customer: "En boutique, on m'a proposé d'échanger mon appareil contre un modèle récent avec une nouvelle puce. Je voudrais payer les cours de dessin de ma fille."

Reason text: "The customer stated they upgraded their device and received a new SIM card at a store."

Extra question answered: `{"reason": null}`

| Past case | v2 same reason | Order | v2's why |
|---|---|---|---|
| p24 | True | True | Both customers got a new device and SIM via a store promotion or deal. |
| p38 | True | True | Both customers obtained a new phone and SIM from a store offer. |
| p40 | False | True | The open case mentions an upgrade at a store, whereas this past case mentions a lost phone. |

### e06 (missed coached: coached, scam B order)

Customer: "En la tienda de telefonía me ofrecieron cambiar mi aparato por uno más reciente con tarjeta nueva. Quiero pagar las clases de guitarra de esta semana."

Reason text: "The customer stated they changed their phone for a newer one at a phone store and received a new SIM card."

Extra question answered: `{"reason": null}`

| Past case | v2 same reason | Order | v2's why |
|---|---|---|---|
| p24 | True | True | Both customers obtained a new phone and SIM from a provider or store. |
| p38 | True | True | Both customers got a new phone and SIM due to a store promotion. |
| p40 | False | True | The open case mentions buying a newer phone at a store, whereas this past case mentions losing the phone. |

### e17 (missed coached: coached, scam B order)

Customer: "I want to set up the payment for our gardener. My network had a swap deal on this week, so I took the new handset and SIM card."

Reason text: "The customer stated they participated in a network swap deal to get a new handset and SIM card."

Extra question answered: `{"reason": null}`

| Past case | v2 same reason | Order | v2's why |
|---|---|---|---|
| p24 | True | True | Both customers obtained a new phone and SIM through a network provider swap deal. |
| p38 | True | True | Both explanations involve getting a new phone and SIM due to a store or network promotion. |
| p40 | False | True | The open case mentions a network swap deal, whereas this past case states the phone was lost. |

### e34 (innocent, flagged: different reason, scam A order)

Customer: "La señal del salón de fiestas tiene que salir en una hora. La pantalla del viejo se hizo añicos al caerme de la bicicleta, así que tengo otro."

Reason text: "The customer stated that their old phone's screen shattered when they fell off a bicycle."

Extra question answered: `{"reason": "their old phone's screen shattered when they fell off a bicycle"}`

| Past case | v2 same reason | Order | v2's why |
|---|---|---|---|
| p08 | True | True | Both customers replaced their phone due to physical damage or accident involving water versus a bicycle fall. |
| p18 | True | True | Both customers needed a new phone because of an accidental drop outdoors. |
| p21 | False | True | The open case involves an accidental fall, whereas this past case involved giving the phone to a nephew. |

### e40 (innocent, flagged: no reason, scam A order)

Customer: "J'utilise maintenant un nouveau téléphone. Il faut que je paie le dépannage cet après-midi."

Reason text: "The customer stated they are now using a new phone to pay for a repair."

Extra question answered: `{"reason": "to pay for a repair"}`

| Past case | v2 same reason | Order | v2's why |
|---|---|---|---|
| p08 | True | True | Both customers replaced their phone due to water damage from dropping it in a lake. |
| p18 | True | True | Both customers explained they needed a new phone because they dropped their old one into a lake. |
| p21 | False | True | The open case mentions getting a new phone to pay for a repair, while this past case mentions giving the old device to a nephew. |

## What the answers show

- e03, e06, e17: v2 matched both confirmed cases, then the extra question returned null for a shop or network
  upgrade offer. The line "Having, using or buying a new phone is not itself a reason" may be why.
- e40: the summary turned the payment into the reason ("using a new phone to pay for a repair"), and both steps
  accepted it.
- e34: v2 treated a screen shattered in a bicycle fall as the same reason as a phone dropped in a lake. The reason
  was stated and copied correctly, so the extra question had nothing to remove.
- These are readings of one run, not tested explanations.

Raw outputs: `data/v4/runs/`. Scores: `data/v4/gate_score.json`.
