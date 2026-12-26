# Design: naming a scanned product from Open Food Facts

The page that adds products (`src/app/children/add-products/`, the lookup in `name.ts`, the scanner in `scanner.ts`),
the lookup `src/infrastructure/product-lookup/` with its client `open-food-facts/`, the camera
`src/infrastructure/barcode-camera/` with its native module, and the cache `src/infrastructure/storage/barcodes.ts`. The
category a product's tags give is [`product-category.md`](product-category.md)'s; the page's layout,
[`add-products.md`](add-products.md)'s. Read [`AGENTS.md`](../AGENTS.md), the `add-service` and `add-program` skills and
the guide of the runtime, `node_modules/@fgaudo/effect-tea/site/guide/`, before changing them. The facts about the API
were checked against the live server on 27 October 2026 with `curl`, and the request with its tags on 5 December 2026:
check again what the code relies on before trusting it.

## What it does

A scanned barcode is looked up on Open Food Facts, and the answer is cached in the app's database. The name field,
emptied by the scan, takes the product's name when it is known. When it is unknown or the lookup fails, the field stays
empty, for the user to type the name. Out of scope: product images, nutrition data, contributing products.

## Decisions

- **The name is blocked while the lookup runs**, with a cancel in the field. The lookup is a phase of the page
  (`LookingUp { barcode }`), and `update` rejects "Add", the scan and the name meanwhile, so that a product is never
  added under a name about to be replaced.
- **A scan empties the name**, and only a product found fills it. A barcode is no name anyone recognizes a product by. A
  name typed before the scan, kept after an unknown product, could be added by a tap made before the user read the
  answer.
- **The answer is told in the field's supporting text, never in the error's colors**: a product unknown to Open Food
  Facts is an ordinary outcome. The barcode is in the text while looking it up and when it is unknown, so that a misread
  code shows.
- **The lookup is a subscription, keyed by the barcode**: it stops when the user cancels or leaves the page, the request
  is aborted, and no stale answer reaches `update`. So `LookedUp` for a barcode not being looked up is a defect.
- **The invariant** is the type's: the answer is held with the name it left there (`Name`, in `name.ts`), the page of
  the product with the name found, `NotFound` and `Failed` with none. Every other change of the name drops it.
- **The timeout is 5 seconds** (`TIMEOUT` in the client), with no retry: a second request rarely helps and counts
  against the rate limit. Scanning again retries.
- **The name is the first brand, then the name, unless the name already says the brand** (`composeName`): `Barilla` +
  `Spaghetti n.5` gives `Barilla Spaghetti n.5`; `Coca cola` + `Coca cola can` gives `Coca cola can`. It goes through
  `Product.make` like a typed name.
- **The cache stores the raw fields** (name, brands, the two lists of tags), so that the composition and the mapping may
  change without asking again. A `found` row is served whatever its age, a `not_found` row for `NOT_FOUND_DAYS` (7) from
  its lookup, and never before it: one from the future was written while the phone's date was ahead. A failure is never
  cached. The name stays in the language of the lookup if the device's changes later: accepted, it is editable.
- **Tracing headers are turned off by the client itself** (`HttpClient.TracerPropagationEnabled` around the request):
  `b3` and `traceparent` would tell the server what it does not need. A layer provided to `App.layer` does not reach the
  fiber that sends the request, a subscription's.
- **Effect's `effect/http` module**, marked `@stability unstable`, may be used: the app already depends on unstable
  modules.
- **The app identifies itself** as the API's docs ask: the header `User-Agent: Fridgy/<version> (<owner's email>)`, and
  the query parameters `app_name=fridgy` and `app_version=<version>`.
- **Reads go to the production API, in development too**: the staging server needs basic auth. The base URL is
  configured (`openFoodFacts.baseUrl`).

## The Open Food Facts API, as verified

`GET https://world.openfoodfacts.org/api/v2/product/<code>`:

