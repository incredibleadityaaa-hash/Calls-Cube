require('dotenv').config();
const cron = require('node-cron');
const { initDB } = require('./db');
const { createBot, notifyDirector } = require('./bot');
const { createAPI } = require('./api');

const PORT = process.env.API_PORT || process.env.PORT || 3457;
const SELF_URL = process.env.RENDER_EXTERNAL_URL || process.env.SELF_URL;

async function main() {
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('  CALLS CUBES ENGINE v1.0');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  // 1. Initialize database
  console.log('[1/4] Initializing database...');
  await initDB();

  // 2. Create Telegram bot
  console.log('[2/4] Starting Telegram bot...');
  const bot = createBot();
  bot.launch({ dropPendingUpdates: true });
  console.log('[BOT] Running in polling mode');

  // 3. Start API server
  console.log('[3/4] Starting API server...');
  const api = createAPI(bot);
  api.listen(PORT, () => {
    console.log(`[API] Listening on port ${PORT}`);
  });

  // 4. Self-ping to keep Render free tier alive
  if (SELF_URL) {
    console.log('[4/4] Self-ping enabled for', SELF_URL);
    cron.schedule('*/10 * * * *', async () => {
      try {
        const res = await fetch(`${SELF_URL}/health`);
        const data = await res.json();
        console.log('[PING] OK -', data.status);
      } catch(e) { console.error('[PING] Failed:', e.message); }
    });
  } else {
    console.log('[4/4] No SELF_URL set, self-ping disabled');
  }

  // Notify director on startup
  setTimeout(() => {
    notifyDirector(bot, `🟢 Calls Cubes Engine ONLINE\n\nBot: Active\nAPI: Port ${PORT}\nDB: Connected\n\nType /help for commands.`);
  }, 2000);

  // Graceful shutdown
  const shutdown = (signal) => {
    console.log(`\n[${signal}] Shutting down...`);
    bot.stop(signal);
    process.exit(0);
  };
  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch(err => {
  console.error('FATAL:', err);
  process.exit(1);
});
