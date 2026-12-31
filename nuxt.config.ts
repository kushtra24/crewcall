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
    // Telegram (server-only): bot token from @BotFather. Without a webhook secret the dev server polls Telegram.
    telegramBotToken: '',
    telegramWebhookSecret: '',
    // Public demo only: shared password for the whole app (NUXT_DEMO_PASSWORD). Empty = no password.
    demoPassword: '',
    public: {
      telegramBot: '', // bot username without @, for the t.me link in the student profile
      appUrl: '', // address students open the app at, for links in Telegram, e.g. http://192.168.178.20:3000
    },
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
