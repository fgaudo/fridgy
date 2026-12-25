import { Database } from 'bun:sqlite'
import * as EffBun from '@effect/platform-bun'
import * as Arr from 'effect/Array'
import * as ConfigProvider from 'effect/ConfigProvider'
import * as Console from 'effect/Console'
import * as Cli from 'effect/cli'
import * as Data from 'effect/Data'
import * as DateTime from 'effect/DateTime'
import * as Effect from 'effect/Effect'
import * as FS from 'effect/FileSystem'
import * as FetchHttpClient from 'effect/http/FetchHttpClient'
import * as HttpClient from 'effect/http/HttpClient'
import * as HttpClientResponse from 'effect/http/HttpClientResponse'
import * as Layer from 'effect/Layer'
import * as Opt from 'effect/Option'
import * as Path from 'effect/Path'
import * as Process from 'effect/process'
import * as Schedule from 'effect/Schedule'
import * as Schema from 'effect/Schema'
import * as Stream from 'effect/Stream'
import * as Woff2 from 'wawoff2'
import type * as Category from '#domain/category.ts'
import { Entries } from '#infrastructure/licenses/licenses.ts'
import { categoryOf } from '#infrastructure/product-lookup/open-food-facts/category.ts'
import {
  OpenFoodFacts,
  type OpenFoodFactsError,
  USER_AGENT,
} from '#infrastructure/product-lookup/open-food-facts/open-food-facts.ts'
import * as StorageCheck from '#infrastructure/storage/check.ts'
import { ProductExpirationSchema, ProductSchema, SettingSchema } from '#infrastructure/storage/schema.ts'
import * as Day from '#libs/dates/day.ts'
import * as Licenses from './licenses.ts'
import * as OffCheck from './open-food-facts-check.ts'
import { colorResources, paletteModule, surface } from './palette.ts'

const root = Effect.gen(function*() {
  const path = yield* Path.Path
  return (...parts: ReadonlyArray<string>) => path.join(import.meta.dir, '..', ...parts)
})

class LicensesFailed extends Data.TaggedError('LicensesFailed')<{ readonly cause: unknown }> {}

class CommandFailed
  extends Data.TaggedError('CommandFailed')<{ readonly command: string; readonly exitCode: number }>
{}

/** Runs a command to its end, its output shown, failing on an exit code other than 0. */
const run = Effect.fn('run')(function*(command: string, args: ReadonlyArray<string>, cwd: string) {
  const child = yield* Process.ChildProcess.make(command, args, { cwd, stdout: 'inherit', stderr: 'inherit' })
  const exitCode = yield* child.exitCode
  if (exitCode !== 0) {
    return yield* new CommandFailed({ command: [command, ...args].join(' '), exitCode })
  }
}, Effect.scoped)

const LicensesJson = Schema.fromJsonString(Entries, { space: 4 })

/** Writes the entries, sorted by key, once each has a license the app may ship with. */
const writeEntries = Effect.fn('writeEntries')(
  function*(file: string, entries: ReadonlyArray<readonly [string, Licenses.Entry]>) {
    const resolve = yield* root
    const fs = yield* FS.FileSystem
    const refused = Licenses.disallowed(entries)
    if (refused.length > 0) {
      return yield* new LicensesFailed({
        cause: `Licenses the app may not ship with, or none (scripts/licenses.ts, ALLOWED):\n${refused.join('\n')}`,
      })
    }
    const sorted = [...entries].sort(([a], [b]) => a.localeCompare(b))
    const json = yield* Schema.encodeEffect(LicensesJson)(Object.fromEntries(sorted)).pipe(
      Effect.mapError((cause) => new LicensesFailed({ cause })),
    )
    yield* fs.writeFileString(resolve('src/infrastructure/licenses', file), `${json}\n`)
  },
)

