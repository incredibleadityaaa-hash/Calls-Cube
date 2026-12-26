const { Telegraf, Markup } = require('telegraf');
const { db } = require('./db');

const DIRECTOR = process.env.DIRECTOR_CHAT_ID;
const sessions = {};

function getSession(chatId) {
  if (!sessions[chatId]) sessions[chatId] = {};
  return sessions[chatId];
}

function createBot() {
  const bot = new Telegraf(process.env.BOT_TOKEN);

  // Only allow director
  bot.use((ctx, next) => {
    if (String(ctx.chat?.id) === String(DIRECTOR)) return next();
    ctx.reply('Unauthorized. This bot is for Calls Cubes management only.');
  });

  // ==================== START / HELP ====================
  bot.start((ctx) => ctx.replyWithMarkdownV2(escape(`
🏢 CALLS CUBES ENGINE
━━━━━━━━━━━━━━━━━━━
Your AI-powered command center.

Use /help to see all commands.
Use /stats for a quick dashboard.
`)));

  bot.help((ctx) => ctx.reply(`
📋 CALLS CUBES COMMANDS
━━━━━━━━━━━━━━━━━━━━━━

👤 BUYERS
/add_buyer - Add new buyer
/buyers - List all buyers
/buyer <id> - Buyer details

📡 PUBLISHERS
/add_publisher - Add new publisher
/publishers - List all publishers
/publisher <id> - Publisher details

📢 CAMPAIGNS
/add_campaign - Add new campaign
/campaigns - Active campaigns
/pause <id> - Pause campaign
/resume <id> - Resume campaign
/campaign <id> - Campaign details

🔗 ASSIGNMENTS
/assign <pub_id> <camp_id> - Assign publisher
/share_did <pub_id> <camp_id> <DID> - Share DID
/camp_pubs <camp_id> - Publishers on campaign

📊 REPORTS
/stats - Dashboard overview
/weekly - Weekly P&L
/leads - New form submissions
/log <camp_id> <pub_id> <total> <billable> <revenue> <payout> - Log calls

📣 BROADCAST
/notify_all <message> - Message all publishers
/notify_campaign <camp_id> <message> - Message campaign publishers

⚙️ SYSTEM
/health - System status
/help - Show this menu
  `));

  // ==================== BUYERS ====================
  bot.command('add_buyer', (ctx) => {
    const s = getSession(ctx.chat.id);
    s.action = 'add_buyer';
    s.step = 0;
    s.data = {};
    ctx.reply('➕ ADD NEW BUYER\n\nStep 1/6: Enter buyer NAME:');
  });

  bot.command('buyers', async (ctx) => {
    const buyers = await db.getBuyers();
    if (!buyers.length) return ctx.reply('No buyers yet. Use /add_buyer');
    const list = buyers.map(b =>
      `#${b.id} | ${b.name}${b.company ? ' ('+b.company+')' : ''} | ${b.verified ? '✅' : '❌'} | ${b.phone || '-'}`
    ).join('\n');
    ctx.reply(`👤 BUYERS (${buyers.length})\n━━━━━━━━━━━━━━━\n${list}`);
  });

  bot.command('buyer', async (ctx) => {
    const id = ctx.message.text.split(' ')[1];
    if (!id) return ctx.reply('Usage: /buyer <id>');
    const b = await db.getBuyer(id);
    if (!b) return ctx.reply('Buyer not found');
    ctx.reply(`👤 BUYER #${b.id}\n━━━━━━━━━━━━━━━\nName: ${b.name}\nCompany: ${b.company||'-'}\nPhone: ${b.phone||'-'}\nEmail: ${b.email||'-'}\nWhatsApp: ${b.whatsapp||'-'}\nPlatform: ${b.platform||'-'}\nVerified: ${b.verified?'✅':'❌'}\nPayment: ${b.payment_terms||'-'}\nNotes: ${b.notes||'-'}\nAdded: ${new Date(b.created_at).toLocaleDateString()}`);
  });

  // ==================== PUBLISHERS ====================
  bot.command('add_publisher', (ctx) => {
    const s = getSession(ctx.chat.id);
    s.action = 'add_publisher';
    s.step = 0;
    s.data = {};
    ctx.reply('➕ ADD NEW PUBLISHER\n\nStep 1/6: Enter publisher NAME:');
  });

  bot.command('publishers', async (ctx) => {
    const pubs = await db.getPublishers();
    if (!pubs.length) return ctx.reply('No publishers yet. Use /add_publisher');
    const list = pubs.map(p =>
      `#${p.id} | ${p.name}${p.company ? ' ('+p.company+')' : ''} | ${p.phone || '-'}`
    ).join('\n');
    ctx.reply(`📡 PUBLISHERS (${pubs.length})\n━━━━━━━━━━━━━━━━━━\n${list}`);
  });

  bot.command('publisher', async (ctx) => {
    const id = ctx.message.text.split(' ')[1];
    if (!id) return ctx.reply('Usage: /publisher <id>');
    const p = await db.getPublisher(id);
    if (!p) return ctx.reply('Publisher not found');
    const camps = await db.getPublisherCampaigns(id);
    const campList = camps.length ? camps.map(c => `  - ${c.campaign_name} (${c.type}) $${c.publisher_rate}/lead`).join('\n') : '  None';
    ctx.reply(`📡 PUBLISHER #${p.id}\n━━━━━━━━━━━━━━━━━━\nName: ${p.name}\nCompany: ${p.company||'-'}\nPhone: ${p.phone||'-'}\nEmail: ${p.email||'-'}\nWhatsApp: ${p.whatsapp||'-'}\nTeams: ${p.teams_id||'-'}\nPlatform: ${p.platform||'-'}\nNotes: ${p.notes||'-'}\n\nActive Campaigns:\n${campList}`);
  });

  // ==================== CAMPAIGNS ====================
  bot.command('add_campaign', (ctx) => {
    const s = getSession(ctx.chat.id);
    s.action = 'add_campaign';
    s.step = 0;
    s.data = {};
    ctx.reply('➕ ADD NEW CAMPAIGN\n\nStep 1/10: Enter campaign NAME (e.g. "ACA U65 CPL"):');
  });

  bot.command('campaigns', async (ctx) => {
    const camps = await db.getCampaigns();
    if (!camps.length) return ctx.reply('No active campaigns. Use /add_campaign');
    const list = camps.map(c =>
      `#${c.id} | ${c.name} | ${c.type} | ${c.geo} | $${c.publisher_rate}/lead | ${c.vertical}`
    ).join('\n');
    ctx.reply(`📢 ACTIVE CAMPAIGNS (${camps.length})\n━━━━━━━━━━━━━━━━━━━━━━━\n${list}\n\n💡 Use /campaign <id> for details`);
  });

  bot.command('campaign', async (ctx) => {
    const id = ctx.message.text.split(' ')[1];
    if (!id) return ctx.reply('Usage: /campaign <id>');
    const c = await db.getCampaign(id);
    if (!c) return ctx.reply('Campaign not found');
    const pubs = await db.getCampaignPublishers(id);
    const pubList = pubs.length ? pubs.map(p => `  - ${p.publisher_name} ${p.did_shared?'(DID shared)':'(no DID yet)'}`).join('\n') : '  None assigned';
    ctx.reply(`📢 CAMPAIGN #${c.id}\n━━━━━━━━━━━━━━━━━━━━━\nName: ${c.name}\nVertical: ${c.vertical}\nType: ${c.type}\nGeo: ${c.geo}\nBuyer: ${c.buyer_name||'#'+c.buyer_id} pays $${c.buyer_rate}/lead\nPublisher rate: $${c.publisher_rate}/lead\nCommission: $${c.commission}/lead\nDID: ${c.did||'Not set'}\nTracker: ${c.tracker||'-'} (${c.tracker_type||'-'})\nBuffer: ${c.buffer||'-'}\nHours: ${c.hours||'-'}\nRequirements: ${c.requirements||'-'}\nStatus: ${c.status}\n\nPublishers (${pubs.length}):\n${pubList}`);
  });

  bot.command('pause', async (ctx) => {
    const id = ctx.message.text.split(' ')[1];
    if (!id) return ctx.reply('Usage: /pause <campaign_id>');
    const c = await db.updateCampaignStatus(id, 'paused');
    if (!c) return ctx.reply('Campaign not found');
    ctx.reply(`⏸ Campaign #${c.id} "${c.name}" PAUSED`);
  });

  bot.command('resume', async (ctx) => {
    const id = ctx.message.text.split(' ')[1];
    if (!id) return ctx.reply('Usage: /resume <campaign_id>');
    const c = await db.updateCampaignStatus(id, 'active');
    if (!c) return ctx.reply('Campaign not found');
    ctx.reply(`▶️ Campaign #${c.id} "${c.name}" RESUMED`);
  });

  // ==================== ASSIGNMENTS ====================
  bot.command('assign', async (ctx) => {
    const parts = ctx.message.text.split(' ');
    if (parts.length < 3) return ctx.reply('Usage: /assign <publisher_id> <campaign_id>');
    const [, pubId, campId] = parts;
    try {
      const result = await db.assignPublisher(pubId, campId);
      const pub = await db.getPublisher(pubId);
      const camp = await db.getCampaign(campId);
      ctx.reply(`✅ Assigned "${pub.name}" to "${camp.name}"\n\n⚠️ DID not shared yet. Use:\n/share_did ${pubId} ${campId} <DID_NUMBER>`);
    } catch(e) {
      ctx.reply(`Error: ${e.message}`);
    }
  });

  bot.command('share_did', async (ctx) => {
    const parts = ctx.message.text.split(' ');
    if (parts.length < 4) return ctx.reply('Usage: /share_did <publisher_id> <campaign_id> <DID>');
    const [, pubId, campId, ...didParts] = parts;
    const did = didParts.join(' ');
    const result = await db.shareDID(pubId, campId, did);
    if (!result) return ctx.reply('Assignment not found');
    ctx.reply(`✅ DID shared with publisher #${pubId} for campaign #${campId}\nDID: ${did}`);
  });

  bot.command('camp_pubs', async (ctx) => {
    const id = ctx.message.text.split(' ')[1];
    if (!id) return ctx.reply('Usage: /camp_pubs <campaign_id>');
    const pubs = await db.getCampaignPublishers(id);
    if (!pubs.length) return ctx.reply('No publishers assigned to this campaign');
    const list = pubs.map(p =>
      `#${p.publisher_id} | ${p.publisher_name} | ${p.did_shared?'DID: '+p.assigned_did:'No DID'} | ${p.whatsapp||'-'}`
    ).join('\n');
    ctx.reply(`📡 Publishers on Campaign #${id}\n━━━━━━━━━━━━━━━━━━\n${list}`);
  });

  // ==================== REPORTS ====================
  bot.command('stats', async (ctx) => {
    const s = await db.getStats();
    const w = await db.getWeeklyStats();
    ctx.reply(`📊 CALLS CUBES DASHBOARD
━━━━━━━━━━━━━━━━━━━━━━━
👤 Buyers: ${s.buyers}
📡 Publishers: ${s.publishers}
📢 Active Campaigns: ${s.campaigns}
📩 New Leads: ${s.newLeads}

💰 THIS WEEK
Revenue: $${w.revenue}
Payouts: $${w.payout}
Profit: $${w.profit}
Calls: ${w.calls} (${w.billable} billable)

🎯 ALL TIME
Total Revenue: $${s.totalRevenue}
Total Profit: $${s.totalProfit}`);
  });

  bot.command('weekly', async (ctx) => {
    const w = await db.getWeeklyStats();
    ctx.reply(`📊 WEEKLY P&L\n━━━━━━━━━━━━━━━\nRevenue: $${w.revenue}\nPayouts: -$${w.payout}\nProfit: $${w.profit}\nTotal Calls: ${w.calls}\nBillable: ${w.billable}`);
  });

  bot.command('leads', async (ctx) => {
    const leads = await db.getLeads('new', 10);
    if (!leads.length) return ctx.reply('No new leads');
    const list = leads.map(l =>
      `#${l.id} [${l.form_type}] ${l.name||'-'} | ${l.email||'-'} | ${l.phone||'-'} | ${new Date(l.created_at).toLocaleString()}`
    ).join('\n\n');
    ctx.reply(`📩 NEW LEADS (${leads.length})\n━━━━━━━━━━━━━━━\n${list}`);
  });

  bot.command('log', async (ctx) => {
    const parts = ctx.message.text.split(' ');
    if (parts.length < 7) return ctx.reply('Usage: /log <campaign_id> <publisher_id> <total_calls> <billable_calls> <revenue> <payout>');
    const [, campId, pubId, total, billable, revenue, payout] = parts;
    const profit = parseFloat(revenue) - parseFloat(payout);
    const log = await db.addCallLog({
      campaign_id: campId, publisher_id: pubId,
      total_calls: parseInt(total), billable_calls: parseInt(billable),
      revenue: parseFloat(revenue), payout: parseFloat(payout), profit
    });
    ctx.reply(`✅ Call log recorded\nCampaign #${campId} | Publisher #${pubId}\nCalls: ${total} (${billable} billable)\nRevenue: $${revenue} | Payout: $${payout} | Profit: $${profit.toFixed(2)}`);
  });

  // ==================== BROADCAST ====================
  bot.command('notify_all', async (ctx) => {
    const msg = ctx.message.text.replace('/notify_all ', '');
    if (!msg || msg === '/notify_all') return ctx.reply('Usage: /notify_all <message>');
    const pubs = await db.getPublishers();
    ctx.reply(`📣 Broadcast queued for ${pubs.length} publishers.\n\nMessage: "${msg}"\n\n(WhatsApp/email broadcast coming in Phase 2)`);
  });

  bot.command('notify_campaign', async (ctx) => {
    const parts = ctx.message.text.split(' ');
    const campId = parts[1];
    const msg = parts.slice(2).join(' ');
    if (!campId || !msg) return ctx.reply('Usage: /notify_campaign <campaign_id> <message>');
    const pubs = await db.getCampaignPublishers(campId);
    ctx.reply(`📣 Notification queued for ${pubs.length} publishers on campaign #${campId}.\n\nMessage: "${msg}"`);
  });

  // ==================== HEALTH ====================
  bot.command('health', (ctx) => {
    const uptime = process.uptime();
    const h = Math.floor(uptime/3600);
    const m = Math.floor((uptime%3600)/60);
    ctx.reply(`⚙️ SYSTEM STATUS\n━━━━━━━━━━━━━━━\nStatus: 🟢 Online\nUptime: ${h}h ${m}m\nMemory: ${Math.round(process.memoryUsage().heapUsed/1024/1024)}MB\nNode: ${process.version}\nEnv: ${process.env.NODE_ENV||'development'}`);
  });

  // ==================== CONVERSATIONAL FLOWS ====================
  bot.on('text', async (ctx) => {
    const s = getSession(ctx.chat.id);
    if (!s.action) return;

    const text = ctx.message.text.trim();
    if (text.startsWith('/')) { delete s.action; return; }

    // ADD BUYER FLOW
    if (s.action === 'add_buyer') {
      const fields = ['name','company','phone','email','whatsapp','payment_terms'];
      const prompts = [
        'Step 2/6: COMPANY name (or "skip"):',
        'Step 3/6: PHONE number (or "skip"):',
        'Step 4/6: EMAIL (or "skip"):',
        'Step 5/6: WHATSAPP number (or "skip"):',
        'Step 6/6: PAYMENT TERMS (e.g. "Net 7", "Weekly") (or "skip"):'
      ];
      const val = text.toLowerCase() === 'skip' ? null : text;
      s.data[fields[s.step]] = val;
      s.step++;
      if (s.step < fields.length) {
        ctx.reply(prompts[s.step - 1]);
      } else {
        try {
          const buyer = await db.addBuyer(s.data);
          ctx.reply(`✅ Buyer added!\n\n#${buyer.id} | ${buyer.name}${buyer.company?' ('+buyer.company+')':''}\nPhone: ${buyer.phone||'-'}\nEmail: ${buyer.email||'-'}\n\nUse /buyer ${buyer.id} for full details`);
        } catch(e) { ctx.reply(`Error: ${e.message}`); }
        delete s.action;
      }
      return;
    }

    // ADD PUBLISHER FLOW
    if (s.action === 'add_publisher') {
      const fields = ['name','company','phone','email','whatsapp','teams_id'];
      const prompts = [
        'Step 2/6: COMPANY name (or "skip"):',
        'Step 3/6: PHONE number (or "skip"):',
        'Step 4/6: EMAIL (or "skip"):',
        'Step 5/6: WHATSAPP number (or "skip"):',
        'Step 6/6: TEAMS ID (or "skip"):'
      ];
      const val = text.toLowerCase() === 'skip' ? null : text;
      s.data[fields[s.step]] = val;
      s.step++;
      if (s.step < fields.length) {
        ctx.reply(prompts[s.step - 1]);
      } else {
        try {
          const pub = await db.addPublisher(s.data);
          ctx.reply(`✅ Publisher added!\n\n#${pub.id} | ${pub.name}${pub.company?' ('+pub.company+')':''}\nPhone: ${pub.phone||'-'}\nWhatsApp: ${pub.whatsapp||'-'}\n\nUse /publisher ${pub.id} for full details`);
        } catch(e) { ctx.reply(`Error: ${e.message}`); }
        delete s.action;
      }
      return;
    }

    // ADD CAMPAIGN FLOW
    if (s.action === 'add_campaign') {
      const fields = ['name','vertical','type','geo','buyer_id','buyer_rate','publisher_rate','did','tracker','hours'];
      const prompts = [
        'Step 2/10: VERTICAL (e.g. ACA, Medicare, Auto, Final Expense, SSDI, MVA, Debt):',
        'Step 3/10: TYPE - CPA or CPL:',
        'Step 4/10: GEO (e.g. US, UK, AU) (or "skip" for US):',
        'Step 5/10: BUYER ID (use /buyers to see IDs, or "skip" if unknown):',
        'Step 6/10: BUYER RATE per lead (e.g. 25):',
        'Step 7/10: PUBLISHER RATE per lead (e.g. 18):',
        'Step 8/10: DID number (or "skip" - share later):',
        'Step 9/10: TRACKER link (Ringba/TrackDrive URL) (or "skip"):',
        'Step 10/10: CAMPAIGN HOURS (e.g. "9AM-6PM EST Mon-Fri") (or "skip"):'
      ];
      const val = text.toLowerCase() === 'skip' ? null : text;
      s.data[fields[s.step]] = val;
      s.step++;
      if (s.step < fields.length) {
        ctx.reply(prompts[s.step - 1]);
      } else {
        try {
          const buyerRate = parseFloat(s.data.buyer_rate) || 0;
          const pubRate = parseFloat(s.data.publisher_rate) || 0;
          s.data.commission = buyerRate - pubRate;
          s.data.type = (s.data.type || 'CPL').toUpperCase();
          s.data.geo = s.data.geo || 'US';
          const camp = await db.addCampaign(s.data);
          ctx.reply(`✅ Campaign added!\n\n#${camp.id} | ${camp.name}\nVertical: ${camp.vertical} | Type: ${camp.type} | Geo: ${camp.geo}\nBuyer pays: $${camp.buyer_rate} | Publisher gets: $${camp.publisher_rate}\n💰 Your commission: $${camp.commission}/lead\n\nUse /campaign ${camp.id} for full details\nUse /assign <publisher_id> ${camp.id} to assign publishers`);
        } catch(e) { ctx.reply(`Error: ${e.message}`); }
        delete s.action;
      }
      return;
    }
  });

  return bot;
}

// Send notification to director
async function notifyDirector(bot, message) {
  try {
    await bot.telegram.sendMessage(DIRECTOR, message);
  } catch(e) { console.error('[BOT] Failed to notify director:', e.message); }
}

function escape(text) {
  return text.replace(/([_*\[\]()~`>#+\-=|{}.!])/g, '\\$1');
}

module.exports = { createBot, notifyDirector };
