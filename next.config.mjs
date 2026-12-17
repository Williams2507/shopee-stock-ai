/** @type {import('next').NextConfig} */
const nextConfig = {
  // Imagens dos produtos vêm do CDN da Shopee e são exibidas com <img>,
  // sem passar pelo otimizador do Next (evita custo e limites de domínio).
  poweredByHeader: false,
};
export default nextConfig;
