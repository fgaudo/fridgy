// The stored settings, reached without a service: the stores' tests set up and check what they keep with them,
// so that no service carries reads or writes that only tests need.
import * as Effect from 'effect/Effect'
import * as Sql from 'effect/sql'
import { SettingSchema } from './schema.ts'
import { SettingStore } from './settings.ts'

/** The text stored under `key`, as the database holds it. */
export const readSetting = (key: string) => SettingStore.use(({ read }) => read(key)).pipe(Effect.orDie)

/** Stores `value` under `key`, in place of what was there. */
export const writeSetting = (key: string, value: string) =>
  SettingStore.use(({ write }) => write(key, value)).pipe(Effect.orDie)

/** Stores under `key` a value that is no text, which no version writes: a read of it fails. */
export const writeUnreadableSetting = Effect.fnUntraced(function*(key: string) {
  const sql = yield* Sql.SqlClient.SqlClient
  const { table, columns } = SettingSchema
  yield* sql`
    INSERT INTO ${sql(table)} (${sql(columns.key)}, ${sql(columns.value)}) VALUES (${key}, ${new Uint8Array([0])})
  `.pipe(Effect.orDie)
})

/** Makes every later write of a setting fail, as a full disk would. */
export const refuseSettingWrites = Effect.gen(function*() {
  const sql = yield* Sql.SqlClient.SqlClient
  const { table } = SettingSchema
  yield* sql`
    CREATE TRIGGER refuse_setting_insert BEFORE INSERT ON ${sql(table)} BEGIN SELECT RAISE(ABORT, 'refused'); END;
    CREATE TRIGGER refuse_setting_update BEFORE UPDATE ON ${sql(table)} BEGIN SELECT RAISE(ABORT, 'refused'); END;
  `.pipe(Effect.orDie)
})