// The npm packages the app ships: those Metro bundles from the entrypoint, read from its source map, and those of
// the icon fonts. React Native declares its build's tools as dependencies of its own, which the bundle leaves out.
const licensesCommand = Cli.Command.make(
  'licenses',
  {},
  Effect.fn('licensesCommand')(function*() {
    const resolve = yield* root
    const path = yield* Path.Path
    const fs = yield* FS.FileSystem
    yield* run('bun', [
      'x',
      'react-native',
      'bundle',
      '--platform',
      'android',
      '--dev',
      'false',
      '--entry-file',
      'src/entrypoints/native.tsx',
      '--bundle-output',
      'out/licenses.android.bundle',
      '--sourcemap-output',
      'out/licenses.android.bundle.map',
    ], resolve())
    const map = yield* Schema.decodeEffect(Licenses.SourceMap)(
      yield* fs.readFileString(resolve('out/licenses.android.bundle.map')),
    ).pipe(Effect.mapError((cause) => new LicensesFailed({ cause })))
    const entries = yield* Effect.forEach(
      new Set([
        ...Licenses.bundledPackages(map.sections.flatMap(({ map }) => map.sources)),
        ...Licenses.FONT_PACKAGES.map((name) => `node_modules/${name}`),
      ]),
      Effect.fn('readPackage')(function*(source) {
        const folder = path.resolve(resolve(), source)
        const pkg = yield* Schema.decodeEffect(Licenses.PackageJson)(
          yield* fs.readFileString(path.join(folder, 'package.json')),
        ).pipe(Effect.mapError((cause) => new LicensesFailed({ cause: `${folder}: ${cause}` })))
        const licenseText = yield* Effect.transposeOption(
          Opt.map(
            Licenses.licenseFile(yield* fs.readDirectory(folder)),
            (file) => fs.readFileString(path.join(folder, file)),
          ),
        )
        return Licenses.npmEntry(pkg, licenseText)
      }),
    )
    yield* writeEntries('licenses.npm.generated.json', entries)
  }),
)

// The Java and Kotlin libraries Gradle packages into the release, as AboutLibraries reads them from their POMs. It
// runs Gradle, which needs Android's SDK and `JAVA_HOME`, so it is a command of its own, run before a release and
// after a change of React Native or of a native module.
const androidLicensesCommand = Cli.Command.make(
  'android-licenses',
  {},
  Effect.fn('androidLicensesCommand')(function*() {
    const resolve = yield* root
    const fs = yield* FS.FileSystem
    const output = resolve('out/aboutlibraries.json')
    const exportTask = [
      ':app:exportLibraryDefinitions',
      `-PaboutLibraries.outputFile=${output}`,
      '-PaboutLibraries.exportVariant=release',
    ]
    // Windows starts a batch file only through its shell.
    yield* process.platform === 'win32'
      ? run('cmd', ['/c', resolve('android', 'gradlew.bat'), ...exportTask], resolve('android'))
      : run('./gradlew', exportTask, resolve('android'))
    const exported = yield* Schema.decodeEffect(Licenses.AboutLibraries)(yield* fs.readFileString(output)).pipe(
      Effect.mapError((cause) => new LicensesFailed({ cause })),
    )
    yield* writeEntries('licenses.android.generated.json', [
      ...Licenses.androidEntries(exported),
      ...Licenses.nativeEntries,
    ])
  }),
)

const paletteCommand = Cli.Command.make(
  'palette',
  {},
  Effect.fn('paletteCommand')(function*() {
    const resolve = yield* root
    const fs = yield* FS.FileSystem
    yield* fs.writeFileString(resolve('src/palette.generated.ts'), paletteModule())
    const res = resolve('android/app/src/main/res')
    yield* fs.makeDirectory(`${res}/values-night`, { recursive: true })
    yield* fs.writeFileString(`${res}/values/palette.generated.xml`, colorResources(false))
    yield* fs.writeFileString(`${res}/values-night/palette.generated.xml`, colorResources(true))
  }),
)

class IconsFailed extends Data.TaggedError('IconsFailed')<{ readonly cause: unknown }> {}

