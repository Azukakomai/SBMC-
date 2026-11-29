DapurPresisi App: Flow and UI Spec.

1. Users

| User | Does what |
|---|---|
| Owner / manager | Reviews the plan, checks the savings report, and pays |
| Kitchen lead | Approves or edits tomorrow's quantities and logs end-of-day results |
| Admin / cashier | Enters confirmed orders and sales |

1. Main flow

*Setup (once)*
1. The owner registers the kitchen.
2. They add the menu: dish name, ingredients and recipe, cost per portion, and minimum batch size.
3. They import past sales, production, and leftover data from CSV, or start from zero.

*Daily loop*
1. *Evening:* the admin enters confirmed orders for tomorrow.
2. The system estimates tomorrow's demand per dish. It starts with simple rules: the average of comparable weekdays, plus confirmed orders, plus a buffer. The buffer is set by the owner.
3. It shows a *recommended production quantity*.
4. The kitchen lead *approves or edits* it. Every override is saved.
5. *Next day, end of service:* staff log produced, sold, leftover, and "sold out at what time?".
6. The system updates the *results*: waste, estimated cost avoided, and stockouts.
7. Weekly, the owner sees a summary report.


Confirmed orders + history → Recommendation → Kitchen approves/edits
        → Cook → Log results → Waste & savings report → Better next recommendation

1. Screens (UI to design)

Design it mobile-first, because kitchen staff will use it on a phone. Keep it big-button and minimal-typing.

*1. Login / kitchen select*
- Email or phone login, plus a kitchen name.

*2. Home dashboard*
- Today's status cards: "Plan for tomorrow: pending/approved" and "Today's log: pending/done".
- This week's leftover percentage, estimated cost avoided, and number of stockouts.
- Two big buttons: *Tomorrow's Plan* and *Log Today*.

*3. Menu setup*
- List of dishes. Each has name, cost per portion, minimum batch, and an edit button.
- "Add dish" form: name, recipe/ingredients, cost, batch size.

*4. Confirmed orders*
- Pick a date, choose a dish, enter the quantity, and optionally a customer or note.
- Total confirmed per dish shown at the bottom.

*1. Tomorrow's Plan (the core screen)*
Each dish is one card:


Chicken Rice
Confirmed orders: 30
Estimated extra demand: 20
Buffer: 3
Recommended: 53 portions
Data confidence: Low / Medium / High
[ − ]  [ 53 ]  [ + ]     (edit)
Reason: "Based on the last 4 Fridays"

- The bottom button is *Approve Plan*.
- If the user edits a quantity, ask for an optional reason from a short list: event, rain, promo, other.

*6. End-of-day log*
- One row per dish with four inputs: Produced, Sold, Leftover, and a "Sold out?" toggle with time.
- The Submit button is big. Aim for under 5 minutes per day.
- Show a warning if Sold + Leftover doesn't match Produced.

*7. Results / report*
- Chart: leftover % over time, before vs. after using the app.
- Cards: estimated avoidable cost (Rp), stockout count, and the percentage of days with complete logs.
- Table by dish: which ones are most often overproduced.
- Export the weekly summary as PDF or CSV.

*8. Settings*
- Buffer percentage, operating days, staff accounts, and CSV import.

1. Data to store

Kitchen
MenuItem (name, recipe/ingredients, cost_per_portion, min_batch)
ConfirmedOrder (date, menu_item, qty)
DailyLog (date, menu_item, produced, sold, leftover, sold_out_flag, sold_out_time)
Recommendation (date, menu_item, suggested_qty, confidence, reason)
Override (recommendation_id, final_qty, reason)

1. What to keep out of the MVP

- Computer vision or IoT scales.
- Supplier marketplace, automatic purchasing, and delivery.
- Complex ML. Start with transparent rules and add ML only if it beats the baseline.
- Social media trend signals (from the BMC resources). Treat them as a later add-on.

1. Build order

1. Menu setup, the daily log, and the CSV import.
2. The recommendation screen with rule-based logic.
3. The results report.
4. The polished UI, and then the ML engine if time allows.