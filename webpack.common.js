import path from 'path';
import HtmlWebpackPlugin from 'html-webpack-plugin';
import CopyWebpackPlugin from 'copy-webpack-plugin';
import { fileURLToPath } from 'url';
import webpack from 'webpack';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const resolvePackage = (pkg) => path.dirname(fileURLToPath(import.meta.resolve(`${pkg}/package.json`)));
const cesiumBuild = path.join(resolvePackage('cesium'), 'Build', 'Cesium');

export const packageJson = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf-8'));

const reviewDir = path.resolve(__dirname, 'review');
const reviewYears = fs.existsSync(reviewDir)
    ? fs.readdirSync(reviewDir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(reviewDir, entry.name, 'index.html')))
        .map((entry) => entry.name)
    : [];

// Production is served from Cloudflare Pages; SITE_URL overrides it for other
// deployments (it drives the canonical link and Open Graph URLs).
const SITE_URL = (process.env.SITE_URL || 'https://shards.ingress.observer/').replace(/\/?$/, '/');
const SITE_DESCRIPTION = 'Interactive map of Ingress shard events, tracking shard movements, links, scores, and site statistics across seasons.';

// The default series' data file is preloaded from index.html so the first view
// does not wait for the bundle to request it.
const seriesMetadata = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'conf/series_metadata.json'), 'utf-8'));
const defaultSeriesId = (seriesMetadata.series.find((series) => series.defaultView) ?? seriesMetadata.series[0])?.id;