// The icon fonts go into the app's assets, where React Native finds a family by its file's name. Android reads
// TrueType, not WOFF2: Material Symbols is decompressed. Tabler's package has a TrueType file of its own.
const iconsCommand = Cli.Command.make(
  'icons',
  {},
  Effect.fn('iconsCommand')(function*() {
    const resolve = yield* root
    const fs = yield* FS.FileSystem
    const woff2 = yield* fs.readFile(resolve('node_modules/material-symbols/material-symbols-rounded.woff2'))
    const ttf = yield* Effect.tryPromise({
      try: () => Woff2.decompress(woff2),
      catch: (cause) => new IconsFailed({ cause }),
    })
    const fonts = resolve('android/app/src/main/assets/fonts')
    yield* fs.makeDirectory(fonts, { recursive: true })
    yield* fs.writeFile(`${fonts}/MaterialSymbolsRounded.ttf`, ttf)
    yield* fs.copyFile(
      resolve('node_modules/@tabler/icons-webfont/dist/fonts/tabler-icons.ttf'),
      `${fonts}/TablerIcons.ttf`,
    )
  }),
)

// The generator is Capacitor's, but writes plain Android resources: the launcher icons, and splash images that the
// app does not draw (`splashColor`), which are removed after it.
const generateAssets = Effect.fn('generateAssets')(function*(background: { light: string; dark: string }) {
  const resolve = yield* root
  yield* run('bun', [
    'x',
    '@capacitor/assets@3.0.5',
    'generate',
    '--android',
    '--iconBackgroundColor',
    background.light,
    '--iconBackgroundColorDark',
    background.dark,
    '--splashBackgroundColor',
    background.light,
    '--splashBackgroundColorDark',
    background.dark,
  ], resolve())
})

// Android draws the splash itself, in this color: from Android 12 on `windowSplashScreenBackground`, before it on
// the window's background (`res/values*/styles.xml`).
const splashColor = (color: string) =>
  `<?xml version="1.0" encoding="utf-8"?>
<!-- Written by \`bun run update-assets\` from scripts/palette.ts. -->
<resources>
    <color name="splash_background">${color}</color>
</resources>
`

// The generator writes no `<monochrome>` layer, which Android 13's themed icons need. The foreground serves as one:
// it is the logo on a transparent ground, and Android draws a monochrome layer by its alpha alone.
const adaptiveIcon = `<?xml version="1.0" encoding="utf-8"?>
<!-- Written by \`bun run update-assets\`. -->
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background>
        <inset android:drawable="@mipmap/ic_launcher_background" android:inset="16.7%" />
    </background>
    <foreground>
        <inset android:drawable="@mipmap/ic_launcher_foreground" android:inset="16.7%" />
    </foreground>
    <monochrome>
        <inset android:drawable="@mipmap/ic_launcher_foreground" android:inset="16.7%" />
    </monochrome>
</adaptive-icon>
`

const assetsCommand = Cli.Command.make(
  'assets',
  {},
  Effect.fn('assetsCommand')(function*() {
    const resolve = yield* root
    const fs = yield* FS.FileSystem
    const manifest = resolve('android/app/src/main/AndroidManifest.xml')
    // The generator rewrites the manifest, reformatted: it is put back as it was, however the run ends.
    const manifestXml = yield* fs.readFileString(manifest)
    const outcome = yield* Effect.exit(generateAssets({ light: surface(false), dark: surface(true) }))
    yield* fs.writeFileString(manifest, manifestXml)
    yield* outcome
    const res = resolve('android/app/src/main/res')
    const splashFolders = (yield* fs.readDirectory(res)).filter((name) => /^drawable-(port|land|night)/.test(name))
    yield* Effect.forEach(splashFolders, (name) => fs.remove(`${res}/${name}`, { recursive: true }))
    yield* fs.remove(`${res}/drawable/splash.png`, { force: true })
    yield* Effect.forEach(
      ['ic_launcher.xml', 'ic_launcher_round.xml'],
      (name) => fs.writeFileString(`${res}/mipmap-anydpi-v26/${name}`, adaptiveIcon),
    )
    yield* fs.makeDirectory(resolve('android/app/src/main/res/values-night'), { recursive: true })
    yield* fs.writeFileString(
      resolve('android/app/src/main/res/values/splash.generated.xml'),
      splashColor(surface(false)),
    )
    yield* fs.writeFileString(
      resolve('android/app/src/main/res/values-night/splash.generated.xml'),
      splashColor(surface(true)),
    )
  }),
)

