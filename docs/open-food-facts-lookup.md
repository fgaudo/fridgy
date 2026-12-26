# Design: naming a scanned product from Open Food Facts

The code is the page that adds products (`src/app/children/add-products/`, the lookup in `name.ts`, the scanner in
`scanner.ts`), the lookup `src/infrastructure/product-lookup/`, the camera `src/infrastructure/barcode-camera/` with its
native module, the client `src/infrastructure/product-lookup/open-food-facts/` and the cache `src/infrastructure/storage/barcodes.ts`.
The category a product's tags give is [`product-category.md`](product-category.md)'s. Read [`AGENTS.md`](../AGENTS.md),
the `add-service` and `add-program` skills and the guide of the runtime, `node_modules/@fgaudo/effect-tea/site/guide/`,
before changing them. The page's layout is [`add-products.md`](add-products.md), its motion [`motion.md`](motion.md).
Every fact about the Open Food Facts API below was checked against the live server on 2026-10-27 with `curl`, and the
request with its tags on 2026-12-05. Re-check what the code relies on (marked **verified**) before trusting it: the API
may have moved.

## What it does

A scanned barcode is looked up on Open Food Facts, and the answer is cached in the app's SQLite database. The name
field, emptied by the scan, takes the product's name when the product is known, and the lookup answers its category too.
When it is unknown or the lookup fails, the field stays empty, for the user to type the name. Out of scope: product
images, nutrition data, contributing products to Open Food Facts, looking up a typed barcode, a column linking a stored
product to its barcode (see "Later").

## Decisions

