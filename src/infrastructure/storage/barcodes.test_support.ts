// The cached answers of Open Food Facts, reached without a service: the lookup's test sets up and checks its cache
// with them, so that no service carries reads or writes that only tests need.
import * as Effect from 'effect/Effect'
import * as Sql from 'effect/sql'
import { BarcodeCache, type Row } from './barcodes.ts'
import { BarcodeLookupSchema } from './schema.ts'

/** The row cached for a normalized `barcode`, as the database holds it. */
export const readRow = (barcode: string) => BarcodeCache.use(({ read }) => read(barcode)).pipe(Effect.orDie)

/** Caches `row` in place of what was cached for its barcode. */
export const writeRow = (row: Row) => BarcodeCache.use(({ write }) => write(row)).pipe(Effect.orDie)

/** Caches for a normalized `barcode` a row that no version writes, whose date is no date: a read of it fails. */
export const writeUnreadableRow = Effect.fnUntraced(function*(barcode: string) {
  const sql = yield* Sql.SqlClient.SqlClient
  const { table, columns } = BarcodeLookupSchema
  yield* sql`
    INSERT INTO ${sql(table)} (${sql(columns.barcode)}, ${sql(columns.status)}, ${sql(columns.lookedUpAt)})
    VALUES (${barcode}, 'found', 'not a date')
  `.pipe(Effect.orDie)
})

/** Makes every later write to the cache fail, as a full disk would. */
export const refuseWrites = Effect.gen(function*() {
  const sql = yield* Sql.SqlClient.SqlClient
  const { table } = BarcodeLookupSchema
  yield* sql`
    CREATE TRIGGER refuse_insert BEFORE INSERT ON ${sql(table)} BEGIN SELECT RAISE(ABORT, 'refused'); END;
    CREATE TRIGGER refuse_update BEFORE UPDATE ON ${sql(table)} BEGIN SELECT RAISE(ABORT, 'refused'); END;
  `.pipe(Effect.orDie)
})
