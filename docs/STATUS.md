# סטטוס פרויקט: Don Game (אב טיפוס)

עודכן: 21.11.2026 · משחק: https://galnigal-code.github.io/Don-Game/

## מה עובד
- **מרוץ מלא מול 3 בוטים** על מסלול מדבר מפותל (כ-84-96 שניות), עם ספירה לאחור וזינוק מהיר, דירוג חי, מצב צפייה אחרי הסיום ומסך תוצאות.
- **היגוי בהטיית הטלפון** עם כיול מונחה בארבעה שלבים (אושר על ידי המשתמש בטלפון אנדרואיד). חוזה הכיוון נאכף בבדיקות.
- **טורבו** שנטען מחדש (אחד כל 7 שניות, עד 2 שמורים) עם טבעת התקדמות.
- **6 פריטים** מקופסאות הפתעה: מוקש, שמן, חבית, טיל, רובה, מגן. הבוטים משתמשים בהם ומתחמקים ממלכודות.
- **מסלול:** 4 רמפות (3 מעל ערוצים), צוקים, קניון, 13 מכשולי קבע, נפילה וחזרה לנקודת ביקורת (אי אפשר למות).
- **גרפיקה וסאונד:** סביבת מדבר עם דיונות ושמש, מכונית ספורט אדומה גנרית, אבק ולהבות, סאונד ומוזיקה מסונתזים, כפתור השתקה.
- **ביצועים:** איכות אדפטיבית, 58-77 קריאות ציור, כ-70 אלף משולשים.
- **גרסה גלויה** בפינה, עם רענון אוטומטי כשיוצאת גרסה חדשה.

