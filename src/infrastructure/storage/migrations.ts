// A migration a release holds never changes: a phone has run it, and a fix is a new one. One written since the last
// release changes in place until the next (`AGENTS.md`, the `add-service` skill).
import * as Effect from 'effect/Effect'
import * as Sql from 'effect/sql'
import { BarcodeLookupSchema, ProductSchema, SettingSchema } from './schema.ts'

export const migrations = {
  // A creation date is an instant, in ISO 8601 and UTC; an expiration date is a day, `YYYY-MM-DD` (`products.ts`),
  // NULL for a product that never expires. Both order as text. A product's category is its text
  // (`docs/product-category.md`), NULL for none.
  // The lookup's cache keeps Open Food Facts' answer as it came (`name`, `brands`, `food_groups` and `categories` NULL
  // unless `status` is 'found'), not the name the page composes from it nor the category the tags map to, which may
  // change without refetching. The tags are JSON arrays of texts.
  '0000001_create_db': Effect.gen(function*() {
    const sql = yield* Sql.SqlClient.SqlClient
    yield* sql.withTransaction(
      Effect.gen(function*() {
        const product = ProductSchema
        const setting = SettingSchema
        const lookup = BarcodeLookupSchema
        yield* sql`
          CREATE TABLE ${sql(setting.table)}(
            ${sql(setting.columns.key)} TEXT PRIMARY KEY,
            ${sql(setting.columns.value)} TEXT NOT NULL
          );
          CREATE TABLE ${sql(product.table)}(
            ${sql(product.columns.id)} INTEGER PRIMARY KEY,
            ${sql(product.columns.name)} VARCHAR(255) NOT NULL,
            ${sql(product.columns.creationDate)} TEXT NOT NULL,
            ${sql(product.columns.expirationDate)} TEXT,
            ${sql(product.columns.category)} TEXT
          );
          CREATE TABLE ${sql(lookup.table)}(
            ${sql(lookup.columns.barcode)} TEXT PRIMARY KEY,
            ${sql(lookup.columns.status)} TEXT NOT NULL,
            ${sql(lookup.columns.name)} TEXT,
            ${sql(lookup.columns.brands)} TEXT,
            ${sql(lookup.columns.foodGroups)} TEXT,
            ${sql(lookup.columns.categories)} TEXT,
            ${sql(lookup.columns.lookedUpAt)} TEXT NOT NULL
          );
        `
      }),
    )
  }),
}
