// The storage's check on op-sqlite, the phone's engine: the entry of the `storageCheck` build, an app of its own
// beside Fridgy, which `bun run storage-check` installs and starts. Its result is in the log, which the command
// reads; the screen only says so.
import * as Effect from 'effect/Effect'
import * as Layer from 'effect/Layer'
import * as References from 'effect/References'
import { AppRegistry, Text } from 'react-native'
import * as AppLayer from '#app/layer.ts'
import * as StorageCheck from '#infrastructure/storage/check.ts'
import * as SqliteOpSqlite from '#infrastructure/storage/sqlite.op-sqlite.ts'

Effect.runFork(
  StorageCheck.check('10 seconds').pipe(
    Effect.andThen(Effect.logInfo(StorageCheck.PASSED)),
    Effect.catchCause((cause) => Effect.logError(StorageCheck.FAILED, cause)),
    Effect.provide(AppLayer.layer.pipe(Layer.provideMerge(SqliteOpSqlite.layer))),
    Effect.provideService(References.MinimumLogLevel, 'Info'),
  ),
)

AppRegistry.registerComponent('Fridgy', () => () => <Text>The storage's check: its result is in the log.</Text>)
