/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ['pdf-parse', 'mammoth', 'nodemailer'],
  outputFileTracingExcludes: {
    '/*': ['./data/**/*', './uploads/**/*', './.env*', './credentials/**/*', './secrets/**/*'],
  },
};

export default nextConfig;