- **Found**: HTTP 200, body `{"code":"8076800195057","product":{...},"status":1,"status_verbose":"product found"}`.
- **Not found**: body `{"code":"20267422","status":0,"status_verbose":"product not found"}`, as HTTP 200 or, with
  `fields`, `app_name` and `app_version`, as **HTTP 404**. The client decodes `status` from a 2xx or a 404 alike.
- **A non-numeric code** answers HTTP 200 with `"code":""` and no product: the client never sends one.
- **`fields`** selects the keys of `product`: about 135 KB without it, a few hundred bytes with
  `fields=product_name,product_name_it,brands,food_groups_tags,categories_tags`, near a kilobyte for twenty categories.
- **`lc` does not localize `product_name`**, which stays in the product's main language: the Italian name is the
  separate key `product_name_it`. The client requests both, and prefers `product_name_<lang>`.
- **Every key of `product` may be missing or empty**: products are crowd-sourced. A product without a name is unknown to
  the page. `brands` is a comma-separated list (`"Nutella, Ferrero"`).
- **Code normalization** (the docs' "Barcode Normalization"): codes of 9 to 12 digits are padded with leading zeros to
  13, codes of 7 or fewer to 8. The response's top-level `code` is the normalized one. `normalizeCode` does the same,
  stripping the leading zeros first, so that `'00012345'` and `'12345'` are one key. Its result is the cache's key and
  the product page's code.
- **CORS**: `Access-Control-Allow-Origin: *`; the allowed request headers include `User-Agent`, and **not** `b3` nor
  `traceparent`.
- **Identification**: the docs ask every app for a `User-Agent` of the form `AppName/Version (contact email)`. The
  request succeeds without.
- **Rate limits** (docs): 15 requests per minute per IP for product reads, 10 for searches. An IP that exceeds them may
  be banned; a global overload answers 503. The phone calls the API directly, so the limit is per phone.
- **Staging**: `https://world.openfoodfacts.net`, HTTP basic auth `off:off`.
- **Licence**: database under the ODbL, contents under the DbCL, images under CC BY-SA. Reusers must name the licence,
  attribute Open Food Facts with a link to <https://openfoodfacts.org>, and link the product's page when showing a
  product's data.

## The user's experience

After a scan, the scanner closes with a vibration, the name is emptied, and the digits typed stay. The supporting text
says:

1. **While looking up**: `Looking up <barcode>…` (`add-products.md`, "The lookup and the scanner"). The close and back
   buttons leave the page.
2. **Known product**: `From Open Food Facts`, where "Open Food Facts" links to the product's page
   (`https://world.openfoodfacts.org/product/<normalized code>`), until the name is edited, cleared or replaced by
   another scan. The field shows the name, and the category's icon.
3. **Unknown product**: `<barcode> isn't on Open Food Facts. Type the name`.
4. **Lookup failed** (offline, timeout, server error, bad answer): `Couldn't reach Open Food Facts. Type the name`. The
   barcode is left out: it is not the cause.

With no lookup's text (`supportingOf` in `name.ts`), it says how a name comes, or that the camera is not available. A
lookup's text wins over the latter. The line stays in the layout even when empty, so that a text appearing moves
nothing.

## The lookup, from the scan to the cache

- **The service** `ProductLookup` answers `Some(found)`, with the name in the device's language when Open Food Facts has
  it, else in the main one, the first brand, the category if any, and the product's page; `None` when the product is
  unknown or has no name; `ProductLookupError` when the answer cannot be had. The device's language is the first subtag
  of `navigator.language`, or of `Intl`'s locale: React Native's `navigator` has none. The client sends English for
  anything that is not 2 or 3 lowercase letters.
- **The adapter** (`product-lookup.open-food-facts.ts`) reads the cache under the normalized code first, and asks the
  client only on a miss or a stale `not_found` row. A cache that cannot be read or written is logged, and the lookup
  goes on without it. A barcode that is not digits is `None`, without a request.
- **The client** (`OpenFoodFacts`) is the only module that knows the API's shape. Any status but a 2xx or a 404, and a
  body that is not the API's, is an `OpenFoodFactsError`. A field that is not a text is read as missing, and a tag key
  that is not a list of texts as an empty list: neither fails the others. It logs the request's code at `debug`, a
  product found or not at `info`, never the whole body.
- **The cache** (`BarcodeCache`, the table `barcode_lookup`) has one row per normalized code. Nothing reacts to it.

## Barcodes: what the scanner reports

The camera is a native module of the app (`android/app/src/main/java/net/gaudo/fridgy/barcodecamera`): CameraX 1.6.2
frames the back camera, and zxing-cpp 3.1.1 reads each frame for an EAN-13, an EAN-8, a UPC-A or a UPC-E, on the phone,
with no Play services. Both are under Apache-2.0. Google's ML Kit, which the libraries of React Native's cameras read
with, ships under terms an AGPL app cannot pass on.

The module sends the code of each frame read, for as long as the camera's `barcodes` are observed, by the scanner's
subscription. The adapter drops one read again in a row. The view draws only where the camera shows
(`BarcodeCameraPreview`). The first code read closes the scanner. The permission is asked by `start`, the first time the
scanner opens in a visit of the page; a refusal fails the stream, and the scanner says
`Camera not available. Type the name`.

The codes come as zxing-cpp gives them, which is what Open Food Facts reads: an EAN-13 and an EAN-8 as printed, check
digit included; a UPC-A as an EAN-13, with its leading 0; a UPC-E as the EAN-13 of the UPC-A it compresses
(`ODMultiUPCEANReader.cpp`).

Android recreates the activity on a change of the theme or of the font size, and the scanner outlives it:

- CameraX is bound to a lifecycle of the module, started while React Native's host is resumed, whichever activity that
  is. Bound to an activity's, it would close the camera with it, with no error, for good.
- The answer to the permission's dialog reaches the activity in front, a new one if it was recreated meanwhile:
  `MainActivity` hands it to the module. React Native keeps a request's listener on the activity that asked.
- The JavaScript stops the camera however `start` ends, and `start` can be interrupted. A stop makes the module open
  nothing, should the permission or CameraX answer later.

## Attribution and privacy

- The About page says `Product names and categories from Open Food Facts, under the Open Database License.`, with both
  linked (<https://openfoodfacts.org>, <https://opendatacommons.org/licenses/odbl/1-0/>). The licenses list is generated
  from the packages and cannot carry it. `From Open Food Facts`, with the product's link, is the per-product
  attribution.
- `README.md` and `PRIVACY.md` say that scanning sends the barcode, the phone's language and its IP address to Open Food
  Facts, and that nothing else leaves the phone.
- The local cache is a derivative database that is never distributed: the ODbL's share-alike asks nothing of it.

## Verified, and not

Seen in the emulator (API 37, the release build): on 30 October 2026, with the host's webcam, the permission, a refusal,
`8076800195057` read and named, the UPC-E `04963406` looked up as `0049000006346`, an unknown code, and a lookup in
airplane mode; on 4 December 2026, with the virtual scene, the scanner across a recreated activity, its permission's
dialog up too.

Not yet tried: a phone's own camera, and a code read after a recreation, which the virtual scene cannot show. The
preview leaves a dark band above and below the webcam's picture, which may be the emulator's frame.

## Later

- Looking up a typed name of 8, 12 or 13 digits (with a valid check digit), for phones without a camera. Needs a
  debounce, and the rate limit in mind.
- Names remembered per barcode, only if typing unknown products proves a nuisance (29 October 2026): a checkbox under
  the field, `Remember this name for <barcode>`, unticked by default, when the name is not Open Food Facts'. Never
  remembered implicitly: a name may hold a one-off note (`2 milk`). The remembered name wins over Open Food Facts.
  `Your name for this barcode · Forget` under the field deletes it and looks the barcode up. No page to manage them
  until use asks for one.
- A retry action on `Failed`.
- Refreshing `found` rows older than some months, serving the stale row when the refresh fails.
- Storing the barcode with the product, for images or a later re-lookup.
