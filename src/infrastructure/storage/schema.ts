// The tables and their columns, by name: what the migrations create and the queries refer to.
export const ProductSchema = {
  columns: {
    category: 'category',
    creationDate: 'creation_date',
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

export const ProductExpirationSchema = {
  columns: {
    date: 'date',
    id: 'id',
    productId: 'product_id',
  },
  table: 'product_expiration',
} as const

/** What Open Food Facts answered for a barcode, one row per normalized code: the lookup's cache. */
export const BarcodeLookupSchema = {
  columns: {
    barcode: 'barcode',
    status: 'status',
    name: 'name',
    brands: 'brands',
    quantity: 'quantity',
    language: 'language',
    foodGroups: 'food_groups',
    categories: 'categories',
    lookedUpAt: 'looked_up_at',
  },
  table: 'barcode_lookup',
} as const