const secretsPath = path.resolve(__dirname, '.secrets');
if (fs.existsSync(secretsPath)) {
    const secretsContent = fs.readFileSync(secretsPath, 'utf-8');
    for (const line of secretsContent.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (trimmed && !trimmed.startsWith('#') && trimmed.includes('=')) {
            const [key, ...rest] = trimmed.split('=');
            const val = rest.join('=').trim().replace(/^["']|["']$/g, '');
            if (!process.env[key.trim()]) {
                process.env[key.trim()] = val;
            }
        }
    }
}

export default (env, { appVersion }) => {
    return {
        entry: './src/js/index.tsx',
        cache: {
            type: 'filesystem',
            buildDependencies: {
                config: [fileURLToPath(import.meta.url)],
            },
        },
        module: {
            rules: [
                {
                    // esbuild-loader strips types only (no type-checking); `npm run typecheck`
                    // (tsc --noEmit) is the source of truth for correctness. Using esbuild here
                    // instead of ts-loader because ts-loader's compiler-API usage isn't yet
                    // compatible with TypeScript 7.
                    test: /\.tsx?$/,
                    loader: 'esbuild-loader',
                    options: {
                        target: 'es2022',
                    },
                    exclude: /node_modules/,
                },
                {
                    // Tailwind writes the classes of the Liquid Glass UI controls into this one file
                    test: /liquid-glass\.css$/,
                    enforce: 'pre',
                    loader: 'postcss-loader',
                    options: { postcssOptions: { plugins: ['@tailwindcss/postcss'] } },
                },
                {
                    // Cesium's package.json only flags Source/Widgets CSS as having
                    // side effects, so production tree-shaking would otherwise drop
                    // the Build/Cesium/Widgets/widgets.css import and the 3D viewer
                    // renders at the canvas default size with unstyled widgets.
                    test: /\.css$/,
                    include: [resolvePackage('cesium')],
                    sideEffects: true,
                },
                {
                    test: /abaddon1_shard\.png$/,
                    type: 'asset/resource',
                    generator: {
                        filename: 'images/abaddon1_shard.png',
                    },
                },
                {
                    test: /\.(png|svg|jpg|jpeg|gif|webp)$/i,
                    include: [
                        path.resolve(__dirname, 'gen/flags')
                    ],
                    exclude: [
                        /abaddon1_shard\.png$/
                    ],
                    type: 'asset/resource',
                    generator: {
                        filename: 'images/flag-icons/[name].[contenthash:8][ext]',
                    },
                },
                {
                    test: /\.(png|svg|jpg|jpeg|gif|webp)$/i,
                    exclude: [
                        path.resolve(__dirname, 'gen/flags'),
                        /abaddon1_shard\.png$/,
                        resolvePackage('leaflet')
                    ],
                    type: 'asset/resource',
                    generator: {
                        filename: 'images/[name].[contenthash:8][ext]',
                    },
                },
                {
                    test: /\.(png|svg|jpg|jpeg|gif|webp)$/i,
                    include: [
                        resolvePackage('leaflet')
                    ],
                    type: 'asset/resource',
                    generator: {
                        filename: 'images/markers/[name][ext]',
                        emit: false,
                    },
                },
                // Markers are copied manually below to ensure the complete set (shadows, @2x) is present.
                // The rule above handles path resolution for files explicitly imported or used in CSS.
            ],
        },
        plugins: [
            new webpack.DefinePlugin({
                __APP_VERSION__: JSON.stringify(appVersion),
                // Cesium ion documents assets:read tokens as safe for public
                // clients. Restrict the production token to this app's domain
                // and World Terrain asset in the ion dashboard.
                __CESIUM_ION_TOKEN__: JSON.stringify(process.env.CESIUM_ION_TOKEN || ''),
                // A relative URL works both at localhost and under the GitHub
                // Pages repository sub-path used by the production build.
                CESIUM_BASE_URL: JSON.stringify('cesiumStatic/'),
                __CARTO_API_KEY__: JSON.stringify(process.env.CARTO_API_KEY || ''),
                __REVIEW_YEARS__: JSON.stringify(reviewYears),
            }),
            new HtmlWebpackPlugin({
                template: './index.html',
                templateParameters: {
                    siteUrl: SITE_URL,
                    defaultSeriesId,
                },
                favicon: './docs/assets/logo.png',
                meta: {
                    viewport: 'width=device-width, initial-scale=1, viewport-fit=cover',
                    description: SITE_DESCRIPTION,
                    'og:type': { property: 'og:type', content: 'website' },
                    'og:site_name': { property: 'og:site_name', content: 'Ingress Shards Map' },
                    'og:url': { property: 'og:url', content: SITE_URL },
                    'og:title': { property: 'og:title', content: 'Ingress Shards Map' },
                    'og:description': { property: 'og:description', content: SITE_DESCRIPTION },
                    'twitter:card': 'summary',
                }
            }),
            new CopyWebpackPlugin({
                patterns: [
                    ...['Workers', 'ThirdParty', 'Assets', 'Widgets'].map(asset => ({
                        from: path.join(cesiumBuild, asset),
                        to: path.join('cesiumStatic', asset),
                    })),
                    {
                        from: path.join(resolvePackage('maplibre-gl'), 'dist', 'maplibre-gl-worker.mjs'),
                        to: 'js/maplibre-gl-worker.mjs',
                    },
                    {
                        from: path.join(resolvePackage('maplibre-gl'), 'dist', 'maplibre-gl-shared.mjs'),
                        to: 'js/maplibre-gl-shared.mjs',
                    },
                    {
                        from: path.join(resolvePackage('leaflet'), 'dist', 'images'),
                        to: 'images/markers',
                    },
                    {
                        from: path.resolve(__dirname, 'conf/event_blueprints.json'),
                        to: 'public/conf/',
                        transform(content) {
                            const blueprints = JSON.parse(content.toString());
                            blueprints.version = appVersion;
                            return JSON.stringify(blueprints, null, 2);
                        },
                    },
                    {
                        from: path.resolve(__dirname, 'conf/series_metadata.json'),
                        to: 'public/conf/',
                        transform(content) {
                            const metadata = JSON.parse(content.toString());
                            metadata.version = appVersion;
                            return JSON.stringify(metadata, null, 2);
                        },
                    },
                    {
                        from: path.resolve(__dirname, 'conf/series_results.json'),
                        to: 'public/conf/',
                    },
                    {
                        from: path.resolve(__dirname, 'gen/series_geocode.json'),
                        to: 'public/conf/',
                        transform(content) {
                            const geocode = JSON.parse(content.toString());
                            geocode.version = appVersion;
                            return JSON.stringify(geocode, null, 2);
                        },
                    },
                    {
                        from: path.resolve(__dirname, 'gen/data'),
                        to: 'data/',
                        noErrorOnMissing: true,
                    },
                    {
                        from: path.resolve(__dirname, 'docs/assets/logo.png'),
                        to: 'images/',
                    },
                    {
                        from: path.resolve(__dirname, 'docs/assets/shard-site.png'),
                        to: 'images/',
                    },
                    {
                        from: path.resolve(__dirname, 'src/images/ornament-icons'),
                        to: 'images/ornament-icons',
                    },
                    {
                        from: path.resolve(__dirname, 'review'),
                        to: 'review',
                        noErrorOnMissing: true,
                    },
                ]
            }),
            {
                apply: (compiler) => {
                    compiler.hooks.thisCompilation.tap('GenerateVersionFile', (compilation) => {
                        compilation.hooks.processAssets.tap(
                            {
                                name: 'GenerateVersionFile',
                                stage: webpack.Compilation.PROCESS_ASSETS_STAGE_ADDITIONAL,
                            },
                            (assets) => {
                                const content = JSON.stringify({ version: appVersion }, null, 2);
                                assets['public/conf/version.json'] = new webpack.sources.RawSource(content);
                            }
                        );
                    });
                }
            }
        ],
        resolve: {
            extensions: ['.tsx', '.ts', '.js'],
            extensionAlias: {
                '.js': ['.ts', '.tsx', '.js'],
            },
        },
        output: {
            path: path.resolve(__dirname, 'dist'),
            filename: '[name].bundle.js',
            chunkFilename: 'js/[name].[contenthash:8].js',
            assetModuleFilename: 'images/[hash][ext][query]',
            clean: true,
            publicPath: '/',
        }
    };
};
