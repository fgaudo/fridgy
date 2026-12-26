// The tables and their columns, by name: what the migrations create and the queries refer to.
export const ProductSchema = {
  columns: {
    category: 'category',
    creationDate: 'creation_date',
    expirationDate: 'expiration_date',
    id: 'id',
    name: 'name',
  },
  table: 'product',
} as const

/** The user's settings, one row each, by name. */
export const SettingSchema = {
  columns: {
    key: 'key',
    value: 'value',
  },
  table: 'setting',
} as const

/** What Open Food Facts answered for a barcode, one row per normalized code: the lookup's cache. */
export const BarcodeLookupSchema = {
  columns: {
    barcode: 'barcode',
    status: 'status',
    name: 'name',
    brands: 'brands',
    foodGroups: 'food_groups',
    categories: 'categories',
    lookedUpAt: 'looked_up_at',
  },
  table: 'barcode_lookup',
} as const