const appId = 'net.gaudo.fridgy'

// What op-sqlite opens: `fridgy.sqlite` in the app's `databases/`, and beside it, while a transaction is written, the
// journal that rolls it back. The app does not use SQLite's WAL mode.
const databaseFiles = ['fridgy.sqlite', 'fridgy.sqlite-journal']

/** Runs a command in the device's shell, as its `shell` user: its redirections may write `/data/local/tmp`. */
const adbShell = (command: string) => run('adb', ['shell', command], '.')

// The writes each mode fails, on the tables of the products and of the settings, while reads still work.
const failingOperations = {
  writes: ['INSERT', 'UPDATE', 'DELETE'],
  'writes-but-deletes': ['INSERT', 'UPDATE'],
  off: [],
} as const

/**
 * The triggers that make each write of `operations` fail, after dropping those of a previous run. Its message is
 * what SQLite reports, and the app logs.
 */
const failingTriggers = (operations: ReadonlyArray<string>) => {
  const tables = [ProductSchema.table, ProductExpirationSchema.table, SettingSchema.table]
  const name = (operation: string, table: string) => `failing_${operation.toLowerCase()}_${table}`
  return [
    ...tables.flatMap((table) =>
      failingOperations.writes.map((operation) => `DROP TRIGGER IF EXISTS ${name(operation, table)}`)
    ),
    ...tables.flatMap((table) =>
      operations.map((operation) =>
        `CREATE TRIGGER ${name(operation, table)} BEFORE ${operation} ON ${table}
         BEGIN SELECT RAISE(ABORT, 'Failing on purpose: failing-storage'); END`
      )
    ),
  ]
}

class DeviceStorageFailed extends Data.TaggedError('DeviceStorageFailed')<{ readonly cause: unknown }> {}

// The debug build's database on the device or emulator that `adb` reaches, edited on this machine and put back.
// The app is stopped first, and the file goes through `/data/local/tmp`, which `run-as` cannot write but the shell's
// redirections can. A release is not debuggable: `run-as` refuses it.
const editDeviceDatabase = Effect.fn('editDeviceDatabase')(function*(name: string, edit: (db: Database) => void) {
  const resolve = yield* root
  const fs = yield* FS.FileSystem
  const local = resolve('out', name)
  const remote = `/data/local/tmp/${name}`
  yield* fs.remove(local, { recursive: true, force: true })
  yield* fs.makeDirectory(resolve('out'), { recursive: true })
  // Fails here, with its exit code, when the app is missing or is a release.
  yield* adbShell(`run-as ${appId} true`)
  yield* adbShell(`am force-stop ${appId}`)
  // The journal is there only when the app was stopped in the middle of a write: only the files there are copied.
  yield* adbShell(
    [
      `rm -rf ${remote}`,
      `mkdir ${remote}`,
      ...databaseFiles.map((file) =>
        `(run-as ${appId} cat databases/${file} > ${remote}/${file} 2>/dev/null || rm ${remote}/${file})`
      ),
    ].join('; '),
  )
  yield* run('adb', ['pull', remote, resolve('out')], '.')
  // SQLite rolls back what a journal holds as it first reads the file, and removes it: the file alone goes back, and
  // the device's journal goes, or SQLite would roll it back into the file edited.
  yield* Effect.try({
    try: () => {
      // Never created: an app that has not opened its database yet would get an empty one.
      const db = new Database(`${local}/fridgy.sqlite`, { readwrite: true, create: false })
      edit(db)
      db.close()
    },
    catch: (cause) => new DeviceStorageFailed({ cause }),
  })
  yield* run('adb', ['push', `${local}/fridgy.sqlite`, `${remote}/fridgy.sqlite`], '.')
  yield* adbShell(
    [
      `chmod 644 ${remote}/fridgy.sqlite`,
      `run-as ${appId} rm -f databases/fridgy.sqlite-journal`,
      `run-as ${appId} sh -c 'cat > databases/fridgy.sqlite' < ${remote}/fridgy.sqlite`,
      `rm -rf ${remote}`,
    ].join(' && '),
  )
})

