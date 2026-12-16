import path from 'path';
import { fileURLToPath } from 'url';
import { merge } from 'webpack-merge';
import { execSync } from 'child_process';
import MiniCssExtractPlugin from 'mini-css-extract-plugin';
import { BundleAnalyzerPlugin } from 'webpack-bundle-analyzer';
import common, { packageJson } from './webpack.common.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// This fork lives at github.com/ngaicde/ingress-shards-i18n; GitHub Pages serves
// it as a project page under the repository subpath, not the site root.
const REPO_NAME = '/ingress-shards-i18n/';

export default (env = {}) => {
    let gitVersion = '';
    try {
        gitVersion = execSync('git describe --tags --always').toString().trim().replace(/^v/, '');
    } catch (e) {
        console.warn('Could not describe the current Git revision: ', e);
    }

    const cloudflareVersion = process.env.CF_PAGES_COMMIT_SHA
        ? `${process.env.CF_PAGES_BRANCH || 'cloudflare'}@${process.env.CF_PAGES_COMMIT_SHA.slice(0, 7)}`
        : '';
    const appVersion = process.env.APP_VERSION || cloudflareVersion || gitVersion || packageJson.version;
    // Cloudflare (Pages or the Workers deploy, which sets PUBLIC_PATH) serves
    // this project at the domain root. GitHub Pages serves the repository as a
    // project subpath, so retain that path only for other production builds.
    const publicPath = process.env.PUBLIC_PATH || (process.env.CF_PAGES ? '/' : REPO_NAME);
    return merge(common(env, { appVersion }), {
        mode: 'production',
        module: {
            rules: [
                {
                    test: /\.css$/,
                    use: [MiniCssExtractPlugin.loader, 'css-loader'],
                },
            ],
        },
        optimization: {
            splitChunks: {
                chunks: 'all',
                maxInitialRequests: 10,
                minSize: 20000,
                cacheGroups: {
                    // Cesium is only needed once the 3D view is opened, which
                    // loads map-3d lazily: keep it out of the initial chunks.
                    cesium: {
                        test: /[\\/]node_modules[\\/](cesium|@cesium)[\\/]/,
                        name: 'vendor-cesium',
                        chunks: 'async',
                        priority: 40,
                    },
                    maplibre: {
                        test: /[\\/]node_modules[\\/](maplibre-gl|@maplibre)[\\/]/,
                        name: 'vendor-maplibre',
                        chunks: 'all',
                        priority: 30,
                    },
                    leaflet: {
                        test: /[\\/]node_modules[\\/](leaflet|leaflet-providers|leaflet-relief|leaflet\.motion)[\\/]/,
                        name: 'vendor-leaflet',
                        chunks: 'all',
                        priority: 25,
                    },
                    temporal: {
                        test: /[\\/]node_modules[\\/]temporal-polyfill[\\/]/,
                        name: 'vendor-temporal',
                        chunks: 'all',
                        priority: 20,
                    },
                    vendors: {
                        test: /[\\/]node_modules[\\/]/,
                        name: 'vendor-core',
                        chunks: 'initial',
                        priority: 10,
                    },
                },
            },
        },
        output: {
            publicPath,
            filename: 'js/[name].[contenthash:8].js',
            chunkFilename: 'js/[name].[contenthash:8].js',
        },
        plugins: [
            new MiniCssExtractPlugin({
                filename: 'css/[name].[contenthash:8].css',
                chunkFilename: 'css/[name].[contenthash:8].css',
            }),
            ...(env.analyze ? [
                new BundleAnalyzerPlugin({
                    analyzerMode: 'static',
                    openAnalyzer: false,
                    reportFilename: path.resolve(__dirname, 'dist/bundle-report.html'),
                }),
            ] : []),
        ],
    });
};