- **The name is blocked while the lookup runs**, with a cancel in the field. The lookup is a state of the page
  (the phase `LookingUp { barcode }`), as the runtime's guide asks of an operation. The page's state keeps only the
  answer (`lookup: Idle | Found { url } | NotFound { barcode } | Failed`). `update` rejects "Add", the scan and the
  name while looking, instead of the view withholding them, so that a product is never added under a name about to
  be replaced. The date takes its digits meanwhile: it is typed while the name comes (`add-products.md`, "The
  lookup").
- **A scan empties the name**, and only a product found fills it. A barcode is no name anyone recognizes a
  product by. A name typed before the scan, kept after an unknown product, could be added by a tap made before the
  user read the answer. An empty name cannot be added at all.
- **The answer is told in the field's supporting text, never in the error's colors.** Material's error state says
  that the field's content is wrong, and a product unknown to Open Food Facts is an ordinary outcome. The barcode is
  in the text while looking it up and when it is unknown, so that a misread code shows.
- **The lookup is a subscription, keyed by the barcode** (`Lookup { barcode }`, which the root's tests hear as
  `AddProducts › Lookup`). Work that must stop when the state no longer wants it is a subscription, not a command:
  it stops when the user cancels or leaves the page. Cancelling returns to `Editing`. The runtime interrupts the
  subscription, which aborts the request, and nothing it sent reaches `update` afterwards: no stale answer needs
  handling. While it looks up, the name field takes no input: the model holds no `nameTyped` there, and a key typed
  in a frame drawn before is rejected.
- **The invariant** `update` keeps and the subscription relies upon: while `lookup` is not `Idle`, the name
  field's text is the one the lookup left there (the found name, or none). Every other change of the name resets
  `lookup` to `Idle`, a `NameTyped` included, unless it brings the name already there. A product added empties the
  name, and so resets `lookup`.
- **`LookedUp` for a barcode not being looked up is a defect**: only the subscription sends it, while its key is
  in the state, so a mismatch cannot happen in a running program.
- **The timeout is 5 seconds** (`TIMEOUT` in the client), with no retry. A second request a second later rarely
  helps and counts against the rate limit, and the cancel is there for a slower network. Scanning again retries.
- **The name is the first brand, then the name, unless the name already says the brand** (`composeName`, a pure
  function of `name.ts`): `Barilla` + `Spaghetti n.5` gives `Barilla Spaghetti n.5`; `Nutella` + `Nutella` gives
  `Nutella`; `Coca cola` + `Coca cola can` gives `Coca cola can`. The quantity is not used. The result goes through
  `Product.make` like a typed name: it is not assumed valid.
- **The cache stores the raw fields** (name, brands, quantity, language, the two lists of tags), not the composed name
  nor the category, so that the composition and the mapping may change without refetching. A `found` row is served
  whatever its age, a `not_found` row for `NOT_FOUND_DAYS` (7) from its lookup, and never before it: one from the
  future was written while the phone's date was ahead, and is asked again. A failure is never cached. A `found` row
  with a blank name, which no version writes, is a miss. The cached name stays in the language of the lookup even if
  the device's language changes later: accepted, the name is editable.
- **The cache's table is created by the first migration** (`0000001_create_db`). A change to it follows the
  migrations' rule (the `add-service` skill, "Migrations").
- **Tracing headers are turned off by the client itself** (`HttpClient.TracerPropagationEnabled` provided around
  the request): `b3` and `traceparent` would tell the server what it does not need. It is the client's, not the
  entrypoint's: the reference is read from the fiber that sends the request, a subscription's, which a layer
  provided to `App.layer` does not reach. The entrypoint provides only `FetchHttpClient.layer`.
- **Effect's `effect/http` module** (`HttpClient`, `FetchHttpClient`), marked `@stability unstable`, may be used:
  the app already depends on unstable modules.
- **The app identifies itself** as the API's docs ask. The client sends one header, `User-Agent:
  Fridgy/<version> (<owner's email>)`, the email being the contact Open Food Facts asks for. It also sends the query
  parameters `app_name=fridgy` and `app_version=<version>`. `<version>` is `package.json`'s.
- **Reads go to the production API, in development too**: the staging server needs basic auth, and reads at this
  volume do not need it. The base URL is configured (`openFoodFacts.baseUrl`), for tests and a future staging run.

## The Open Food Facts API, as verified

Endpoint: `GET https://world.openfoodfacts.org/api/v2/product/<code>` with query parameters. Everything below is
**verified** unless marked otherwise.

- **Found**: HTTP 200, body `{"code":"8076800195057","product":{...},"status":1,"status_verbose":"product found"}`.
- **Not found**: body `{"code":"20267422","status":0,"status_verbose":"product not found"}`, no `product` key.
  Recorded first as HTTP 200. On the same day, with `fields`, `app_name` and `app_version`, the server answered
  **HTTP 404** with that body (verified with `curl` and with the client itself). The client accepts both: it
  decodes `status` from the JSON of a 2xx or a 404 alike.
- **A non-numeric code** (`/product/abc`) answers HTTP 200 with `"code":""` and no product: the client never sends
  one.
- **`fields`** selects the keys of `product`. Without it a product is about 135 KB. With
  `fields=product_name,product_name_it,brands,quantity,food_groups_tags,categories_tags` it was 350 to 650 bytes on
  five products read on 2026-12-05; a product with twenty categories or more is near a kilobyte. The client always
  sends `fields`.
- **`food_groups_tags` and `categories_tags`** are arrays of texts, on every product read on 2026-12-05. What they
  hold is [`product-category.md`](product-category.md)'s, "The Open Food Facts API, as verified".
- **`lc` does not localize `product_name`**: with `lc=it`, `product_name` stays in the product's main language
  (`"lang":"en"`, `"product_name":"Spaghetti Nº5"`), and the Italian name is the separate key `product_name_it`.
  The client requests both `product_name_<lang>` and `product_name`, and prefers the first.
- **Every key of `product` may be missing or empty**, `product_name` included (products are crowd-sourced): a
  product without a name is unknown to the page. `brands` is a comma-separated list (`"Nutella, Ferrero"`).
  `quantity` is free text (`"400 g e"`, `"355g"`).
- **Code normalization by the server** (and in its docs, "Barcode Normalization"): codes of 9 to 12 digits are
  padded with leading zeros to 13 (`049000006346` and `0049000006346` answer the same product, with
  `"code":"0049000006346"`). Codes of 7 digits or fewer are padded to 8. Codes of 8 and 13 digits stay as they are.
  The response's top-level `code` is the normalized one. `normalizeCode` in the client does the same. It strips the
  leading zeros first, so that `'00012345'` and `'12345'` are one key (the server answered `"code":"00012345"` for
  `12345`). Its result is the cache's key and the product page's code.
- **CORS**: `Access-Control-Allow-Origin: *`; the preflight (`OPTIONS`) answers 204. The allowed request headers
  are `DNT, User-Agent, X-User-Agent, X-Requested-With, If-Modified-Since, Cache-Control, Content-Type, Range,
  If-None-Match, Authorization`: **not** `b3` nor `traceparent`.
- **Identification**: the docs ask every app for a `User-Agent` of the form `AppName/Version (contact email)`. The
  request still succeeds without one (verified with `curl -A ""`). `Accept: application/json` is not needed: the
  server answers JSON with `Content-Type: application/json`.
- **Rate limits** (docs, not testable): 15 requests per minute per IP for product reads, 10 for searches. An IP
  that exceeds them may be banned. A global overload answers 503 for everyone. The limit is per phone, since the
  phone calls the API directly.
- **Staging** `https://world.openfoodfacts.net` needs HTTP basic auth `off:off`.
- **Licence**: database under the ODbL, contents under the DbCL, images under CC BY-SA. Reusers must name the
  licence and attribute Open Food Facts with a link to <https://openfoodfacts.org>, and link the product's page
  when showing a specific product's data.

## The user's experience

On the page that adds products, after a scan:

1. The scanner's dialog closes with a vibration, the name field is emptied, and its supporting text (the line
   under the field) says `Looking up <barcode>…`. The digits typed stay. Until the answer comes, the name is
   blocked. The field is drawn disabled. Its trailing place holds the circular progress indicator with a close
   icon inside it, "Cancel lookup". "Add" and "Scan" are off. The keypad takes digits. The app bar's close button
   and the back button leave the page as always. The cancel stops the lookup: the name stays empty, and the page
   works again. The lookup gives up after 5 seconds (step 4).
2. **Known product**: the field shows the product's name, and its category, when its tags give one, as the
   field's leading icon. The supporting text says `From Open Food Facts`, where "Open Food Facts" links to the
   product's page (`https://world.openfoodfacts.org/product/<normalized code>`). The text stays until the name is
   edited, cleared or replaced by another scan. The icon stays while the name is edited, until it is emptied
   (`add-products.md`, "The name").
3. **Unknown product**: the name stays empty. The supporting text says
   `<barcode> isn't on Open Food Facts. Type the name`.
4. **Lookup failed** (offline, timeout, server error, bad answer): the name stays empty. The supporting text says
   `Couldn't reach Open Food Facts. Type the name`. The barcode is left out: it is not the cause.
5. Once the lookup has answered or was cancelled, "Add" works as before the scan, once there is a name.

The supporting line has other texts when no lookup's applies (`supportingOf` in `name.ts`). While there is no name
and the device can scan, it says how a name comes: "Type it, or scan its barcode with [Scan]." (`add-products.md`).
When the camera is unavailable, it says "Camera not available. Type the name". A lookup's text comes from a scan,
which needs the camera, so the two rarely meet. When they do, after the camera failed on a later opening, the
lookup's text wins. The line stays in the layout even when empty, so that a text appearing moves nothing.

The product's link is a `Text` with the role `link`. Its press sends `LinkPressed`, whose command `OpenLink` opens
the page through the `links` service, as About's links do.

## The lookup, from the scan to the cache

- **The camera** offers the digits of an EAN-8 or an EAN-13 only. A UPC-A and a UPC-E arrive as the EAN-13 they
  stand for (see "Barcodes"). The program and the service never see anything else. The lookup's adapter still
  answers `None` to a barcode that is not digits, without a request, defensively.
- **The service** `ProductLookup` is a one-off read, an `Effect`, not a `Source`. It answers `Some(found)` with the name
  in the device's language when Open Food Facts has it, else in the main one, the first brand, the category its tags
  give, if any, and the product's page. It answers `None` when the product is unknown or has no name, and fails with
  `ProductLookupError` when the answer cannot be had. The device's language is the first subtag of `navigator.language`
  (`it-IT` → `it`), or of `Intl`'s locale where `navigator` has no `language`. React Native's `navigator` has none (it
  holds only `product`), so on the phone the language is `Intl`'s. The client sends English for anything that is not 2
  or 3 lowercase letters.
- **The adapter** (`product-lookup.open-food-facts.ts`) reads the cache under the normalized code first. A read
  failure is logged and treated as a miss. It asks the client only on a miss or a stale `not_found` row. It writes
  the answer back: a write failure is logged, and the answer returned anyway. It fails without writing when the
  request fails. Its `layer` leaves `SqlClient` and `HttpClient` out, as both have alternatives. `layerOnClient`
  takes a given `OpenFoodFacts`, for its test's fake server.
- **The client** (`OpenFoodFacts`, on `HttpClient`) is the only module that knows the API's shape. It holds the
  request (`fields`, `app_name`, `app_version`, the `User-Agent` header), the timeout, and the decoding of a 2xx
  or a 404. Any other status, a body that is not JSON (such as an HTML error page from a proxy), or one that is not
  the API's, is an `OpenFoodFactsError`. A field of the product that is not a text (`null`, a number), which the API
  does not promise against, is read as missing, as the tags are read as no list: it never fails the others. It builds `productUrl` on the configured base URL. It logs the request's
  code at `debug`, and a product found or not at `info`, never the whole body. Its `Product` carries every
  non-blank brand in the server's order, of which the adapter takes the first, and the two lists of tags as they
  came. A tag key missing, or one that is not a list of texts, is an empty list: the tags never fail the name. The
  function from the tags to a category, `categoryOf`, is beside the client (`category.ts`), and the adapter calls it
  on an answer as on a cached row.
- **The cache** (`BarcodeCache`, the table `barcode_lookup`, one row per normalized code) stores the status, the raw
  name, brands and quantity, the language the name was asked in, the two lists of tags as JSON arrays, and when it was
  looked up. Nothing reacts to the table.

## Barcodes: what the scanner reports

The camera is a native module of the app (`android/app/src/main/java/net/gaudo/fridgy/barcodecamera`). CameraX
1.6.2 frames the back camera, and zxing-cpp 3.1.1 reads each frame for an EAN-13, an EAN-8, a UPC-A or a UPC-E,
keeping only the latest frame when a read is slow. Both are under Apache-2.0, and read on the phone, with no Play
services. Google's ML Kit, which the libraries of React Native's cameras read with, ships under Google's terms,
which an AGPL app cannot pass on (decided on 2026-10-30).

The module sends each code read as an event, for as long as the camera's `barcodes`
(`barcode-camera.react-native.ts`) are observed: the scanner's subscription, while the scanner's dialog is open. A
code read again in a row is sent once. The view draws only where the camera shows (`BarcodeCameraPreview`), so the
codes never pass through it. The first code read closes the scanner. The camera's permission is asked by `start`,
the first time the scanner opens in a visit of the page. A refusal fails the stream, and the scanner says
`Camera not available. Type the name`.

Android recreates the activity on a change of the theme or of the font size, and the scanner outlives it:

- CameraX is bound to a lifecycle of the module, not to an activity. It is started while React Native's host is
  resumed, whichever activity that is. An activity's lifecycle ends with it, and CameraX then closes the camera
  with no error, for good.
- The answer to the permission's dialog reaches the activity in front, a new one if it was recreated meanwhile.
  `MainActivity` hands it to the module. React Native keeps a request's listener on the activity that asked, which
  the new one does not have.
- The JavaScript stops the camera however `start` ends, and `start` can be interrupted. A stop makes the module
  open nothing, should the permission or CameraX answer later.

The codes come as zxing-cpp gives them, which is what Open Food Facts reads:

- an EAN-13 and an EAN-8 as the digits printed under the bars, check digit included;
- **a UPC-A as an EAN-13**, with its leading 0, and **a UPC-E as the EAN-13 of the UPC-A it compresses**
  (`ODMultiUPCEANReader.cpp`: `"0" + ConvertUPCEtoUPCA`, as ISO/IEC 15420 asks).

## Attribution and privacy

- The About page says `Product names and categories from Open Food Facts, under the Open Database License.`, with "Open
  Food Facts" linking to <https://openfoodfacts.org> and "Open Database License" to
  <https://opendatacommons.org/licenses/odbl/1-0/>. The licenses list is generated from the packages and cannot carry
  it.
- The supporting text `From Open Food Facts`, with the product's link, is the per-product attribution.
- `README.md` and `PRIVACY.md` say that scanning sends the barcode, the phone's language and its IP address to Open
  Food Facts, and that nothing else leaves the phone.
- The local cache is a derivative database that is never distributed: the ODbL's share-alike asks nothing of it.
  The app's source is public anyway.

## Verified, and not

The client against the recorded answers, the mapping of the tags to a category, the adapter's cache rules under
`TestClock`, the page and the root's scenarios are tested (`bun test`).

In the emulator on 2026-10-30 (API 37, the release build, the host's webcam as the back camera): the camera's
permission is asked on the first opening of the scanner. A refusal shows `Camera not available. Type the name`.
Once granted, the camera shows in the frame in about two seconds. `8076800195057`, shown on a screen, is read and
named "Barilla Spaghetti Nº5", `From Open Food Facts`. The UPC-E `04963406` is looked up as `0049000006346` and
named "Coca cola can cokes LG". The UPC-E `04252614`, unknown, shows `0042100005264 isn't on Open Food Facts. Type
the name`. In airplane mode, `3017620422003` shows `Couldn't reach Open Food Facts. Type the name`.

In the emulator on 2026-12-04 (API 37, the release build, the virtual scene as the back camera): with the scanner
on, a change of the theme and one of the font size to 200% each leave the preview drawn, and CameraX opens the
camera again with its two streams, the preview and the analysis. Before the fix the camera stayed closed, the
frame black. With the permission's dialog up, a change of the theme, then "While using the app", opens the
camera; "Don't allow" shows `Camera not available. Type the name`. Before the fix the scanner stayed black, and
opened again it stayed so until the app restarted. Home, then back, closes the camera and opens it again, with no
error. Not seen: a code read after a recreation, which the virtual scene cannot show (its posters,
`-virtualscene-poster`, were in none of the views tried). CameraX takes about six seconds to open the first time
there.

Not yet tried: a phone's own camera. The preview leaves a dark band above and below the webcam's picture, which may
be the emulator's frame.

## Later, not in this change

- Looking up a typed name of 8, 12 or 13 digits (with a valid check digit): makes the feature usable on phones
  without a camera. Needs a debounce, and the rate limit in mind.
- Names remembered per barcode, after the release and only if typing unknown products proves a nuisance.
  Discussed on 2026-10-29: a checkbox under the field, `Remember this name for <barcode>`, unticked by default,
  when the name is not Open Food Facts' (unknown, or found and edited). The name is stored when the product is
  added. Never remembered implicitly: a name may hold a one-off note (`2 milk`). The remembered name wins over
  Open Food Facts (a choice of the user's, instant and offline). `Your name for this barcode · Forget` under the
  field, where `Forget` deletes it and looks the barcode up. No page to manage them until use asks for one.
- A retry action on `Failed`.
- Refreshing `found` rows older than some months, serving the stale row when the refresh fails.
- Storing the barcode with the product, for images or a later re-lookup.
