/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  allowedDevOrigins: [
    "notezin.tail35b4f7.ts.net",
    "*.ts.net",
    "100.122.168.1",
    "localhost",
    "127.0.0.1"
  ],
  async rewrites() {
    if (process.env.THISTAK_DATA_ROOT) {
      return [
        {
          source: "/uploads/:path*",
          destination: "/api/uploads/:path*"
        }
      ];
    }
    return [];
  },
  webpack: (config, { isServer }) => {
    if (!isServer) {
      config.resolve.alias = {
        ...config.resolve.alias,
        sharp$: false,
        "onnxruntime-node$": false
      };
    }
    return config;
  }
};

export default nextConfig;
