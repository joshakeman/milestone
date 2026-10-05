# Training program format

CAMPAIGN HQ imports a whole training program from one JSON file on **Training → Programs**. Each workout is placed on a date from its week number and weekday, then appears on HQ and in the training schedule with its targets prefilled when recorded.

This document is written so any AI assistant can produce a valid file. Give it this page and describe the program you want.

## Shape

```json
{
  "format": "campaign-hq-program",
  "version": 1,
  "name": "Strength base, Oct–Dec",
  "description": "Optional overview shown on the Programs page.",
  "start_date": "2026-01-12",
  "workouts": [
    {
      "week": 1,
      "day": "mon",
      "kind": "lift",
      "title": "Upper A",
      "exercises": [
        {
          "name": "Bench press",
          "sets": 3,
          "reps": 5,
          "weight_lb": 155,
          "note": "RPE 7"
        }
      ],
      "notes": "Optional free text."
    },
    {
      "week": 1,
      "day": "tue",
      "kind": "run",
      "title": "Easy run",
      "run": { "type": "easy", "distance_miles": 3, "pace": "11:00" }
    }
  ]
}
```

A full example is served at `/program-example.json`.

## Fields

| Field         | Required | Rules                                                                                        |
| ------------- | -------- | -------------------------------------------------------------------------------------------- |
| `format`      | yes      | Always `"campaign-hq-program"`.                                                              |
| `version`     | yes      | Always `1`.                                                                                  |
| `name`        | yes      | Up to 200 characters.                                                                        |
| `description` | no       | Up to 5,000 characters.                                                                      |
| `start_date`  | no       | `YYYY-MM-DD`. Week 1 begins on the Monday of this date's week. Defaults to the current week. |
| `workouts`    | yes      | 1 to 1,500 workouts, in any order.                                                           |

Each workout:

| Field                          | Required          | Rules                                                                                                                                                                                                                                                                                                                                                           |
| ------------------------------ | ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `week`                         | yes               | Whole number, 1–104. Week 1 is the start week.                                                                                                                                                                                                                                                                                                                  |
| `day`                          | yes               | `mon`, `tue`, `wed`, `thu`, `fri`, `sat`, `sun` (full names also work).                                                                                                                                                                                                                                                                                         |
| `kind`                         | yes               | `lift`, `run` or `recovery`.                                                                                                                                                                                                                                                                                                                                    |
| `title`                        | yes               | Up to 100 characters.                                                                                                                                                                                                                                                                                                                                           |
| `exercises`                    | no                | Lifting targets, each `{ name, sets, reps, weight_lb?, note? }`. `sets` 1–30 and `reps` 0–100 are whole numbers. `weight_lb` is pounds, `0` means bodyweight, omit it if unspecified. `note` (up to 200 characters) holds RPE, tempo, rest or "AMRAP". Use separate entries for different weights or rep schemes, e.g. a top set and back-off sets.             |
| `exercises[].lift` + `percent` | no                | Instead of `weight_lb`, give `lift` (`bench`, `ohp`, `squat`, `deadlift`) and `percent` (20–110) of that lift's current max. The weight is worked out when the workout is shown, rounded to 5 lb, from the latest benchmark on the Strength page (or the plan estimate). Recording a new max updates every future workout. Prefer this for the four main lifts. |
| `run`                          | for `kind: "run"` | `{ type, distance_miles?, minutes?, pace? }`. `type` is `easy`, `long`, `tempo`, `interval`, `race` or `other`. Give `distance_miles` or `minutes` (or both). `pace` is per mile, `"m:ss"`. Describe intervals in `notes`.                                                                                                                                      |
| `notes`                        | no                | Up to 1,500 characters. Shown with the workout.                                                                                                                                                                                                                                                                                                                 |

Several workouts may share a day; they keep file order.

## Campaign context for program design

- Campaign runs January 5, 2026 to October 4, 2026 (39 weeks). Workouts after October 4 import with a warning.
- Goals: bench 135 → 185 lb, overhead press 85 → 115, squat 185 → 275, deadlift 225 → 315 (starting numbers are estimates). Weight 200 → 180 lb. Run 500 miles, a sub-25:00 5K. Easy pace is about 10:30/mi.
- Use `lift` + `percent` for the four main lifts so the program follows updated maxes; use `weight_lb` or no weight for accessories. Include deloads and test weeks as ordinary workouts, and tell the user to record new maxes on the Strength page in test weeks.
- Home gym: power rack, barbell, free weights. Lifting 3 days a week; running 3–4 days a week.
- Lifting and running can be separate programs imported side by side.

## Behaviour

- **Preview** validates the file and lists every problem with its workout number. Nothing is saved until **Import program**.
- Importing never changes another program.
- **End program** removes that program's workouts from today onward. Past workouts and recorded sessions stay.
- To revise a program, end it and import the new version; set `start_date` and week numbers so the new file picks up where you are.
