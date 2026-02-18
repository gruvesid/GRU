const path = require('path');

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  experimental: {
    serverComponentsExternalPackages: ['next-auth'],
  },
  webpack: (config) => {
    // Resolve clsx so app and Recharts can find it (monorepo / hoisted layout)
    const fs = require('fs');
    const rootNodeModules = path.resolve(__dirname, '../../node_modules');
    const webNodeModules = path.resolve(__dirname, 'node_modules');
    const cwdNodeModules = path.resolve(process.cwd(), 'node_modules');
    const clsxPaths = [
      path.join(rootNodeModules, 'clsx'),
      path.join(webNodeModules, 'clsx'),
      path.join(cwdNodeModules, 'clsx'),
    ];
    const clsxPath = clsxPaths.find((p) => fs.existsSync(p));
    if (clsxPath) {
      config.resolve.alias = { ...config.resolve.alias, clsx: path.resolve(clsxPath) };
    }
    config.resolve.modules = [
      path.resolve(rootNodeModules),
      path.resolve(webNodeModules),
      path.resolve(cwdNodeModules),
      'node_modules',
      ...(config.resolve.modules || []),
    ];
    return config;
  },
};

module.exports = nextConfig;