// Triggers that make the debug build's writes fail, so that each failure's snackbar can be looked at
// (`docs/testing.md`).
const failingStorageCommand = Cli.Command.make(
  'failing-storage',
  { mode: Cli.Argument.Literals('mode', ['writes', 'writes-but-deletes', 'off']) },
  Effect.fn('failingStorageCommand')(function*({ mode }) {
    yield* editDeviceDatabase('failing-storage', (db) => {
      for (const statement of failingTriggers(failingOperations[mode])) db.run(statement)
    })
    yield* Effect.logInfo('Storage on the device ready', { failing: failingOperations[mode] })
  }),
)

// Each category, and none, at least once.
const foods: ReadonlyArray<readonly [string, Category.Category | null]> = [
  ['Milk', 'dairy'],
  ['Greek yogurt', 'dairy'],
  ['Butter', 'dairy'],
  ['Parmigiano Reggiano', 'dairy'],
  ['Eggs', 'eggs'],
  ['Mozzarella di bufala', 'dairy'],
  ['Ham', 'meat'],
  ['Smoked salmon', 'fish'],
  ['Spinach', 'produce'],
  ['Cherry tomatoes', 'produce'],
  ['Orange juice', 'drinks'],
  ['Chicken breast', 'meat'],
  ['Dark chocolate', 'snacks'],
  ['Pesto alla genovese', null],
  ['Carrots', 'produce'],
  ['Sourdough bread', 'grains'],
  ['Tofu', null],
  ['Strawberries', 'produce'],
  ['Lasagne', 'meals'],
  ['Minced beef', 'meat'],
]

/**
 * The `index`th of the products that fill the storage: names of every length, the category of the food or none,
 * a day from five days ago to two months ahead, none on every seventh, and entered up to 200 days ago, so that some
 * are getting old.
 */
const fillerProduct = (index: number, today: Day.Day) => {
  const round = Math.floor(index / foods.length)
  const [food, category] = foods[index % foods.length] ?? ['Food', null]
  return {
    name: round === 0 ? food : `${food} ${round + 1}`,
    category,
    maybeDay: index % 7 === 6 ? Opt.none() : Opt.some(Day.addDays(today, ((index * 17) % 66) - 5)),
    daysKept: (index * 37) % 200,
  }
}

// The debug build's products replaced by `count` others, to look at Home with as many as a fridge may hold
// (`docs/testing.md`). A release signed with the same key, installed over it with `adb install -r`, keeps them.
const fillStorageCommand = Cli.Command.make(
  'fill-storage',
  {
    count: Cli.Argument.Int('count').pipe(
      Cli.Argument.withSchema(Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 10_000 }))),
    ),
  },
  Effect.fn('fillStorageCommand')(function*({ count }) {
    const now = yield* DateTime.nowInCurrentZone
    const today = Day.fromDateTime(now)
    const product = ProductSchema
    const expiration = ProductExpirationSchema
    yield* editDeviceDatabase('fill-storage', (db) => {
      const insertProduct = db.prepare(
        `INSERT INTO ${product.table}(${product.columns.name}, ${product.columns.creationDate}, ${product.columns.category})
        VALUES (?, ?, ?)`,
      )
      const insertExpiration = db.prepare(
        `INSERT INTO ${expiration.table}(${expiration.columns.productId}, ${expiration.columns.date}) VALUES (?, ?)`,
      )
      db.transaction(() => {
        // The trigger deletes the expirations with them.
        db.run(`DELETE FROM ${product.table}`)
        for (let index = 0; index < count; index++) {
          const { name, category, maybeDay, daysKept } = fillerProduct(index, today)
          const created = DateTime.formatIso(DateTime.subtract(now, { days: daysKept }))
          const { lastInsertRowid } = insertProduct.run(name, created, category)
          if (Opt.isSome(maybeDay)) insertExpiration.run(lastInsertRowid, maybeDay.value)
        }
      })()
    })
    yield* Effect.logInfo('Storage on the device filled', { products: count })
  }, Effect.provide(DateTime.layerCurrentZoneLocal)),
)

