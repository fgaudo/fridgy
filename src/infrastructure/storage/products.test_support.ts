// What the store's test needs of the stored products beyond the store: a row that no write of the app makes, and
// writes that the storage refuses. No service carries reads or writes that only tests need.
import * as Brand from 'effect/Brand'
import * as Effect from 'effect/Effect'
import * as Opt from 'effect/Option'
import * as Schema from 'effect/Schema'
import * as SqlClient from 'effect/sql/SqlClient'
import * as SqlSchema from 'effect/sql/SqlSchema'
import type * as Domain from '#domain/product.ts'
import * as Integer from '#libs/numbers/integer.ts'
import { ProductSchema } from './schema.ts'

/**
 * Stores a row that no write of the app makes, its creation date, its expiration and its category being any text,
 * answering with its id. `None` stores no expiration, and no category.
 */
export const insertRow = Effect.fnUntraced(function*(
  row: Readonly<{
    name: string
    creationDate: string
    maybeExpirationDate: Opt.Option<string>
    maybeCategory: Opt.Option<string>
  }>,
) {
  const sql = yield* SqlClient.SqlClient
  const { table, columns } = ProductSchema
  const { id } = yield* SqlSchema.findOne({
    Request: Schema.Void,
    Result: Schema.Struct({ id: Integer.Schema }),
    execute: () =>
      sql`
        INSERT INTO ${sql(table)} (
          ${sql(columns.name)}, ${sql(columns.creationDate)}, ${sql(columns.expirationDate)}, ${sql(columns.category)}
        ) VALUES (
          ${row.name}, ${row.creationDate}, ${Opt.getOrNull(row.maybeExpirationDate)},
          ${Opt.getOrNull(row.maybeCategory)}
        )
        RETURNING ${sql(columns.id)} AS id
      `,
  })().pipe(Effect.orDie)
  return Brand.nominal<Domain.ProductId>()(id)
})

/**
 * From now on, the storage refuses to insert, to update into and to delete a product named `name`: the statement
 * fails, and with it the write it is part of.
 */
export const refuseWritesOf = Effect.fnUntraced(function*(name: string) {
  const sql = yield* SqlClient.SqlClient
  const { table, columns } = ProductSchema
  // A trigger takes no bound parameter: the name is a literal.
  const literal = `'${name.replaceAll('\'', '\'\'')}'`
  yield* Effect.forEach(
    [['INSERT', 'NEW'], ['UPDATE', 'NEW'], ['DELETE', 'OLD']] as const,
    ([operation, row]) =>
      sql.unsafe(
        `CREATE TRIGGER refuse_product_${operation.toLowerCase()} BEFORE ${operation} ON ${table}
        WHEN ${row}.${columns.name} = ${literal} BEGIN SELECT RAISE(ABORT, 'refused by the test'); END`,
      ),
    { discard: true },
  ).pipe(Effect.orDie)
})
