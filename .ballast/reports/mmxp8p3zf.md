STATUS: DONE
- **What changed:** Oro-Medonte's evening now starts as dusk and falls steadily into real night, about an hour sooner than before. It's golden light from the very start of the trip (5:30 PM), sunset light by 6:15, last light at 6:45 with the ember band on the horizon, and full night by 7:30 PM. That's roughly 8 minutes into a 20-minute trip, where before night came only at about 8:25.
- **The night itself is darker:** the moon and sky light are cut by more than half. The woods go deep navy, and past a few metres you see by your flashlight. It's still ultramarine, never black.
- **How to see it:** play Level 2 from the menu and watch the light fall over the first 8 minutes. Or in the gym: `gyms/oro-medonte.html?look=meadow&t=17:30` (the start), `&t=18:15`, `&t=18:45`, `&t=19:30` (night; press F for the flashlight). The gym's dusk look spots now hold 6:15, the sunset light.
- **Captures:** `evening-1845-2030.jpg` shows the meadow and trail from last light into night, with the flashlight on. `before-night-fix-1730-2030.jpg` is the same evening before I darkened the night (the night there read bluer and brighter than last light, which I fixed). There are also single stills at the start, at sunset and at night.
- **Assumptions:** I kept your original stages and compressed them (option a, sooner rather than later). I didn't change when the Gouger wakes (about 8:35) or the objective text that says it comes out "after sunset (about 8:50)". Those belong to the Level 2 gameplay. So there's now about an hour of real dark before it stirs. All unit tests pass and the game builds. PR: https://github.com/nsmith-gd/cryptidhunter/pull/441

## Questions
### Should the Gouger's waking and the objective's "about 8:50" move earlier to match the earlier dark?
Context: night now falls by about 7:30 PM on the trip clock, but the Gouger still wakes at about 8:35, and the objective says it comes out after sunset at about 8:50. So players walk about an hour of game time (about 4 real minutes) in full dark before anything stirs.
Options: - Leave it: a tense stretch of dark woods before the Gouger wakes. - Move the waking and the text to about 7:30 so it comes out as night falls.
Going with: leave it; it's a gameplay call for the Level 2 ticket.
Capture: evening-1845-2030.jpg
