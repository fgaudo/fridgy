// The bundler: the project is the repository's root. The entry is `src/entrypoints/native.tsx`, which the build and the
// `dev` app name.
const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config')

module.exports = mergeConfig(getDefaultConfig(__dirname), {})
