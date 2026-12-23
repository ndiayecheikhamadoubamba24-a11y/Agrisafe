const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// Les règles de score et le contrat d'API sont partagés avec le serveur et le web.
config.watchFolders = [path.resolve(__dirname, '../shared')];
// Version web (essais dans un navigateur) : SQLite tourne en WebAssembly.
config.resolver.assetExts.push('wasm');
config.server.enhanceMiddleware = (middleware) => (req, res, next) => {
  res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  return middleware(req, res, next);
};
module.exports = config;