class StorageCheckFailed extends Data.TaggedError('StorageCheckFailed')<{ readonly line: string }> {
  override get message() {
    return this.line
  }
}

class StorageCheckSilent extends Data.TaggedError('StorageCheckSilent')<{ readonly waited: string }> {
  override get message() {
    return `The check logged no result in ${this.waited}`
  }
}

/** The device's first ABI, the one Gradle builds the native code for. */
const deviceAbi = Effect.gen(function*() {
  const spawner = yield* Process.ChildProcessSpawner.ChildProcessSpawner
  const output = yield* spawner.string(Process.ChildProcess.make('adb', ['shell', 'getprop', 'ro.product.cpu.abi']))
  return output.trim()
})

// The storage's check on op-sqlite (`src/infrastructure/storage/check.ts`), on the device or emulator that `adb`
// reaches: the `storageCheck` build, installed beside the app and started on an empty database. It fails unless
// the check logs that it passed.
const storageCheckCommand = Cli.Command.make(
  'storage-check',
  {},
  Effect.fn('storageCheckCommand')(function*() {
    const resolve = yield* root
    const spawner = yield* Process.ChildProcessSpawner.ChildProcessSpawner
    const checkId = `${appId}.storagecheck`
    const assemble = [':app:assembleStorageCheck', `-PreactNativeArchitectures=${yield* deviceAbi}`]
    yield* process.platform === 'win32'
      ? run('cmd', ['/c', resolve('android', 'gradlew.bat'), ...assemble], resolve('android'))
      : run('./gradlew', assemble, resolve('android'))
    yield* run(
      'adb',
      ['install', '-r', resolve('android/app/build/outputs/apk/storageCheck/app-storageCheck.apk')],
      '.',
    )
    yield* adbShell(`pm clear ${checkId}`)
    yield* run('adb', ['logcat', '-c'], '.')
    yield* adbShell(`am start -n ${checkId}/${appId}.MainActivity`)
    const waited = '1 minute'
    const result = yield* spawner.streamLines(Process.ChildProcess.make('adb', ['logcat', '-s', 'ReactNativeJS:V']))
      .pipe(
        Stream.tap((line) => Console.log(line)),
        Stream.filter((line) => line.includes(StorageCheck.PASSED) || line.includes(StorageCheck.FAILED)),
        Stream.runHead,
        Effect.flatMap(Effect.fromOption),
        Effect.timeoutOrElse({ duration: waited, orElse: () => Effect.fail(new StorageCheckSilent({ waited })) }),
      )
    yield* adbShell(`am force-stop ${checkId}`)
    if (!result.includes(StorageCheck.PASSED)) return yield* new StorageCheckFailed({ line: result })
  }),
)

class OpenFoodFactsUnreachable extends Data.TaggedError('OpenFoodFactsUnreachable')<{
  readonly what: string
  readonly cause: unknown
}> {
  override get message() {
    return `Open Food Facts is unreachable: ${this.what} had no answer after three tries, a minute apart (${this.cause})`
  }
}

class OpenFoodFactsChanged extends Data.TaggedError('OpenFoodFactsChanged')<{
  readonly differences: ReadonlyArray<string>
  readonly everyProduct: boolean
}> {
  override get message() {
    const why = this.everyProduct
      ? 'Every product differs: the API has likely changed.'
      : 'A product that differs alone was likely edited by a contributor: correct its expectation.'
    return ['Open Food Facts has changed:', ...this.differences.map((line) => `- ${line}`), why].join('\n')
  }
}

// GitHub's runners share their addresses, which Open Food Facts limits and bans by.
const retryUnanswered = <E>(isUnanswered: (error: E) => boolean) => ({
  schedule: Schedule.spaced('1 minute'),
  times: 2,
  while: isUnanswered,
})

