/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  images: {
    domains: [
      'educonnect-prod.s3.ap-south-1.amazonaws.com',
      process.env.CLOUDFRONT_DOMAIN ?? 'localhost',
    ],
  },
};

module.exports = nextConfig;
