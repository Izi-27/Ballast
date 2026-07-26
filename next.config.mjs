/** @type {import('next').NextConfig} */
const nextConfig = {
  // The Synapse SDK and its core are plain ESM with node built-ins behind them.
  // Leaving them external keeps the server bundle from trying to rewrite them.
  serverExternalPackages: ['@filoz/synapse-sdk', '@filoz/synapse-core'],
}

export default nextConfig