/** What the live server says of each expected product, mapped by the app's own client and function. */
const checkProducts = Effect.gen(function*() {
  const openFoodFacts = yield* OpenFoodFacts
  return yield* Effect.forEach(
    OffCheck.expectations,
    Effect.fnUntraced(function*({ code, product, category }, index) {
      // One request at a time, a few seconds apart: the API limits each address.
      if (index > 0) yield* Effect.sleep('3 seconds')
      const name = `${product} (${code})`
      const difference = yield* openFoodFacts.fetchProduct(code, 'en').pipe(
        Effect.retry(retryUnanswered((error: OpenFoodFactsError) => OffCheck.isUnanswered(error.cause))),
        Effect.map((found) =>
          OffCheck.productDifference(
            category,
            Opt.map(found, ({ foodGroups, categories }) => ({ maybeCategory: categoryOf(foodGroups, categories) })),
          )
        ),
        Effect.catchTag('OpenFoodFactsError', ({ cause }) =>
          OffCheck.isUnanswered(cause)
            ? Effect.fail(new OpenFoodFactsUnreachable({ what: name, cause }))
            : Effect.succeedSome(`answered what the client cannot read (${cause})`)),
      )
      yield* Console.log(`${name}: ${Opt.getOrElse(difference, () => `${category}, as expected`)}`)
      return Opt.map(difference, (line) => `${name} ${line}`)
    }),
  )
})

/** What differs between the taxonomy of the food groups and the table that reads them. */
const checkTaxonomy = Effect.gen(function*() {
  const client = HttpClient.filterStatusOk(yield* HttpClient.HttpClient)
  const differences = yield* client.get(OffCheck.TAXONOMY_URL, { headers: { 'User-Agent': USER_AGENT } }).pipe(
    Effect.flatMap(HttpClientResponse.schemaBodyJson(OffCheck.Taxonomy)),
    Effect.timeout('30 seconds'),
    Effect.retry(retryUnanswered(OffCheck.isUnanswered)),
    Effect.map(OffCheck.taxonomyDifferences),
    Effect.catch((cause) =>
      OffCheck.isUnanswered(cause)
        ? Effect.fail(new OpenFoodFactsUnreachable({ what: 'the taxonomy of the food groups', cause }))
        : Effect.succeed([`the taxonomy of the food groups answered what the check cannot read (${cause})`])
    ),
  )
  yield* Console.log(`The taxonomy of the food groups: ${differences.length === 0 ? 'as expected' : 'changed'}`)
  return differences
})

// The daily check of Open Food Facts (`docs/product-category.md`, "The daily check"), against the live server: its
// six products through the app's client, and the taxonomy of the food groups. It fails as unreachable or as
// changed, and tells which.
const openFoodFactsCheckCommand = Cli.Command.make(
  'open-food-facts-check',
  {
    baseUrl: Cli.Flag.String('base-url').pipe(
      Cli.Flag.withDescription('The products\' server, in place of the live one'),
      Cli.Flag.optional,
    ),
  },
  ({ baseUrl }) =>
    Effect.gen(function*() {
      const products = Arr.getSomes(yield* checkProducts)
      const differences = [...products, ...yield* checkTaxonomy]
      if (differences.length > 0) {
        return yield* new OpenFoodFactsChanged({
          differences,
          everyProduct: products.length === OffCheck.expectations.length,
        })
      }
      yield* Console.log('Open Food Facts answers as expected.')
    }).pipe(
      Effect.provide(
        OpenFoodFacts.layer.pipe(
          Layer.provideMerge(FetchHttpClient.layer),
          Layer.provide(Opt.match(baseUrl, {
            onNone: () => Layer.empty,
            onSome: (url) => ConfigProvider.layer(ConfigProvider.fromUnknown({ openFoodFacts: { baseUrl: url } })),
          })),
        ),
      ),
    ),
)

EffBun.BunRuntime.runMain(
  Cli.Command.make('cli.ts').pipe(
    Cli.Command.withSubcommands([
      licensesCommand,
      androidLicensesCommand,
      paletteCommand,
      iconsCommand,
      assetsCommand,
      failingStorageCommand,
      fillStorageCommand,
      storageCheckCommand,
      openFoodFactsCheckCommand,
    ]),
    Cli.Command.run({ version: '1.0' }),
    Effect.provide(EffBun.BunServices.layer),
  ),
)
