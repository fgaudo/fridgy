import * as SqliteWasm from '@effect/sql-sqlite-wasm'
import * as Layer from 'effect/Layer'
import { migrations } from './migrations.ts'

const make = (installReactivityHooks: boolean) =>
  SqliteWasm.SqliteMigrator.layer({
    loader: SqliteWasm.SqliteMigrator.fromRecord(migrations),
  }).pipe(
    Layer.provideMerge(SqliteWasm.SqliteClient.layerMemory({ installReactivityHooks })),
    Layer.orDie,
  )

/** The tests' database engine (wa-sqlite), with the migrations, in memory and without a worker: empty on every start. */
export const layer = make(true)

/** The same engine, telling no one of its writes: an engine whose update hook is missing. */
export const layerSilent = make(false)
