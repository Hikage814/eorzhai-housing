import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://eorzhai.vercel.app',
  integrations: [sitemap({ filter: (page) => !page.includes('/design') })],
});
