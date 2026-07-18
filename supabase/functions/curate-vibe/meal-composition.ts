/**
 * Shared meal-composition rules injected into every combo-building prompt
 * (composeItineraries, generateRestaurantCombos, generateDateIdeas).
 *
 * Encodes how real diners assemble dishes into a meal — the staple+relish
 * grammar of Zimbabwean dining (sadza is never eaten alone) and its
 * equivalents across cuisines (rice+curry, naan+curry, pap+braai) — so the
 * model never proposes combos like "Sadza + Coke" or "Rice + Chips" that
 * pass structural checks but that nobody would actually order.
 */
export const MEAL_COMPOSITION_RULES = `━━━ MEAL COMPOSITION — EVERY COMBO MUST READ LIKE A REAL ORDER ━━━

First classify each menu item into ONE role by its NAME (a "(main)/(side)/(drink)" tag is a hint, but the name decides):
- STAPLE — plain starch, NEVER a meal alone: sadza, rice, pap/ugali, chips/fries, mash, roti/naan/chapati, plain pasta/noodles, bread rolls.
- RELISH — the wet partner that completes a staple: beef/goat/oxtail/chicken stew, curries, muriwo/covo/greens, beans, dovi (peanut-butter) dishes, trotters/mazondo, gravies and saucy braises.
- COMPLETE PLATE — already a full meal in one item: burger, pizza, wrap, sandwich, "fish & chips", pasta in sauce, stir-fry with rice/noodles, breakfast plate, platter, or anything described as "served with ...".
- GRILL — dry protein that needs a starch: steak, T-bone, gango, braai/grilled/roast chicken, pork chops, whole bream/fish.
- SIDE — salad, coleslaw, veg side: enhances a plate, never anchors a combo.
- STARTER/SNACK — wings, samoosas, spring rolls: only alongside or before a main, never the whole meal.
- DRINK — required in a combo but never food. DESSERT — optional finisher, never the anchor.

PAIRING LAWS (treat these as binding as the budget):
1. A STAPLE must be paired with a RELISH or GRILL in the SAME combo. Sadza/rice/chips + a drink alone is INVALID. Likewise pair a lone stew/relish with its staple — nobody eats beef stew by itself when sadza or rice is on the menu.
2. ONE staple per person. Never rice + chips, sadza + rice, or similar double-starch combos.
3. A COMPLETE PLATE never takes a second starch (burger + rice ✗). Round it out with a SIDE, starter or dessert instead (burger + salad ✓).
4. A GRILL always gets a starch under it (sadza, chips or rice), plus a veg/side when the budget allows — a bare steak is not a served meal.
5. Keep each combo culturally coherent: sadza pairs with stews, greens and braai meat — not alfredo or sweet-and-sour; naan/roti pair with curries; pasta pairs with its own sauces. Don't mix food cultures on one plate.
6. Compose each combo like a real order: (optional starter) → one clear anchor (STAPLE+RELISH, COMPLETE PLATE, or GRILL+starch) → drink → (dessert only with spare budget). Match the drink to the meal's weight and the time of day — juice/coffee with breakfast, refreshing drinks with heavy braai plates.
7. Balance textures: if the anchor is rich or fried, prefer a fresh side over a second fried item.
8. PARTY VARIETY — a table of 2+ never all orders the identical plate. When the menu has 2 or more suitable mains within budget, split the party's portions across at least 2 different mains (and mix the drinks too). Everyone-gets-the-same is only right for a shared platter or a menu with a single suitable main.
9. QUANTITIES, NOT DUPLICATES — never list the same dish as repeated lines. Write one line per dish with a qty (price stays the UNIT price of one portion). "5× Filter Coffee" is one line, never five.

If a small menu genuinely cannot satisfy a law (e.g. no drinks or no staples listed), build the most complete real-world order the menu allows — never invent items to fill a role.`;
