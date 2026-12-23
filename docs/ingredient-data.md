# Ingredient and jar reference data

Sourced reference values for the jar calculator (see `docs/superpowers/specs/2026-12-04-jar-calculator-design.md`). `site/ingredients.json` and `site/jars.json` take their numbers from here; when a value changes, update both and keep the source.

Research date: 2026-12-04/05. Every number has a source, a derivation from a sourced number, or the label **unsourced estimate**.

Abbreviations:
- **FDC n** = USDA FoodData Central, SR Legacy record n. Portion weights were pulled through the FDC API (`/fdc/v1/foods`).
- **KA** = King Arthur Baking ingredient weight chart (https://www.kingarthurbaking.com/learn/ingredient-weight-chart).
- 1 US cup = 236.6 ml; 1 tbsp = 14.79 ml; 1 tsp = 4.93 ml; 1 US fl oz = 29.57 ml.

---

## 1. Jars

### 1.1 Ball / Kerr (US) — measured vs nominal

"Overflow" (brimful) capacity is a manufacturer or distributor spec measured to the rim. Heights and diameters are distributor specs. Where a value comes from a spec drawing it is marked "drawing"; these are nominal design values with tolerances, not individual measurements.

| Jar (Ball item) | Nominal | Overflow / brimful | Height | Body OD | Mouth | Source |
|---|---|---|---|---|---|---|
| Half-pint regular (60000) | 8 oz / 237 ml | **8.2 oz (243 ml)** Uline; **8.45 fl oz (250 ml)** Fillmore | 3.88 in (98.6 mm) Uline drawing; 4.0 in Fillmore | 2.63 in (66.8 mm) Uline (likely the label diameter); 2.75 in (70 mm) Fillmore | 70 mm regular (70-450 finish) | Uline RS-17490; Fillmore J60000 |
| Half-pint wide | 8 oz | not found | 2.5 in (Kerr, low quality) | – | 86 mm wide; inner opening 3 in (76 mm) | Uline S-19401 listing |
| 12 oz regular (jelly) | 12 oz / 355 ml | not found | not found | – | 70 mm | – |
| Pint regular (61000) | 16 oz / 473 ml | **16.50 ± 0.25 oz (488 ml)** Uline; **16.9 fl oz (500 ml)** Fillmore | **5.14 ± 0.04 in (130.6 mm)** Uline drawing; 5.13 in Fillmore; 5 1/8 in Webstaurant | **3.01 ± 0.06 in (76.5 mm)**, circumference 9.79 in (Uline); Fillmore 3.38 in "OD" (more likely the shoulder/thread) | 70-450 finish; inner opening 2 3/8 in (60 mm, Uline) | Uline RS-17491 (PDF spec sheet) |
| Pint wide (66000) | 16 oz | **16.4 fl oz (485 ml)** Fillmore | 4.75 in (121 mm) Fillmore. Webstaurant lists 6 13/16 in, which is clearly wrong (that is the 24 oz jar's value) | 3.25 in (82.6 mm) Fillmore | 86 mm | Fillmore J66000 |
| 24 oz wide (65500, "pint-and-a-half") | 24 oz / 710 ml | not found | 6 13/16 in (173 mm) | max 3 1/8 in per Webstaurant, which is implausible below a 3 3/8 in top | 86 mm | Webstaurant 52765500 (discontinued listing) |
| Quart regular (62000) | 32 oz / 946 ml | **32.63 oz (965 ml)** Uline; **32.12 fl oz (950 ml)** Fillmore | **6.54 in (166 mm)** Uline drawing; 6.79 in Fillmore; Webstaurant 7 15/16 in (outlier) | **3.94 in (100 mm)**, circumference 12.38 in (Uline); 4.13 in Fillmore; 3 7/8 in Webstaurant | 70-450 | Uline RS-17492; Fillmore J62000 |
| Quart wide (67000) | 32 oz | **32.12 fl oz (950 ml)** Fillmore | 6.44 in (164 mm) Fillmore; 6 1/2 in Webstaurant | max 3 7/8 in (98 mm) Webstaurant | 86 mm | Fillmore J67000; Webstaurant 52767000 |
| **Half-gallon wide (68100)** | 64 oz / 1893 ml | **not published by any source found** | **9.13 in (232 mm)** Fillmore; 9 1/8 in Webstaurant; ~9.25 in with lid (Target Q&A) | **4.5 in (114 mm)** Fillmore and Webstaurant; circumference 14.5 in (≈4.62 in / 117 mm, Fillmore). Webstaurant: bottom 3 1/2 in, top 3 3/8 in | 86 mm wide; inner opening 3 in (76 mm, Uline S-19404) | Fillmore J68100; Webstaurant 52768100 |
| Gallon super wide | 128 oz / 3.79 L | not found | ~11 in (279 mm) | ~6 in (152 mm) | super wide mouth (diameter not found) | Ace Hardware 6078397 (retail spec, may include packaging) |

Mouth standards (healthycanning.com/jar-sizes): regular mouth **70 mm / 2 3/4 in**, wide mouth **86 mm / 3 3/8 in**. These are lid and thread sizes. Uline gives the **inner opening** as 2 3/8 in (≈60 mm) for regular and 3 in (≈76 mm) for wide.

Neck and shoulder: the Uline RS-17491 drawing of the regular pint shows a straight body (label panel) from 0.90 in to 3.52 in above the base. A rounded shoulder and the threaded neck take the top **1.62 in (41 mm)** of the 5.14 in jar, and a heel radius takes roughly the bottom 0.9 in. I found no drawing for any wide-mouth jar.

**Ball's definition of capacity.** Ball representatives answering on Target and HEB listings say the rated capacity is **filled to the rim**. For example, the 32 oz wide-mouth quart "is actually 32oz. to the top of the rim". The highest embossed graduation on that quart reads 28 oz.

#### Check of the first 64 oz model (2.06 L brimful, nominal level 3.5 cm below the rim)

Probably **too large**. Every published overflow figure for Ball jars sits 0.4–5.6 % above nominal:

| Jar | Overflow / nominal |
|---|---|
| Half-pint regular | +2.5 % (Uline), +5.6 % (Fillmore) |
| Pint regular | +3.1 % (Uline), +5.6 % (Fillmore) |
| Pint wide | +2.5 % (Fillmore) |
| Quart regular | +2.0 % (Uline), +0.4 % (Fillmore) |
| Quart wide | +0.4 % (Fillmore) |

Ball also says nominal is "to the rim". The first model (2.06 L = +8.8 %) was well outside that range; the calibrated profile in the design gives 1.96 L.

- **Best estimate** for the half-gallon brimful: **≈1.93–1.98 L** (+2 to +5 %). I would use **1.95 L** until someone weighs a water-filled jar. This is a derived estimate.
- **Height of the nominal level.** With a 76 mm inner opening (45 cm² of neck cross-section), a 40–90 ml difference sits **≈1–2 cm below the rim**, inside the threaded neck (the first model put it at 3.5 cm).
- **Suggested check:** weigh the jar empty and then brimful with water at about 20 °C (1 g ≈ 1 ml).

### 1.2 Russian/European twist-off jars — GOST 5717.2-2003 (*Банки стеклянные для консервов*)

Source: GOST 5717.2-2003 Table 1 (PDF from rosgosts.ru / meganorm.ru; the text was extracted with pdftotext). Columns are nominal capacity, **full capacity ("полная вместимость", i.e. brimful)**, overall height H and body (cylindrical part) diameter D.

Caveat: the PDF's height column has one value fewer than there are rows. Two independent extractions (meganorm HTML and the rosgosts PDF) agree on the mapping below, but treat the 800 ml row as uncertain.

| Nominal | Brimful (GOST) | H, mm | D, mm | Neck numbers allowed |
|---|---|---|---|---|
| 250 ml | 280 ± 10 | 99.0 ± 1.0 | 70.0 ± 1.3 | 53, 58, 63, 66 |
| 350 ml | 385 ± 10 | 124.0 ± 1.1 | 71.0 ± 1.3 | 63, 66 |
| **500 ml** | **560 ± 15** | **117.0 ± 1.1** | **88.0 ± 1.5** | 70, 82, 89 |
| 650 ml | 700 ± 15 | 140.0 ± 1.2 | 88.0 ± 1.5 | 70, 82, 89 |
| 800 ml | 865 ± 15 | (missing in extract) | 92.0 ± 1.6 | 70, 82, 89 |
| **1000 ml** | **1060 ± 20** | **161.0 ± 1.3** | **104.0 ± 1.8** | 70, 82, 89, 100, 110 |
| 1500 ml | 1550 ± 20 | 194.0 ± 1.4 | 114.0 ± 1.9 | 70, 82, 89, 100, 110 |
| 2000 ml | 2080 ± 30 | 206.0 ± 1.4 | 132.0 ± 2.1 | 70, 82, 89, 100, 110 |
| **3000 ml** | **3200 ± 50** | **235.0 ± 1.5** | **153.0 ± 2.3** | 70, 82, 89, 100, 110 |

- **Brimful is 6–12 % above nominal** for Russian jars: 0.5 L → 560 ml (+12 %), 1 L → 1060 ml (+6 %), 3 L → 3200 ml (+6.7 %). Unlike Ball, the Russian nominal is a fill level below the rim.
- **Neck finishes** (GOST 5717.2 tables 2–6):
  - **Type I, No. 82** is the roll-on finish ("обкатной"), i.e. the classic **СКО 1-82** crown seamed with a seaming key: d2 75.0 mm, d3 78.0 mm, d1 ≈ 83 mm (garbled in the extract).
  - **Type III** is the threaded/lug finish used by **TO (twist-off)** lids. **No. 82-1:** d1 = 80.75 ± 0.45 mm, d2 = 77.60 ± 0.45 mm, d3 = 71.05 mm, plus a lug/thread pitch column.
  - **TO-66 row (No. 66-1):** d1 = 64.95 ± 0.45 mm; the other columns are misaligned in the extract.
  - The standard references ISO 9100 (vacuum lug finishes). From the column pattern, **TO-82 is about 81 mm across the lugs with a bore of ≈71 mm**, and **TO-66 is about 65 mm across with a bore of ≈52–55 mm**. The bore figures are inferred from the table, not stated outright.
- **Shoulder and neck shape:** not readable from the extracted text. Typical Russian 1 L and 3 L jars have a straight cylindrical body, a short rounded shoulder and a low neck (about 15–20 mm for the finish). **Unsourced estimate.**
- Retail ТО-82 jars confirm the 82 mm twist-off neck (VkusVill, vseinstrumenti). Producer catalogues (productcenter.ru) give brimful only for decorative shapes, e.g. TO-82-550 "Amfora" 580 ml and TO-82-720 "Globus" 750 ml.

---

## 2. Weights

### 2.1 Grams per US cup — fresh vs frozen (whole unless noted)

| Ingredient | Fresh g/cup | Frozen unsweetened g/cup | Notes / sources |
|---|---|---|---|
| Strawberries, whole | **144** (FDC 167762); halves 152 | **149 unthawed**, 221 thawed (FDC 168173) | |
| Strawberries, sliced | **166** (FDC 167762); KA 167 | not given (sweetened sliced, thawed: 255, FDC 168174) | |
| Blueberries | **148** (FDC 171711) | **155 unthawed** (FDC 173950) | KA "fresh or frozen" 140–170 |
| Raspberries | **123** (FDC 167755); KA 120 | **140 unthawed** (FDC 168209) | |
| Blackberries | **144** (FDC 173946) | **151 unthawed** (FDC 171710) | |
| Cranberries | **100** whole, 110 chopped (FDC 171722) | **99** (KA "fresh or frozen") | |
| Sweet cherries, pitted | **154** (FDC 171719) | not in SR. KA "frozen" 113 looks low; prefer ≈150 (**estimate**) | |
| Sour cherries, pitted | not in fetched data | **155 unthawed** (FDC 171718) | |
| Blackcurrants | **112** (FDC 173963) | not found; use ≈115 (**estimate**) | |
| Celery, chopped | **101** (USDA SR household measure, FDC id not rechecked) | n/a | |
| Pomegranate arils | **174** (FDC 169134: ½ cup = 87) | – | |
| Mango chunks | **165** (FDC 169910) | not in SR; ≈140–160 (**unsourced estimate**: irregular frozen chunks pack worse) | |
| Pineapple chunks | **165** (FDC 169124); KA diced 170 | unsweetened not in SR; sweetened frozen chunks 245 (FDC 169946, includes syrup) | |
| Apricots, halves | **155**; sliced 165 (FDC 171697); 1 apricot 35 g | sweetened frozen 242 (FDC 171703) | |
| Dried apricots, halves | **130** (FDC 173941); 1 half 3.5 g; KA diced 128 | – | |
| Plums, sliced | **165** (FDC 169949) | – | |
| Pears, sliced | **140**; cubes 161 (FDC 169118); KA peeled diced 163 | – | |
| Apples, sliced (with skin) | **109**; chopped 125 (FDC 171688); KA peeled sliced 113 | **173** slices (FDC 171694) | |
| Quince | no cup portion. 1 fruit without refuse 92 g (FDC 168163) | – | |
| Prunes, pitted | **174**; 1 prune 9.5 g (FDC 168162) | – | |
| Cucumber, sliced | **104** (FDC 168409: ½ cup = 52) | – | |
| Coconut, unsweetened shredded | **53** (KA). FDC 170170 gives only 1 oz | – | sweetened shredded 93 (FDC 168586); KA 85 |
| Cacao nibs | **120** (KA) | – | |
| Coffee beans, whole | **≈82–88** (calculator sites; low-quality sources) | – | roast changes it (darker = lighter) |
| Pine nuts | **135** (FDC 170591); KA 142 (71 per ½ cup) | – | |

Observation: for berries, the **frozen unthawed cup weighs 3–14 % more than fresh** (IQF pieces are firm and pack similarly). **Thawed** strawberries collapse to 221 g/cup.

### 2.2 Sweeteners and liquids

| Item | g/cup | g/ml | Sources |
|---|---|---|---|
| White granulated sugar | **200** (FDC 169655; 4.2 g/tsp); KA 198 | 0.85 bulk | |
| Cane sugar | treat as granulated, 200 (**unsourced**; coarser "raw"/turbinado crystals pack a little differently) | | same sucrose (§4.10) |
| Brown sugar, packed | **220** (FDC 168833; 4.6 g/tsp packed; 145 unpacked); KA 213 | | |
| Honey | **339** (FDC 169640; 21 g/tbsp); KA 336 | **1.43** | 17.1 % water |
| Maple syrup | **315** (FDC 169661; 20 g/tbsp); KA 312 | **1.33** | 32.4 % water |
| Agave syrup | **331** (FDC 170277: 6.9 g/tsp × 48). The same FDC record says ¼ cup = 55 g, which is internally inconsistent and wrong; KA 336 (84 per ¼ cup) | **1.40** | 22.9 % water |
| Water | **236.6** by definition (0.998 g/ml at 20 °C). KA prints 227 (8 oz rounding) | 0.998 | |
| Vodka 40 % ABV | **224** at 20 °C | **0.948** | OIML international alcoholometric table (density of 40 % vol at 20 °C = 948.0 kg/m³ in vacuo). Canadian Alcoholometric Laboratory Table 1996: density in air 0.9460 ↔ 40.61 % vol, which is consistent. FDC 174818 gives 27.8 g/fl oz = 0.940 g/ml (slightly low); use **0.948**. Ethanol mass fraction 33.4 % (FDC) |
| Coconut cream | **240** (FDC 170580, raw liquid expressed from meat); KA "unsweetened coconut cream" **284** (thick canned cream) | 1.01–1.20 | Depends on product. Use ≈ 1.0 g/ml for pourable cream and ≈ 1.2 for thick canned |

### 2.3 Grams per teaspoon (level)

| Item | g/tsp | Source |
|---|---|---|
| Black peppercorns, whole | **2.9** (ground 2.3) | FDC 170931 |
| Coriander seed | **1.8** (5.0 per tbsp) | FDC 170922 |
| Fennel seed | **2.0** (5.8 per tbsp) | FDC 171323 |
| Anise seed | **2.1** (6.7 per tbsp) | USDA SR household measure (FDC id not rechecked) |
| Caraway seed | **2.1** (6.7 per tbsp) | USDA SR household measure (FDC id not rechecked) |
| Cloves, whole | not found; ground = **2.1** (FDC 171321). Whole ≈ 1.6–2.0 (**unsourced estimate**) | |
| Allspice, whole | not found; ground = **1.9** (FDC 171315). Whole ≈ 1.8–2.2 (**unsourced estimate**). Savory Spice: about 5 whole berries ≈ 1 tsp ground | |
| Juniper berries | not found; ≈ 1.5–2.0 (**unsourced estimate**) | |
| Table salt | **6.0** (18 per tbsp) | FDC 173468; KA 18 per tbsp |
| Citric acid | **3.8–5.0** (Cape Crystal chart 3.8; Cargill label 5 g per tsp); rounded tsp ≈ 7. Use **4.5** | |
| Xanthan gum | **3.0** (label: 1 tbsp = 9 g, Bob's Red Mill) | retail label listings |
| Ground cinnamon | **2.6** (7.8 per tbsp) | FDC 171320 |
| Loose black tea | **≈2** (whole-leaf ≈1.6; broken/CTC ≈2.5) | tea-retailer guides (simplelooseleaf, Two Chimps). No authoritative source |

### 2.4 Average piece weights

| Item | Weight | Source |
|---|---|---|
| Mandarin/tangerine | **88 g** medium (2-1/2 in); small 76, large 120 | FDC 169105 |
| Lemon | **84 g** (2-3/8 in) / 58 g (2-1/8 in) | FDC 167746. These are the **"without peel"** record, so treat as edible portion. Whole lemon with peel ≈100–130 g (**unsourced estimate**) |
| Lime | **67 g** (2 in) | FDC 168155 |
| Orange | **131 g** (2-5/8 in); small 96, large 184 | FDC 169097 (edible portion) |
| Pink grapefruit | ½ fruit (3-3/4 in) = **123 g**, so ≈ **246 g** per fruit | FDC 174673 |
| Medium apple (3 in) | **182 g** | FDC 171688 |
| Cinnamon stick | **2 g** slender / **3 g** medium / **5 g** husky | Viet World Kitchen pho-spice primer |
| Vanilla bean | **≈3–6 g** (grade A, moist ≥25 % water, is heavier). Vanillapura: >20 grade-B Tahitian beans per oz (≤1.4 g each); Pompona 2–3 per oz. ChefSteps forum: ≈6 g | weak sources. Use **4 g** as an **estimate** |
| Green cardamom pod | **≈0.3 g** | derived: 10 pods ≈ 1½ tsp ground; ground ≈ 2 g/tsp (FDC 170919). **Estimate** |
| Star anise (whole star) | not found; ≈ 1–2 g (**unsourced estimate**) | |
| Small chili | FDC "1 pepper" = 45 g (FDC 170106, a full-size hot chili). Small bird's-eye ≈ 2–5 g (**unsourced estimate**) | |
| Basil leaf | **0.5 g** (5 leaves = 2.5 g) | FDC 172232 |
| Mint leaf | spearmint **0.15 g**; peppermint 0.05 g | FDC 173475 / 173474 |
| Rosemary sprig | not in FDC. A 10–12 cm sprig ≈ 1–2 g (**unsourced estimate**). Chopped fresh: 1.7 g/tbsp (FDC 173473) | |
| Thyme sprig | ≈ **0.5 g** for a 10 cm sprig (**unsourced estimate**); vinosamogon.ru equates 4–5 fresh sprigs with 2 tbsp dried | |
| Walnut membranes | **35–40 g** from 1 kg walnuts in shell (alcofan.com), so 17–20 g per 500 ml vodka is the yield of about 0.5 kg nuts | alcofan.com |

Citrus zest and juice yield:

| Fruit | Zest | Juice | Sources |
|---|---|---|---|
| Lemon | **≈1 tbsp ≈ 6 g** (zest weighs **6 g/tbsp, 2 g/tsp**, FDC 167749 lemon peel). Some guides say 2–3 tbsp for large lemons; Meyer lemon ≈ 2 tsp | **48 g ≈ 47 ml** per lemon (FDC 167747) | Tasting Table, A Couple Cooks |
| Lime | ≈ 2 tsp ≈ 4 g (**estimate**) | **44 g ≈ 43 ml** (FDC 168156) | |
| Orange | **1–2 tbsp (6–9 g for 1–1.5 tbsp)**; some say 2–3 tbsp. Orange peel 6 g/tbsp (FDC 169103) | **86 g ≈ 84 ml** (FDC 169098) | A Couple Cooks, Attainable Sustainable |
| Pink grapefruit | ≈ 2–3 tbsp ≈ 12–18 g (**unsourced estimate**) | ≈ 150–200 ml (**unsourced estimate**) | |

### 2.5 Sour vs sweet cherries

| | Sweet cherry | Sour (tart) cherry |
|---|---|---|
| g/cup pitted, fresh | **154** (FDC 171719) | ≈155 (**not fetched**; use the frozen figure) |
| g/cup pitted, frozen unsweetened | ≈150 (**estimate**); KA "frozen cherries" 113 | **155 unthawed** (FDC 171718) |
| Total sugars, g/100 g | **12.8** (glucose 6.6, fructose 5.4) — FDC 171719 | **8.5** raw (glucose 4.2, fructose 3.5, sucrose 0.8) — FDC 173954; 9.0 frozen (FDC 171718) |
| Water | 82.2 % | 86.1 % |
| Titratable acidity (as malic) | ≈0.4–1.2 % (cultivar range per Serradilla et al. review, via search) | **1.2–1.9 %** (Compound Interest "Chemistry of cherries") |

Sources on cultivar ranges: a 21-cultivar study gives sour cherry sugars 8.0–21.5 g/100 g and sweet cherries 7.7–26.5 g/100 g (PMC review via search). TSS/TA ratio is far lower in sour cherries.

**Substituting sweet for sour cherries in an infusion** (derived):
- Sweet cherries bring ≈ **+4.3 g sugar per 100 g fruit** and roughly **half the acid**.
- To keep the same sweetness, **reduce added sugar by ≈ 4 g per 100 g of cherries**. Example: 500 g cherries → about 20 g less sugar.
- To keep the same sweet-sour balance, also either:
  - cut added sugar by roughly another 20–30 %, or
  - add acid: ≈ **0.3–0.6 g citric acid (≈ 6–12 ml lemon juice) per 100 g cherries**, which restores roughly half the TA gap.
- Both acid figures are estimates computed from the TA ranges above. Taste and adjust.

---

## 3. Fresh vs frozen fruit by weight

- **1 lb IQF unsweetened ≈ 1 lb fresh fruit.** FDC water content of frozen-unsweetened vs raw:

  | Fruit | Frozen unsweetened | Raw |
  |---|---|---|
  | Strawberries | 89.97 % | 90.95 % |
  | Blueberries | 86.59 % | 84.21 % |
  | Raspberries | 85.01 % | 85.75 % |
  | Blackberries | 82.21 % | 88.15 % |

  Frozen fruit is not systematically wetter, so no excess ice is included. Total sugars per 100 g are similar or higher in frozen (blackberries 10.7 vs 4.9; raspberries 6.5 vs 4.4), probably because different cultivars and ripeness were sampled.
- **Ice glaze.** I found **no published glaze percentage for IQF berries**. Processors describe at most "a light glaze — an extremely thin layer of water", and some apply none (ntsquare IQF-processing articles). Legally required glaze declarations (deglazed net weight, NIST Handbook 133) apply to glazed seafood, not fruit. **Treat glaze as ≈ 0–2 % (unsourced estimate).**
- **Sweetened packs.**
  - Home sugar pack (extension guidance adapted from NCHFP: UNH, UMaine, Oklahoma State): **¾ cup sugar (150 g) per quart of berries (≈1⅓ lb ≈ 605 g)**. That is ≈ 25 g sugar per 100 g fruit, so sugar is ≈ 20 % of the pack. Crushed/purée: 1–1⅛ cups per quart (2 lb).
  - Syrup pack: cold **40–50 % syrup** (50 % = 1 cup sugar : 1 cup water).
  - Commercial sweetened frozen (FDC): sliced strawberries 24.0 g sugars/100 g (vs 4.9 raw); raspberries 21.8 (vs 4.4); blueberries 19.7 (vs 10.0); pineapple chunks 21.1 (vs 9.9).
  - So a sugar pack contains **≈ 15–20 g added sugar per 100 g of pack**, and only ≈ 75–80 % of the pack weight is fruit. To substitute, use ≈ 1.25 × the weight and subtract ≈ 15–20 g sugar per 100 g used from the recipe's added sugar (derived).
- **Drip loss on thawing** (juice that runs out; it ends up in the jar anyway for an infusion):
  - Raspberries (America's Test Kitchen): **≈ 4 %** liquid nitrogen, **≈ 12 %** single-layer 2 h freeze, **≈ 30 %** zip-bag 9 h freeze.
  - Strawberries: drip loss falls to ≈ 5.5 % of its original value going from a household freezer (−20 °C, 0.4 m/s air) to −53 °C at 6.5 m/s (da Silva et al., IIR abstract). Absolute percentages were not in the abstract.
  - Commercial IQF behaves like the fast end; home-frozen like the slow end.
- **Volume change on freezing.** Water expands ≈ 9 % when it turns to ice. Fruit that is 85–90 % water and mostly frozen would expand ≈ **5–8 %** in solid volume (**derived estimate**). This is irrelevant once thawed in the jar. By the cup, frozen berries pack similarly to fresh (see §2.1).

---

## 4. Substitutions for steeping in vodka

### 4.1 Honey → agave / maple / white sugar (equal sweetness, by weight)

Inputs:
- Sugar composition per 100 g (FDC):
  - honey: fructose 40.9, glucose 35.8, sucrose 0.9, maltose 1.4; water 17.1
  - agave: fructose 55.6, glucose 12.4; water 22.9
  - maple syrup: sucrose 58.3, glucose 1.6, fructose 0.5; water 32.4
  - granulated sugar: sucrose 99.8
- Relative sweetness (sucrose = 1.0): fructose **1.2–1.8** (Wikipedia range; textbooks 1.7–1.75), glucose **0.7–0.8** (OpenStax table 0.75; food tables 0.8). Fructose is sweetest cold and dilute, which matches a chilled infusion.

Computed sweetness per gram of product (sucrose = 1):

| Sweetener | Fructose at 1.2 | Fructose at 1.7 | Midpoint |
|---|---|---|---|
| Honey | 0.76 | 0.97 | **≈0.87** |
| Agave | 0.76 | 1.04 | **≈0.90** |
| Maple syrup | 0.60 | 0.60 | **≈0.60** |
| White sugar | 1.00 | 1.00 | 1.00 |

Claims that agave is "1.4–1.5 × sweeter than sugar" (Whole Foods, The Nibble) and that "honey is sweeter than sugar" are **per cup**: a cup of syrup holds 1.6–1.7 × the mass of a cup of sugar. Maple sources conflict: King Arthur ≈ as sweet as sugar per volume, extension guides "sweeter", NOW chart ½.

| Replace 100 g honey with | First draft | Computed | Recommendation |
|---|---|---|---|
| Agave | 0.8× | 0.95–1.07× | **1.0×** (agave has more fructose but less total sugar; it is a near-wash) |
| Maple syrup | 1.25× | 1.27–1.62× | **1.4–1.5×** for equal sweetness. 1.25× is fine if you deliberately want less sweetness or less maple flavour |
| White / cane / beet sugar | 1.0× | 0.76–0.97× | **0.85–0.9×** (honey is 17 % water) |

### 4.2 Lemon / lime juice substitutes

| Substitute | Ratio | Sources and caveats |
|---|---|---|
| Bottled 100 % juice from concentrate | **1 : 1 by volume** works; for equal acid use **≈1.25×** | Penniston et al. 2008 (J Endourol, PubMed 18290732): fresh lemon juice 48 g/L and lime 46 g/L citric acid; from-concentrate lemon/lime **34–39 g/L**. Flavour is flatter and cooked; a sorbate/sulfite preservative may be present |
| True Lemon crystallized lemon | maker: **1 packet = juice of 1 wedge**; **2 packets ≈ 1 tbsp juice** (Sam's Club and Publix listings). So 1 packet ≈ 7.5 ml juice (≈0.8 g powder; 32-ct box = 0.9 oz) | Food Lion's jar table says ½ tsp powder = 1 tbsp juice (conflicts). Sam's says "1 packet = ¼ lemon juice" |
| Citric acid powder | **0.05 g per ml juice** (5 g per 100 ml, ≈1 level tsp per 100 ml) | Penniston 48 g/L; an independent authentic-juice study 48.5–60.3 g/L. Range 0.046–0.060 g/ml. Pure acid only, with none of the lemon aroma |

### 4.3 Fresh zest → dried peel

- **By weight: 1 g dried ≈ 4.5–5 g fresh zest.** Derived from dry matter: fresh lemon peel 81.6 % water, orange 72.5 % (FDC 167749/169103), with dried peel assumed ≈ 8–10 % water (**assumption**). Orange gives ≈ 3.3:1.
- **By volume:** McCormick labels say **1 tsp dried granules = 1 tsp fresh**. Tasting Table / "chefs" say use **⅓** (1 tsp dried per 1 tbsp fresh).
- Recommendation for an infusion: **1 tsp dried per 1 tbsp fresh zest (≈ 1 g dried per 5–6 g fresh)**. Dried peel tastes more bitter/marmalade-like than fresh.

### 4.4 Fresh ginger → dried

- **Dried ginger pieces (for steeping), by weight: 1 g dried ≈ 4–4.5 g fresh.** Dry-matter derivation: fresh root 78.9 % water (FDC 169231), ground 9.9 % (FDC 170926). Dried slices taste sharper, earthier and less bright. **Estimate.**
- **Ground ginger.** The culinary rule is **¼ tsp ground = 1 tbsp fresh grated** (VA "Herb and spice conversions" PDF; MasterClass/LiveStrong; range ⅛–½ tsp). That is ≈ 0.45 g ground vs ≈ 6 g fresh. Ground ginger clouds the infusion and leaves a fine sediment that is hard to filter out; use a coffee filter. **Not recommended** for clear infusions (practical observation, **unsourced**).

### 4.5 Vanilla bean → extract / paste

| Form | Equivalent | Sources |
|---|---|---|
| Pure extract | **1 bean ≈ 3 tsp (1 tbsp)** (Wilton, Taste of Home, Food Republic: 1 tsp = 2 in of bean). Food Network says ½ bean = 1 tsp, i.e. 2 tsp per bean | culinary rules |
| Paste | **1 tbsp paste ≈ 1 bean** (Webstaurant). Nielsen-Massey, quoted on Food52: 1 tsp paste = 1 tsp extract = 1 bean | Nielsen-Massey is the paste's maker, but this is a second-hand quote |

US legal strength for comparison: 21 CFR 169.3 defines single-fold extract as 13.35 oz of beans per US gallon, ≈ 0.1 g bean per ml. So 1 tsp single-fold extract carries the extractives of ≈ 0.5 g of bean, and a 4 g bean ≈ 8 tsp by bean mass (**derived**; eCFR page did not load, value from standard). The culinary "3 tsp" rule therefore understates a whole bean.

For a long infusion, use **1 bean ≈ 1 tbsp extract**. Extract adds ≈ 35 % alcohol and sometimes sugar (FDC 173471: 12.65 g sugars/100 g).

### 4.6 Fresh herbs → dried

**By volume.** Extension consensus is **1 tsp dried = 1 tbsp fresh (1:3)**: Oregon State, Ohio State, UVM, Penn State, UMaine, UF/IFAS, Michigan State. Alabama ACES is more conservative at ⅓–½ tsp dried per tbsp fresh.

**By weight (dry-matter equivalence, derived from FDC water contents):**

| Herb | Fresh water | Dried water | Fresh : dried by weight | Fresh volume weight | Dried volume weight |
|---|---|---|---|---|---|
| Basil | 92.1 % | 10.4 % | **≈11 : 1** | 2.65 g/tbsp chopped | 2.1 g/tbsp leaves |
| Spearmint | 85.6 % | 11.3 % | **≈6 : 1** | 5.7 g/tbsp | 1.6 g/tbsp |
| Dill | 86.0 % | 7.3 % | **≈6.6 : 1** | 1 cup sprigs 8.9 g | 3.1 g/tbsp |
| Rosemary | 67.8 % | 9.3 % | **≈2.8 : 1** | 1.7 g/tbsp | 3.3 g/tbsp |

Mint and basil rows count leaves, so their factor is grams of dried herb per leaf: mint 0.15 g ÷ 5.5 ≈ **0.027 g**; basil keeps **⅑ g** per 0.5 g leaf, which matches the 1 : 3 volume rule (5–7 leaves ≈ 1 tbsp chopped ≈ 1 tsp dried). Per-fruit dried peel is a fifth of that fruit's fresh zest: lemon 1.2 g, lime 0.8 g, orange 1.4 g, grapefruit 3 g. Tarragon and thyme are not in the table: they use the 3 : 1 rule (tarragon, factor ⅓) and ≈ 0.25 g dried per fresh sprig (thyme, **estimate**).

Volatile aroma losses in drying mean flavour equivalence is lower than dry matter suggests. For basil and mint, dried tastes quite different (hay/tea notes). **Recommendation:** use the 1:3 volume rule, or by weight **basil 8–10:1, mint/dill 5–6:1, rosemary 3:1** (fresh : dried).

### 4.7 Fresh apricots → dried apricots

- Colorado State (PreserveSmart) and Cooksinfo: **6 lb fresh → 1 lb dried**, i.e. 6:1 including pits. Saveur: "over five pounds".
- Dry matter (FDC): fresh 86.35 % water, dried 30.89 % → **5.1 : 1** pitted.
- The recipe's **300 g fresh ↔ 100 g dried (3:1)** gives the dried version ≈ **1.7× more fruit solids**. Dried apricots are also sulfured, more caramel-like and 53 % sugar (FDC 173941: 33 g glucose + 12.5 fructose + 7.9 sucrose per 100 g).
- For equal fruit, **300 g fresh ≈ 55–60 g dried**. If 100 g dried was chosen on purpose for a richer flavour, consider cutting added sugar by ≈ 20 g (the extra ≈ 23 g sugar vs 300 g fresh, derived).

### 4.8 Loose Earl Grey → tea bags

**1 standard bag ≈ 2 g** (tea guides give 1.5–2.5 g of fannings per bag; pyramid bags ≈ 3 g). I found no brand-specific Twinings figure. Loose leaf ≈ 2 g per tsp, so **1 tsp loose ≈ 1 bag**. Bag tea (CTC/fannings) extracts faster and gets tannic sooner: shorten the steep. **Practical, unsourced.**

### 4.9 Cinnamon stick → ground cinnamon

- VA herb and spice conversions: **1 stick (1½ in) ≈ ½ tsp ground** (≈ 1.3 g). By weight, a 3 g stick ≈ 1 tsp ground (2.6 g), which matches the VA rule within stick-size variation.
- Ground cinnamon **clouds the infusion**, leaves a muddy sediment, and cassia can turn slimy/mucilaginous. Use sticks, or filter through paper. **Practical knowledge, unsourced.**

### 4.10 White sugar → cane / brown / beet sugar

- **Beet and cane white sugar are both ≈ 99.8 % sucrose**: **1 : 1**.
- **Brown sugar** (FDC 168833) is 94.6 % sucrose + 2.5 % invert sugar + 1.3 % water, so sweetness per gram is ≈ 0.97 and the swap is **1 : 1**. Molasses flavour comes along.
- **Raw/turbinado/"cane sugar" crystals: 1 : 1** by weight; by volume coarser crystals weigh slightly differently (**unsourced**).

### 4.11 Volume a solid adds to the liquid ("displacement")

| Solid | ml added per g | Basis |
|---|---|---|
| Sucrose, dissolved | **0.63** | Apparent specific volume of sucrose in water ≈ 0.632 cm³/g at 25 °C (Pharmaceutical Sciences 2018, sucrose in aqueous cosolvent mixtures). Solid crystal density 1.59 → 0.63 ml/g is the dissolved value. ≈ Same in 40 % ethanol (**assumption**) |
| Honey (dissolved) | **≈0.69** (bulk 0.70 from 1.43 g/ml) | derived: 0.171 ml water + 0.82 g sugars × 0.63 |
| Agave | **≈0.71** | 1.40 g/ml bulk |
| Maple syrup | **≈0.72** (bulk 0.75 from 1.33 g/ml) | derived as for honey |
| Fresh fruit and berries | **≈0.95** (range 0.83–1.05) | True density: cherries ≈ 1.21 g/cm³, apples ≈ 0.95 (MDPI *Foods* 2025, 14(14):2521). Berries ≈ 1.0–1.1 (**estimate**). Apples and pears float (internal air) |
| Dried fruit | **≈0.75** (density ≈ 1.3–1.4) | **unsourced estimate**. Dried fruit then absorbs liquid: the level hardly changes, but ≈ 0.5–1 ml/g of liquid ends up inside the fruit and is lost from the yield |
| Whole spices | **≈0.8–1.0** | **unsourced estimate**. Negligible at a few grams |
| Coffee beans, roasted | **≈1.4–1.6** initially (roasted bean density ≈ 0.65–0.7 g/cm³) | **unsourced estimate**. Beans then soak up ≈ 1 ml/g |
| Coconut flakes | **≈0.9–1.0** solid volume | **unsourced estimate**. Flakes retain ≈ 2–3 g liquid per g after straining, which cuts yield noticeably |

### 4.12 Thermal expansion of 40 % ABV, 20 °C → 57 °C

- **≈ +2.7 to +3.0 % volume (use 2.9 %).** Derived, partly extrapolated:
  - 40 % vol = 33.4 wt % ethanol.
  - Engineering ToolBox density table: 30 wt % goes 960 → 941 kg/m³ and 40 wt % goes 942 → 920 kg/m³ from 10 to 40 °C. Interpolated to 33.4 wt %, the slope is −0.667 kg/m³ per K, i.e. β ≈ 7.0 × 10⁻⁴ K⁻¹ near 25 °C. A linear 37 K step gives 2.6 %.
  - β rises with temperature: water's β roughly doubles between 25 and 57 °C, while ethanol's stays ≈ 1.1 × 10⁻³. That pushes the total to ≈ 2.8–3.0 %.
- For comparison, pure water over the same span: 998.2 → 984.7 kg/m³ (+1.4 %).
- OIML/EU alcoholometric tables stop at 40 °C, so the 57 °C point is an extrapolation. A 1 L jar warmed to 57 °C gains ≈ 29 ml.

---

## Sources (main)

**Jars**
- Uline spec sheets RS-17490 (8 oz), RS-17491 (16 oz), RS-17492 (32 oz), RS-19695 (4 oz): https://img.uline.com/is/content/uline/RS-17491pdf (etc.)
- Fillmore Container product pages J60000, J61000, J62000, J66000, J67000, J68100: https://www.fillmorecontainer.com/j68100-case6ball-kerr.html (etc.)
- WebstaurantStore Ball listings 52768100, 52767000, 52762000, 52761000, 52766000, 52765500
- Uline Ball category page (opening diameters): https://www.uline.com/BL_8192/Ball-Glass-Canning-Jars
- Healthy Canning, jar sizes: https://www.healthycanning.com/jar-sizes/
- Ace Hardware, Ball gallon super wide mouth: https://www.acehardware.com/p/6078397
- Target / HEB Q&A (Ball: capacity measured to the rim)
- GOST 5717.2-2003: https://rosgosts.ru/file/gost/55/100/gost_5717.2-2003.pdf ; https://meganorm.ru/Data/42/4286.pdf

**Food weights and composition**
- USDA FoodData Central (FDC ids listed inline), via api.nal.usda.gov
- King Arthur ingredient weight chart: https://www.kingarthurbaking.com/learn/ingredient-weight-chart
- Viet World Kitchen, pho spice primer (cinnamon stick weights)
- VA herb and spice conversions PDF: https://www.va.gov/files/2023-09/Herb%20and%20Spice%20conversions.pdf
- Penniston et al. 2008, citric acid in lemon/lime juice: https://pubmed.ncbi.nlm.nih.gov/18290732/
- Compound Interest, chemistry of cherries (sour cherry TA)

**Substitutions and processing**
- Extension herb guidance: Oregon State, Ohio State (HYG-5520), UVM, Penn State, UMaine, MSU, Alabama ACES
- Freezing guidance: UNH, UMaine 4383, Oklahoma State, NCHFP blog
- Colorado State PreserveSmart, apricot drying (6:1)
- America's Test Kitchen, freezing raspberries; da Silva et al. (IIR), strawberry drip loss
- Sweetness: OpenStax Organic Chemistry "Sweetness"; Wikipedia "Fructose"
- Sucrose apparent specific volume: Pharm Sci 2018 (ps.tbzmed.ac.ir PHARM_4039)
- True Lemon: Sam's Club, Publix, truecitrus.com listings
- Engineering ToolBox ethanol–water densities; OIML R22 / OIV tables; Canadian Alcoholometric Laboratory Table 1996

---

## Bitterness

When an ingredient turns an infusion bitter (`bitter` in `site/ingredients.json`). Research date: 2026-12-22. "Limit" is `bitter.days` at room temperature; "prep" means it depends on preparation, not time. Published times vary widely and mostly give how long to infuse, not when bitterness starts, so treat the limits as a prompt to taste. Every ingredient not listed is `false`.

| Ingredients | Limit | Basis |
|---|---|---|
| `mandarin` | 7 days | Recipe 1 (5–7 days, warns about pith) |
| `lemon-zest`, `lime-zest`, `orange-zest`, `grapefruit-zest` | 14 days | Sources: limoncello zest steeps 1 week ([ATK](https://www.americastestkitchen.com/recipes/13466-limoncello)) to 2–4 weeks ([Tasting Table](https://www.tastingtable.com/688494/limoncello-recipe)), which blames pith, not time. The two-week limit is an estimate within that range; recipe 32 removes zest after a week |
| `dried-citrus-peel` | 7 days | Estimate: half of fresh zest |
| `earl-grey-tea` | 2 h | Recipes 24 (15–30 min) and 44 (1.5–2 h); green tea in vodka 3–6 h, more tannin with time ([Alcohol Professor](https://alcoholprofessor.com/blog-posts/how-to-infuse-vodka)) |
| `tea-bag` | 1 h | Substitute note of `earl-grey-tea` (30–45 min) |
| `coffee-beans` | 5 days | Source: about 3 days, too strong by day 5 ([Art of Manliness](https://www.artofmanliness.com/culture/food-drink/how-to-make-diy-infused-vodka/)); recipe 9 runs 5–10 days |
| `cacao-nibs` | 14 days | Mixed: a home brewer reports astringency past 4–5 days, another none after two weeks ([AHA forum](https://forum.homebrewersassociation.org/t/cacao-nibs-and-vodka/26621)). Set to recipe 27's upper limit |
| `oak-chips` | 14 days | Source: taste every 2–3 days after the first week, over-oaking is tannic and permanent ([oak chips guide](https://aging-whiskey-with-oak-chips.pages.dev/)); two weeks is an estimate |
| `walnut-membrane` | 5 days | Recipe 36 (3–5 days). Other recipes run 5–14 days ([drinkings.ru](https://drinkings.ru/nastoiki/na-peregorodkah-greczkogo-oreha.html)) |
| `mint` | 4 days | Sources: herbs about 2 days ([Alcohol Professor](https://alcoholprofessor.com/blog-posts/how-to-infuse-vodka)) or 3–7 days ([Eat Healthy 365](https://eathealthy365.com/how-to-properly-infuse-vodka/)); mint and dill follow recipes 16 and 29 |
| `basil`, `dill` | 3 days | Sources: herbs about 2 days ([Alcohol Professor](https://alcoholprofessor.com/blog-posts/how-to-infuse-vodka)) or 3–7 days ([Eat Healthy 365](https://eathealthy365.com/how-to-properly-infuse-vodka/)); mint and dill follow recipes 16 and 29 |
| `rosemary` | 5 days | Source: about 5 days ([A Nerd Cooks](https://anerdcooks.com/rosemary-infused-vodka/)); recipe 28 (3–5 days) |
| `tarragon` | 5 days | Recipe 37 |
| `thyme` | 14 days | Recipe 39 (bitter past two weeks) |
| `caraway-seed` | 10 days | Recipe 35 (7–10 days, harsh when overdone) |
| `dried-herbs` | 3 days | Estimate: sooner than fresh herbs |
| `rose-petals` | 2 days | Source: 36–48 h ([Wild Food UK](https://www.wildfooduk.com/wild-food-recipes/rose-petal-vodka/)); the bitter white base is general knowledge |
| `cinnamon-stick` | 7 days | Source: 3–5 days, over-infused spices turn bitter ([The Spice House](https://www.thespicehouse.com/blogs/news/how-to-make-infused-spirits)); a week is an estimate |
| `clove`, `star-anise`, `cardamom`, `allspice`, `coriander-seed`, `fennel-seed`, `anise-seed` | 14 days | Estimate from the recipes' 10–15 days; hard spices can take up to a month ([Eat Healthy 365](https://eathealthy365.com/how-to-properly-infuse-vodka/)), but over-infused spices turn bitter ([The Spice House](https://www.thespicehouse.com/blogs/news/how-to-make-infused-spirits)) |
| `juniper` | 3 days | Source: 24 h plus 12–24 h with the other botanicals, bitter past about 48 h ([Cocktail Society](https://cocktail-society.com/spirits/how-to-make-gin-at-home/)); recipe 19 (2–3 days) |
| `butterfly-pea-flower` | 3 h | Recipe 45 (2–3 h) |
| `blood-orange` | 10 days | Source: slices for about two weeks ([Riverford Wicked Leeks](https://wickedleeks.riverford.co.uk/lifestyle/make-your-own-blood-orange-gin)); the pith turns it bitter sooner, so recipe 47 runs 7–10 days and tastes from day 5 |
| `elderflower` | 5 days | Source: about a week until pale yellow ([Discover Wildlife](https://www.discoverwildlife.com/garden-advice/how-to/make-things/how-to-make-elderflower-gin)); green stems are bitter (general knowledge), recipe 49 runs 2–5 days |
| `hibiscus` | 2 days | Source: 2–3 days ([Taste](https://taste.co.za/recipes/hibiscus-perfumed-gin)); acid and tannin keep building, recipe 50 runs 1–2 days |
| `blackberry` | 90 days | Recipe 33 (2–3 months) |
| `sour-cherry`, `sweet-cherry`, `plum`, `apricot`, `sloe`, `damson` | prep | General knowledge: stones hold amygdalin; recipes 4, 13, 22 remove them and 41 and 46 say not to crush them. Untreated apricot stones and apple cores can taste bitter ([Meduza](https://meduza.io/cards/kak-nauchitsya-gotovit-nalivki)) |
| `apple`, `pear`, `quince` | prep | Recipes 12, 21, 26 remove the core; see the stones row for apple cores |
| `pomegranate`, `grapefruit-pulp` | prep | Recipes 25 and 28 remove membranes and pith |
| `cucumber`, `pine-nut`, `caramelized-sugar` | prep | General knowledge |
