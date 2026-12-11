/** @type {import('next').NextConfig} */
const config = {
  outputFileTracingRoot: process.cwd(),
  outputFileTracingIncludes: { "/*": ["./data/validation.json"] },
};
export default config;