## גרסה 2 (בבנייה): ראה PLAN_V2.md ו-TECH_SPEC_V2.md
- **V2-A הושלם:** קופסאות מפוזרות, פריסה חדשה בכל מרוץ.
- **V2-B הושלם:** התנגשויות מזיזות, החלקה, בוטים שעוקפים.
- **V2-C נבנה ובוטל (26.11.2026):** המכבש הענק לא נראה מאחור. הקוד מושבת (`?roller=1` להפעלה לבדיקה).
- **V5-C (משטחי דחיפה) נבנה:** 8 משטחים בהקפה: 3 בכביש, אחד בכל אחד משלושת העליונים ואחד בכל קיצור. ריבוע ירוק עם חצים לבנים ברוחב שליש כביש. נותן פי 1.8 מהמהירות (57 מ'/ש) למשך 2 שניות, חזק מהטורבו ולא מצטבר איתו. כל משטח ממוקם כך שאחריו ישורת של 140 מ' לפחות, כדי שהמהירות תרד לפני סיבוב. הבוטים מכוונים למשטחים. מפה, צליל ואפקט חדשים. הכבישים העליונים בנויים עם "בנקים" (דחיפת הצד בסיבוב קטנה ב-40%).
- **V5-B (ענפים) נבנה:** 5 ענפים במסלול העיר: **שני קיצורים** (פניות ימינה בקשתות של 50 מ' שחוסכות כ-2.2 שניות כל אחד), **העילי הארוך** (גובה 8 מ', נכנסים מהשליש הימני), **העתידני הקצר** (נכנסים מהשליש השמאלי, נגמר בקפיצה), **הדלת הסודית** (דלת חניה פתוחה אחת בבניין שליד קו הסיום: מנהרה עולה, יציאה מהקומה העליונה וקפיצה לישורת הסיום). מכונית על ענף נוסעת על הענף שלה (`route`): אין התנגשויות, מוקשים וקופסאות בין מסלולים שונים, והדירוג נשאר לפי `s`. הבוטים מחליטים בכל הקפה איזה ענף לקחת. בעיצוב עתידני: זכוכית כהה, שוליים זוהרים, עמודים דקים רק מחוץ לכבישים. גרסת הפרוטוקול 3.
- **V5-A (מסלול העיר, שלב א') נבנה:** מערכת מסלולים (`src/sim/tracks/`: עיר ומדבר), בחירה בתפריט ובחדר (המארח בוחר), מסלול עיר **מעגלי** של כ-1980 מ' (כ-62 שניות להקפה) עם 2 הקפות, סיבובים רחבים (רדיוס מינימלי 83 מ', אין צורך להאט), שוליים אדום-לבן, מדרכות, עיר בשקיעה עם חזיתות וחנויות, מפה, ומונה הקפות ("הקפה אחרונה!"). עדיין **לא** קיים: קהל ומראה עשיר (שלב V5-D). גרסת הפרוטוקול עלתה ל-2.
- **V4 נבנה:** כיול פעם אחת בכל טלפון (הכיוון נשמר לפי צד המסך, המרכז נקבע אוטומטית בספירה 3-2-1, ↔ שומר את התיקון, "כייל מחדש" בתפריט), בלי כיול בין מרוצים בחדר, בלי האטה בחול, אי אפשר ליפול (גדר בצוקים, התעלות מולאו, הכתף מצטמצמת בהדרגה לפני קיר), בלי מכשולים קבועים, ומפת מסלול חצי שקופה מימין במקום פס ההתקדמות.
- **V3-D (ליטוש) נבנה:** אימוג'י מעל המכונית (😂 🔥 😡 👋, מרווח 2.6 שניות), חזרה אוטומטית אחרי ניתוק לאותו שחקן ואותו מרוץ, מכונית שהטלפון שלה נעלם מהבהבת, ומצטרף באמצע מרוץ יכול ללחוץ "צפה במרוץ". 6 מכוניות: 73 קריאות ציור ברמה 2 ו-103 ברמה 3.
- **V3-C (פריטים משותפים) נבנה:** קופסאות (החדר מכריע מי לקח ראשון, ומי שהוקדם מאבד את הפריט), מוקשים/שמן/חביות/טילים/אקדח נראים אצל כולם ופוגעים רק במכוניות של הטלפון שלהם (הנפגע מחליט), והחלפת מארח באמצע מרוץ (הבוטים עוברים לטלפון אחר). נבדק ב-`npm run smoke:mp`.
- **V3-B (מרוץ משותף) נבנה:** כל טלפון מריץ את המכונית שלו ורואה את מכוניות החברים נוסעות על אותו מסלול (עדכונים 15 פעם בשנייה, תצוגה באיחור של 0.12 שנייה), הבוטים רצים אצל המארח, ההתנגשויות מחושבות לפי הבעלות על המכונית. עדיין **לא** משותפים: קופסאות, נשק ומוקשים (V3-C), כלומר פריט ששחקן מפעיל נראה רק אצלו.
- **V3-A (חדרים עם חברים):** חדר, קוד, קישור, כינוי וצבע, חדר המתנה, שעון 30 שניות, "התחל עכשיו", תוצאות וחזרה לחדר עם ניקוד מצטבר. בשלב הזה כל טלפון עדיין מריץ מרוץ **נפרד** (מכוניות החברים עוד לא נראות). זה מגיע ב-V3-B. בדיקה: `npm run smoke:mp`.
- **V2-D (ריאליזם) נבנה:** טקסטורות CC0 מ-Poly Haven לכביש, חול וסלע (`public/textures`, `docs/CREDITS.md`, `tools/fetch-textures.mjs`) עם normal maps, מכונית מפורטת יותר (חישוקים עם חישורים, פתחי גלגל, פנסים, דיפיוזר), מתלה (קפיץ-בולם בקפיצות, הטיה בפנייה, צלילת חרטום בבלימה), גלגלים קדמיים שפונים עם ההיגוי, שמיים פיזיקליים כמפת השתקפויות, לכה מבריקה וצללים אמיתיים. הכל לפי רמות איכות: 0 בלי טקסטורות, 1 טקסטורות, 2 גם normal maps והשתקפויות, 3 גם צללים ולכה. אם הטקסטורות לא נטענו, המשחק נראה כמו קודם.

## בדיקות (כולם עוברים)
| פקודה | מה היא בודקת |
|---|---|
| `npm test` | 143 בדיקות יחידה: סימולציה, מסלול, בוטים, פריטים, רמפות, טורבו, כיוונים, כיול, שטח, סאונד, איכות |
| `npm run smoke` | מרוץ שלם בנהג אוטומטי בדפדפן |
| `npm run smoke:tilt` | כל הממשק: כיול, ספירה, פריטים, טורבו, סאונד, כפתור היפוך |
| `npm run smoke:version` | הצגת גרסה ורענון כשיש חדשה |
| `npm run smoke:perf` | תקציבי ביצועים ואיכות אדפטיבית |
| `npm run test:direction` | חוזה הכיוון, בדפדפן אמיתי עם חיישנים וירטואליים (9 תרחישים) |

## מה לא נבדק, וצריך בדיקה בטלפון
- **FPS אמיתי בטלפון.** כל המדידות נעשו ברינדור תוכנה. הערכים של הבקר האדפטיבי (45/57 FPS) הם הערכה.
- **איכות הסאונד ועוצמתו** (נבדק רק שהוא פועל).
- **תחושת הקושי והאיזון** מול הבוטים: שחקן סביר מדומה עם טורבו מנצח בכ-40%-60% מהמרוצים.
- **אייפון:** מתוכנן לשלב הבא. כבר מטופל: בקשת הרשאת חיישנים, והיפוך סימן החיישן.

## מחוץ לתחום האב טיפוס
מולטיפלייר וחברים, מסלולים נוספים, בחירת מכונית, חשבונות והתקדמות.

## כוונונים נפוצים (ב-`src/config.js`)
| רוצה לשנות | ערך |
|---|---|
| מהירות הנסיעה | `car.CRUISE_SPEED` |
| קושי הבוטים | `bots.RUBBER_SLOW_MAX`, `bots.RUBBER_BOOST_MAX` ו-`skill` ב-`BotDriver.js` |
| טעינת טורבו | `car.TURBO_RECHARGE`, `car.TURBO_MAX` |
| רגישות ההיגוי | `tilt.MAX_ANGLE_DEG` |
| אורך האפקטים של פגיעה | `car.HIT_TIME`, `car.HIT_SPEED_MULT` |

## V5-D – מראה העיר (נבנה)
- `src/render/Crowd.js`: קהל מדרכות (instanced, ~עשרות-מאות אנשים, צפוף ליד הזינוק), מנופפים, דגלי משבצות, להבות אדומות לאורך השוליים. מתדלל לפי רמת האיכות (`decor`). מונפש רק בטווח 110 מ' מהמצלמה.
- קו הרמז של דלת הסוד עומעם (טורקיז כהה ודק).
- בדיקות: `tests/unit/crowd.test.js`; תקציב ציורים city: q2 ≤100, q3 ≤130 (בפועל 64/85).

## V5-D fix (28.11)
- Boxes: swept pickup test (a car that moves far in one step, e.g. low fps / boost, no longer skips a box). Test `boxHeight.test.js`.
- Elevated tracks: rails start at the foot of the climb, 1.3 m high, 55 % glass + glowing top bar.

## V5 fixes 2 (28.11)
- Crash barrier (`render/Barrier.js`) along both sides of the city road, open at branch mouths; the crowd and the flares stand behind it. The car is held at the barrier line and a hit on the outer fence never slows (walls/cliffs still do).
- Alleys: radius 62 -> 75 (wall hits per race ~17 -> ~5, saving 2.5 s -> ~2 s). Alley boxes added; main-road boxes no longer placed in the mouth of a branch (a car that takes the branch loses them).

## V5-E (28.11)
- הסוד עבר לפינה האחרונה (בניין בצד ימין, דק עתידני באלכסון), חוסך כ-1.9 שניות + משטח. סמטה B עברה לפינה C70. משטח 455 עבר ל-1740. פרוטוקול 4.

## V5 fixes 3 (28.11)
- Boxes: a car that already holds an item no longer eats a box (it stayed "wasted": ~12 of 42 boxes per race); reach 2.0 x 2.3 m (the cube is 1.5 m + car half width).
- Flares: thin flame sticks behind the barrier, never at branch mouths (red spheres looked like obstacles). Mines get a white pole with a red flag so they read as danger from far away.

## V6-A (29.11): sky and light
- `render/CitySky.js`: a sky dome (warm gradient, lit clouds, low sun ~15 deg up, left of the road ahead). The sun is part of the sky only: no additive sprite, nothing over the road. Clouds off on quality 0.
- City theme: solid warm background (the dome draws the sky), exposure 1.0, per-theme reflection map for the cars.

## V6-B (29.11): the road
- Wet dark asphalt (standard material, low roughness, very weak sky reflection: the sun never washes the road out), white dashed centre line.
- Roadside: low concrete foot + see-through metal fence (crowd shows through) + planters with bushes; open at branch mouths. 3 draw calls. Sim line unchanged.

## V6-C (29.11): street life
- `render/StreetProps.js`: trees, street lamps with glowing heads, feather flags, shop awnings, café umbrellas and balconies. 3 merged meshes per chunk; 6 chunks along the lap, only those within 420 m of the camera are drawn.
- `CityEnvironment`: continuous street fronts (terraced buildings with shops, some glass towers) along both sides of the main road at 22.5 m; the old grid buildings stay behind them.
- Perf budgets: q2 160k triangles, q3 200k (was 160k). Crowd figures got lighter. Quality "good" shows 80% of the decor.

## V6-D (29.11): crowd and car
- Crowd = a POOL of 340 people re-used near the camera (within 230 m): denser everywhere (two rows near the start), legs added, varied heights, lighter figures; the triangle count no longer depends on how many people stand along the lap.
- Car: rounder body panels, metallic paint, brighter tail light bar; clear-coat gloss stays on quality 3 only.

## V6-E (29.11): HUD
- Speed in a dark capsule with a gauge icon (needle follows the speed); a route label under the lap counter on the city ("כביש ראשי", "סמטה", "מסלול עילי", "מסלול עתידני", "הסוד!"), highlighted when off the main road. Map moved down a little.
- docs/preview/v6-game-before-after.png: before / after screenshots from the real game.

## V6-F (29.11): steering and entries
- Entries: windows are wider and forgiving (1.2 m grace at the line, and a late correction within 14 m after the line still enters); the car keeps its exact world position at every entry and exit (no sideways/backwards snap; max 0.26 m, was up to 2.3 m). The road centre lines enter nothing.
- Steering: the car now answers about 2.5x faster (STEER_RATE 4.0, YAW_RETURN 5.0, same top lateral speed): a released wheel stops the sideways drift in ~0.7 s instead of >1.5 s. Walls: the car slides along a wall instead of ricocheting (yaw is damped, not reversed), 10 % slowdown (was 15 %).
- Secret exit lands at d=3 (was the kerb), alley B window/exit adjusted so the centre lanes never enter a branch by accident.

## V7-A (30.11): the nine weapons (simulation, bots, basic visuals)
- Items: lightning, ice bomb, giant missile (3 for last place), minigun + cannon, reflecting shield, oil trail, you-are-the-missile, bowling ball, ink. Mines and barrels are no longer in the boxes.
- Every hit: 1.5 s of effect, then 2 s of immunity (no chain-locking). No weapon eliminates or drops a car.
- Online (rooms): only the old weapon messages cross the network; the new ones work in "race vs computer" and for local cars. V7-C makes them travel between phones (protocol is already 5).
- V7-B: the over-the-top effects (flashes, camera shake, titles, sounds). Only icons, basic sounds and simple meshes exist so far.

## V7-B (30.11): every weapon is seen
- `render/WeaponFx.js`: lightning bolt from the sky with a dark cloud, ice shock wave + frost disc + ice cube around frozen cars (shatters), blast rings and debris for giant missiles/cannon, minigun barrel with muzzle flash and shells, reflect beam, oil spout, rocket flame + speed lines + wider view, ink blobs flying and splats on the victim's screen, bowling sparks, smoke trails behind missiles, a warning when a missile comes at you, comic titles, flashes, frost, camera shake, vibration and per-weapon sounds.
- Tests: `npm run smoke:fx` (effects really appear, no console errors), `node tests/fx-shots.mjs` (contact sheets, deterministic 1/30 s frames).

## V7-C (30.11): the new weapons between phones
- Protocol 6. New item messages: lightning (target car), ice, ink, trail (oil trail), hit (a shield sends a weapon back to the phone that owns the shooter), bowling (entity with its speed). Missiles are giant everywhere. Each phone applies effects only to the cars it owns; the visuals (bolt, ice ring, ink flight, titles) are created on every phone.
- Car state carries two more bits: rocket (the flame, the scale and the throw-into-the-air work on the other phones too) and shrink.
- Tests: `tests/unit/netWeapons.test.js` (two worlds exchange the real validated messages), `smoke:mp`.
