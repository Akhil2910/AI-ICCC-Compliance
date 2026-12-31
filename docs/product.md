# What the app must do, and why

The wishes and decisions of NIUM behind the code. Where a point says **our proposal**, NIUM has seen it in the working version but has not decided it formally.

## Purpose

NIUM oversees Brihaspati Technologies, who build the AI-ICCC in Khammam for 26 ULBs. NIUM asked for one light place to watch works and compliance together: mostly tick-boxes, photos, comments and stored reports. It was asked to be much lighter than NIUM's tracker for the Warangal drainage project, and completely separate from it.

## What is recorded

| Thing | Ticks | Belongs to |
|---|---|---|
| Smart pole | Foundation laid, Pole erected, Working | A ULB |
| Camera, existing or new | Installed, Connected, Working | A ULB |
| Network line | Laid, Working | A ULB |
| Connection of a ULB | Connected to Khammam | A ULB |
| Application | Built, In use | The project |
| AI function | Built, In use, and a table of yearly results | The project |
| Command centre | Built, Working | The project |
| Compliance check | Yes, Not yet, Not applicable | A ULB or the project |

Every tick and answer has a comment. "Working" is confirmed once and is not live.

**Targets** (Corrigendum 5 of the tender): 200 poles, 9,598 cameras, 26 ULBs, 2 command centres, 18 or more applications, 18 or more AI functions. The list holds 19 AI functions; the target stays 18.

**Poles** start as a suggested place. NIUM (PDMC or administrator) approves the place. Moving an approved pole takes the approval away. The contract gives no split of the 200 poles between ULBs.

**Cameras** carry position, area, type, purpose, comment and whether they exist already. New models need an STQC certificate before payment, so new cameras without a certificate number are counted in check 10.

**AI functions** have one or more measures: a baseline from before the AI, then a value for each year. The app works out the change from the baseline and from the year before. For a unit of `%` it gives the difference in points. A baseline changes only with a reason. These values do not pass the two steps (**our proposal**).

## The 16 checks

The 12 reforms are the same as in NIUM's Warangal project. The checks are specific to this project. The full text is in `data/checks.json`.

| No | Reform | Check in short | Answered |
|---|---|---|---|
| 1 | Minimal public disruption | Opened roads and footpaths are restored | Each ULB |
| 2 | Institutional strengthening | Nodal officer named, staff trained | Each ULB |
| 3 | Inclusive delivery (GEDSI) | Women, older people and persons with disabilities asked; document with pictures | Each ULB |
| 4 | Traffic and safety | Barricades; poles do not block footpath or view | Each ULB |
| 5 | Financial reforms | Milestone certificate or joint verification behind each payment | Project |
| 6 | Financial reforms | Revenue baseline and approved revenue model on record | Project |
| 7 | Labour and safety standards | Safety gear, no child or forced labour, accidents reported in 24 hours | Project |
| 8 | Dig-once approach | Utilities agree, 48 hours' notice, shared trench with spare duct | Each ULB |
| 9 | Technology integration | Poles working, of 200 | Counted |
| 10 | Technology integration | Cameras installed, connected, working, of 9,598 | Counted |
| 11 | Technology integration | ULBs connected and command centres working | Counted |
| 12 | Technology integration | Applications and AI functions in use | Counted |
| 13 | Citizen engagement | 90% of complaints solved in 7 days, urgent ones in 24 hours | Each ULB |
| 14 | Environmental safeguards | Old equipment and debris disposed of, trees protected | Each ULB |
| 15 | Sustainable operation and maintenance | Handover file complete | Each ULB |
| 16 | Future-ready planning | NIUM holds source code, open data, clearance certificate | Project |

`basis` in the file says where a check comes from: a page of the contract, or "Advice". "RFP" is the tender, "C1" to "C5" its corrigenda. Keep the two apart: a contractor can be held to the first, not to the second.

Decided: no check on workers' insurance. No weekly forms. Check 3 needs a document with pictures.

## Approval

```mermaid
stateDiagram-v2
  [*] --> recorded: contractor or administrator saves
  [*] --> checked: PIU saves
  recorded --> checked: PIU passes it
  recorded --> returned: PIU returns it, with a reason
  checked --> approved: PDMC passes it
  checked --> returned: PDMC returns it, with a reason
  returned --> recorded: saved again
  approved --> recorded: value or comment changed
```

If a PIU saves again after a return or an approval, the entry goes to `checked`.

Two steps are decided. The rules around them (proof needed for a "yes", nobody decides on their own entry, the administrator cannot approve, the PIU of Khammam checks project-wide items) are **our proposal**, in use since the first version.

A returned entry does not count as recorded.

## Who may do what

| Action | Contractor | PIU | PIU Khammam | PDMC | Administrator | Viewer |
|---|---|---|---|---|---|---|
| See everything | yes | yes | yes | yes | yes | yes |
| Add and change points, tick, add proof | all ULBs | own ULB | own ULB | no | yes | no |
| Record software and project checks | yes | no | yes | no | yes | no |
| Check (first step) | no | own ULB | own ULB, project | no | no | no |
| Approve (second step) | no | no | no | yes | no | no |
| Approve a pole place | no | no | no | yes | yes | no |
| Add a report | yes | no | yes | yes | yes | no |
| Upload map layers | no | no | no | yes | yes | no |
| Delete points and files, settings | no | no | no | no | yes | no |

The structure PIU and PDMC follows Warangal for now. NIUM will send the final one.

## Map

- 26 ULB boundaries from NIUM's own KML (`data/ulbs.geojson`). They decide which ULB a point belongs to. Khammam and Edulapuram are real neighbours and overlap by about 0.3 sq km; there the first in the file wins.
- The map shows Telangana only.
- Streets from OpenStreetMap, inside the ULB boundaries only, as NIUM asked.
- District and state boundaries come with the app and can be replaced by NIUM.
- Any KML can be uploaded as a layer to look at.
- Google satellite pictures through the official service, with NIUM's own key.
- NIUM will send high-resolution imagery to add.

## Words

Use NIUM's words on screen: Suggested place, Place approved, Foundation laid, Pole erected, Working; Recorded, Waiting for PIU, Waiting for PDMC, Approved, Returned.
