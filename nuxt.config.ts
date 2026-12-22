// https://nuxt.com/docs/api/configuration/nuxt-config
import tailwindcss from '@tailwindcss/vite'

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  // Pages render in the browser; data comes from Supabase through server/api (see .env.example).
  ssr: false,
  runtimeConfig: {
    // Server-only. Set via NUXT_SUPABASE_URL / NUXT_SUPABASE_SECRET_KEY.
    supabaseUrl: 'http://127.0.0.1:54321',
    supabaseSecretKey: '',
  },
  css: ['~/assets/css/main.css'],
  vite: { plugins: [tailwindcss()] },
  app: {
    head: {
      htmlAttrs: { lang: 'de-AT' },
      title: 'Crewcall',
      link: [
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Red+Hat+Text:wght@300;400;500&family=Instrument+Sans:wght@400;500;600&family=Spline+Sans+Mono:wght@500&display=swap' },
        { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=block' },
      ],
    },
  },
})
