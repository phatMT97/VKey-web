import { defineConfig } from 'astro/config';
import securityHeaders from './integrations/security-headers.mjs';

export default defineConfig({
  // The canonical host. The pages.dev address serves the same build and points here.
  site: 'https://www.vkey.qd.je',
  output: 'static',
  integrations: [securityHeaders()],
});
