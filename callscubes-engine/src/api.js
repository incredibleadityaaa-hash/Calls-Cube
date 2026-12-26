const express = require('express');
const cors = require('cors');
const path = require('path');
const { db } = require('./db');
const { Resend } = require('resend');
const { getCarrierClient, clearCarrierCache, routeInboundCall, processTelnyxWebhook, provisionBYOCCarrier, deprovisionBYOCCarrier } = require('./phone');

// Resend email client
const resend = new Resend(process.env.RESEND_API_KEY);

// Fire n8n webhook for automation workflows (non-blocking)
const N8N_WEBHOOK = 'https://callscubes-n8n.onrender.com/webhook/new-contact';
const N8N_FOLLOWUP_WEBHOOK = 'https://callscubes-n8n.onrender.com/webhook/lead-followup';
const N8N_EMAIL_REPLY_WEBHOOK = 'https://callscubes-n8n.onrender.com/webhook/lead-email-reply';
const N8N_EMAIL_DRIP_WEBHOOK = 'https://callscubes-n8n.onrender.com/webhook/lead-drip';
function fireN8nWebhook(data) {
  fetch(N8N_WEBHOOK, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }).catch(e => console.error('[n8n] Webhook fire failed:', e.message));
}
// Fire lead follow-up reminder webhook (triggers 1hr delayed Telegram reminder)
function fireFollowupWebhook(data) {
  fetch(N8N_FOLLOWUP_WEBHOOK, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }).catch(e => console.error('[n8n] Followup webhook fire failed:', e.message));
}
// Fire email automation webhooks (auto-reply + drip sequence)
function fireEmailWebhooks(data) {
  fetch(N8N_EMAIL_REPLY_WEBHOOK, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }).catch(e => console.error('[n8n] Email reply webhook failed:', e.message));
  fetch(N8N_EMAIL_DRIP_WEBHOOK, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }).catch(e => console.error('[n8n] Email drip webhook failed:', e.message));
}

function createAPI(bot) {
  const app = express();
  app.use(cors());
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  const DIRECTOR = process.env.DIRECTOR_CHAT_ID;

  // Serve static dashboard files
  app.use('/static', express.static(path.join(__dirname, '..', 'public')));
  app.get('/dashboard', (req, res) => res.sendFile(path.join(__dirname, '..', 'public', 'dashboard.html')));

  // Health check (also keeps Render free tier alive)
  app.get('/', (req, res) => res.json({ status: 'ok', service: 'Calls Cubes Engine', uptime: process.uptime() }));
  app.get('/health', (req, res) => res.json({ status: 'ok', uptime: process.uptime() }));

  // ==================== FORM SUBMISSIONS ====================

  // Publisher application from website
  app.post('/api/publisher', async (req, res) => {
    try {
      const { name, company, phone, email, whatsapp, teams_id, message, campaigns } = req.body;
      const lead = await db.addLead({
        form_type: 'publisher', name, company, phone, email,
        whatsapp, teams_id, message, campaigns_interested: campaigns
      });

      // Notify director via Telegram
      const msg = `📩 NEW PUBLISHER APPLICATION\n━━━━━━━━━━━━━━━━━━━━━━━\nName: ${name||'-'}\nCompany: ${company||'-'}\nPhone: ${phone||'-'}\nEmail: ${email||'-'}\nWhatsApp: ${whatsapp||'-'}\nTeams: ${teams_id||'-'}\nMessage: ${message||'-'}\nCampaigns: ${campaigns||'-'}\n\n🔗 Lead #${lead.id}`;
      if (bot) bot.telegram.sendMessage(DIRECTOR, msg).catch(()=>{});
      // Fire n8n automation webhooks
      const webhookData = { name, company, phone, email, type: 'Publisher', message: message || campaigns || '-', lead_id: lead.id };
      fireN8nWebhook(webhookData);
      fireFollowupWebhook(webhookData);
      fireEmailWebhooks(webhookData);

      res.json({ success: true, message: 'Application received. We will contact you shortly.' });
    } catch(e) {
      console.error('[API] Publisher form error:', e);
      res.status(500).json({ success: false, error: 'Server error' });
    }
  });

  // Buyer application from website
  app.post('/api/buyer', async (req, res) => {
    try {
      const { name, company, phone, email, whatsapp, message, campaigns } = req.body;
      const lead = await db.addLead({
        form_type: 'buyer', name, company, phone, email,
        whatsapp, message, campaigns_interested: campaigns
      });

      const msg = `📩 NEW BUYER APPLICATION\n━━━━━━━━━━━━━━━━━━━━━━\nName: ${name||'-'}\nCompany: ${company||'-'}\nPhone: ${phone||'-'}\nEmail: ${email||'-'}\nWhatsApp: ${whatsapp||'-'}\nMessage: ${message||'-'}\nCampaigns: ${campaigns||'-'}\n\n🔗 Lead #${lead.id}`;
      if (bot) bot.telegram.sendMessage(DIRECTOR, msg).catch(()=>{});
      // Fire n8n automation webhooks
      const webhookData = { name, company, phone, email, type: 'Buyer', message: message || campaigns || '-', lead_id: lead.id };
      fireN8nWebhook(webhookData);
      fireFollowupWebhook(webhookData);
      fireEmailWebhooks(webhookData);

      res.json({ success: true, message: 'Application received. We will contact you shortly.' });
    } catch(e) {
      console.error('[API] Buyer form error:', e);
      res.status(500).json({ success: false, error: 'Server error' });
    }
  });

  // Contact form from website
  app.post('/api/contact', async (req, res) => {
    try {
      const { name, phone, email, message } = req.body;
      const lead = await db.addLead({
        form_type: 'contact', name, phone, email, message
      });

      const msg = `📩 NEW CONTACT MESSAGE\n━━━━━━━━━━━━━━━━━━━━━\nName: ${name||'-'}\nPhone: ${phone||'-'}\nEmail: ${email||'-'}\nMessage: ${message||'-'}\n\n🔗 Lead #${lead.id}`;
      if (bot) bot.telegram.sendMessage(DIRECTOR, msg).catch(()=>{});
      // Fire n8n automation webhooks
      const webhookData = { name, phone, email, type: 'Contact', message: message || '-', lead_id: lead.id };
      fireN8nWebhook(webhookData);
      fireFollowupWebhook(webhookData);
      fireEmailWebhooks(webhookData);

      res.json({ success: true, message: 'Message received. We will get back to you.' });
    } catch(e) {
      console.error('[API] Contact form error:', e);
      res.status(500).json({ success: false, error: 'Server error' });
    }
  });

  // Newsletter subscription
  app.post('/api/newsletter', async (req, res) => {
    try {
      const { email } = req.body;
      const lead = await db.addLead({ form_type: 'newsletter', email });

      const msg = `📧 NEW NEWSLETTER SUB\n${email}`;
      if (bot) bot.telegram.sendMessage(DIRECTOR, msg).catch(()=>{});
      // Fire n8n automation webhook
      fireN8nWebhook({ email, type: 'Newsletter', message: 'Newsletter subscription' });

      res.json({ success: true, message: 'Subscribed successfully!' });
    } catch(e) {
      res.status(500).json({ success: false, error: 'Server error' });
    }
  });

  // ==================== PUBLIC API (for website) ====================

  // Get active campaigns (for website auto-update) - HIDES buyer info
  app.get('/api/campaigns', async (req, res) => {
    try {
      const camps = await db.getCampaigns('active');
      const safe = camps.map(c => ({
        id: c.id,
        name: c.name,
        vertical: c.vertical,
        type: c.type,
        geo: c.geo,
        rate: c.publisher_rate,
        hours: c.hours,
        requirements: c.requirements
      }));
      res.json({ success: true, campaigns: safe });
    } catch(e) {
      res.status(500).json({ success: false, error: 'Server error' });
    }
  });

  // Weekly lead summary (for n8n weekly report workflow)
  app.get('/api/leads/weekly', async (req, res) => {
    try {
      const summary = await db.getWeeklyLeadSummary();
      const weeklyStats = await db.getWeeklyStats();
      res.json({ success: true, leads: summary, calls: weeklyStats });
    } catch(e) {
      res.status(500).json({ success: false, error: 'Server error' });
    }
  });

  // Get campaign count and verticals (for website stats)
  app.get('/api/stats', async (req, res) => {
    try {
      const stats = await db.getStats();
      res.json({
        success: true,
        activeCampaigns: stats.campaigns,
        publishers: stats.publishers
      });
    } catch(e) {
      res.status(500).json({ success: false, error: 'Server error' });
    }
  });

  // ── Internal email sending endpoint (called by n8n workflows) ──
  app.post('/api/internal/send-email', async (req, res) => {
    try {
      const { to, subject, html, from_name, from_email } = req.body;
      if (!to || !subject || !html) {
        return res.status(400).json({ success: false, error: 'Missing to, subject, or html' });
      }
      const sender = (from_name || 'Calls Cubes') + ' <' + (from_email || 'hello@callscubes.live') + '>';
      const result = await resend.emails.send({
        from: sender,
        to: Array.isArray(to) ? to : [to],
        subject,
        html
      });
      console.log('[Email] Sent to', to, '| ID:', result.data?.id);
      res.json({ success: true, id: result.data?.id });
    } catch(e) {
      console.error('[Email] Send failed:', e.message);
      res.status(500).json({ success: false, error: e.message });
    }
  });

  // ==================== PHONE SYSTEM: CARRIERS ====================

  app.get('/api/phone/carriers', async (req, res) => {
    try {
      const carriers = await db.getCarriers(req.query.status || 'active');
      res.json({ success: true, carriers });
    } catch(e) { res.status(500).json({ success: false, error: e.message }); }
  });

  app.post('/api/phone/carriers', async (req, res) => {
    try {
      const body = { ...req.body };
      let byocInfo = null;

      // Auto-provision Telnyx Credential Connection (inbound) + FQDN
      // Connection (outbound) for BYOC VoIP carriers
      if (body.type === 'sip' && body.use_telnyx_byoc) {
        const protocol = req.headers['x-forwarded-proto'] || req.protocol;
        const host = req.headers['x-forwarded-host'] || req.get('host');
        const webhookUrl = `${protocol}://${host}/api/phone/webhook/telnyx`;
        const prov = await provisionBYOCCarrier(body, webhookUrl);

        // Store Telnyx entity IDs + the inbound creds (needed if user forgets to copy them)
        body.telnyx_connection_id = prov.telnyx_connection_id;
        body.telnyx_outbound_connection_id = prov.telnyx_outbound_connection_id;
        body.telnyx_fqdn_id = prov.telnyx_fqdn_id;
        body.telnyx_ovp_id = prov.telnyx_ovp_id;
        body.inbound_sip_username = prov.inbound_sip_username;
        body.inbound_sip_password = prov.inbound_sip_password;
        // Keep vendor outbound creds as-is (already on body from user input):
        //   sip_host, sip_username, sip_password, sip_port

        byocInfo = {
          inbound: {
            telnyx_connection_id: prov.telnyx_connection_id,
            sip_host: prov.inbound_sip_host,
            sip_port: prov.inbound_sip_port,
            sip_username: prov.inbound_sip_username,
            sip_password: prov.inbound_sip_password,
            sip_uri_template: prov.inbound_sip_uri
          },
          outbound: {
            configured: prov.outbound_configured,
            error: prov.outbound_error,
            telnyx_outbound_connection_id: prov.telnyx_outbound_connection_id,
            telnyx_fqdn_id: prov.telnyx_fqdn_id,
            telnyx_ovp_id: prov.telnyx_ovp_id,
            vendor_sip_host: body.sip_host,
            vendor_sip_port: body.sip_port,
            vendor_sip_username: body.sip_username
          },
          webhook_url: webhookUrl
        };
      }

      const carrier = await db.addCarrier(body);
      clearCarrierCache();
      res.json({ success: true, carrier, byoc: byocInfo });
    } catch(e) {
      console.error('[POST carriers] error:', e);
      res.status(500).json({ success: false, error: e.message });
    }
  });

  app.put('/api/phone/carriers/:id', async (req, res) => {
    try {
      const carrier = await db.updateCarrier(req.params.id, req.body);
      clearCarrierCache(parseInt(req.params.id));
      res.json({ success: true, carrier });
    } catch(e) { res.status(500).json({ success: false, error: e.message }); }
  });

  app.delete('/api/phone/carriers/:id', async (req, res) => {
    try {
      const carrier = await db.getCarrier(req.params.id);
      let deprov = null;
      // If it's a BYOC carrier with a Telnyx connection, deprovision it first
      if (carrier && carrier.type === 'sip' && carrier.telnyx_connection_id) {
        deprov = await deprovisionBYOCCarrier(carrier);
      }
      await db.deleteCarrier(req.params.id);
      clearCarrierCache(parseInt(req.params.id));
      res.json({ success: true, deprov });
    } catch(e) { res.status(500).json({ success: false, error: e.message }); }
  });

  // Test carrier connection
  app.post('/api/phone/carriers/:id/test', async (req, res) => {
    try {
      const client = await getCarrierClient(parseInt(req.params.id));
      if (client.type === 'telnyx') {
        const nums = await client.listNumbers();
        res.json({ success: true, message: `Connected! ${nums.data?.length || 0} numbers on account.` });
      } else if (client.type === 'twilio') {
        const nums = await client.searchNumbers({ limit: 1 });
        res.json({ success: true, message: 'Twilio connected!' });
      } else {
        res.json({ success: true, message: `Carrier ${client.name} configured (SIP/custom — no API test).` });
      }
    } catch(e) { res.status(400).json({ success: false, error: e.message }); }
  });

  // ==================== PHONE SYSTEM: DIDs ====================

  app.get('/api/phone/dids', async (req, res) => {
    try {
      const dids = await db.getDIDs({ status: req.query.status || 'active', carrier_id: req.query.carrier_id, campaign_id: req.query.campaign_id });
      res.json({ success: true, dids });
    } catch(e) { res.status(500).json({ success: false, error: e.message }); }
  });

  app.post('/api/phone/dids', async (req, res) => {
    try {
      const did = await db.addDID(req.body);
      res.json({ success: true, did });
    } catch(e) { res.status(500).json({ success: false, error: e.message }); }
  });

  app.put('/api/phone/dids/:id', async (req, res) => {
    try {
      const did = await db.updateDID(req.params.id, req.body);
      res.json({ success: true, did });
    } catch(e) { res.status(500).json({ success: false, error: e.message }); }
  });

  app.delete('/api/phone/dids/:id', async (req, res) => {
    try {
      await db.deleteDID(req.params.id);
      res.json({ success: true });
    } catch(e) { res.status(500).json({ success: false, error: e.message }); }
  });

  // Search available numbers from carrier
  app.get('/api/phone/dids/search', async (req, res) => {
    try {
      const { carrier_id, country, state, city, area_code, contains, limit } = req.query;
      if (!carrier_id) return res.status(400).json({ success: false, error: 'carrier_id required' });
      const client = await getCarrierClient(parseInt(carrier_id));
      const results = await client.searchNumbers({
        country: country || 'US', state, city, areaCode: area_code, contains, limit: parseInt(limit) || 10
      });
      res.json({ success: true, numbers: results.data || results.available_phone_numbers || [] });
    } catch(e) { res.status(500).json({ success: false, error: e.message }); }
  });

  // Buy a number from carrier and register as DID
  app.post('/api/phone/dids/buy', async (req, res) => {
    try {
      const { carrier_id, number, campaign_id, label } = req.body;
      if (!carrier_id || !number) return res.status(400).json({ success: false, error: 'carrier_id and number required' });
      const client = await getCarrierClient(parseInt(carrier_id));
      const result = await client.buyNumber(number);
      // Register in our database
      const did = await db.addDID({ number, carrier_id: parseInt(carrier_id), campaign_id, label, type: 'tracking' });
      res.json({ success: true, did, carrier_result: result });
    } catch(e) { res.status(500).json({ success: false, error: e.message }); }
  });

  // ==================== PHONE SYSTEM: BUYER ROUTES ====================

  app.get('/api/phone/routes', async (req, res) => {
    try {
      const routes = req.query.campaign_id
        ? await db.getBuyerRoutes(parseInt(req.query.campaign_id))
        : await db.getAllBuyerRoutes();
      res.json({ success: true, routes });
    } catch(e) { res.status(500).json({ success: false, error: e.message }); }
  });

  app.post('/api/phone/routes', async (req, res) => {
    try {
      const route = await db.addBuyerRoute(req.body);
      res.json({ success: true, route });
    } catch(e) { res.status(500).json({ success: false, error: e.message }); }
  });

  app.put('/api/phone/routes/:id', async (req, res) => {
    try {
      const route = await db.updateBuyerRoute(req.params.id, req.body);
      res.json({ success: true, route });
    } catch(e) { res.status(500).json({ success: false, error: e.message }); }
  });

  app.delete('/api/phone/routes/:id', async (req, res) => {
    try {
      await db.deleteBuyerRoute(req.params.id);
      res.json({ success: true });
    } catch(e) { res.status(500).json({ success: false, error: e.message }); }
  });

  // ==================== PHONE SYSTEM: CALL RECORDS ====================

  app.get('/api/phone/calls', async (req, res) => {
    try {
      const calls = await db.getCallRecords({
        campaign_id: req.query.campaign_id ? parseInt(req.query.campaign_id) : undefined,
        buyer_id: req.query.buyer_id ? parseInt(req.query.buyer_id) : undefined,
        disposition: req.query.disposition,
        billable: req.query.billable === 'true' ? true : (req.query.billable === 'false' ? false : undefined),
        from_date: req.query.from_date,
        to_date: req.query.to_date,
        limit: parseInt(req.query.limit) || 100
      });
      res.json({ success: true, calls });
    } catch(e) { res.status(500).json({ success: false, error: e.message }); }
  });

  app.get('/api/phone/calls/live', async (req, res) => {
    try {
      const calls = await db.getLiveCalls();
      res.json({ success: true, calls });
    } catch(e) { res.status(500).json({ success: false, error: e.message }); }
  });

  app.get('/api/phone/calls/stats', async (req, res) => {
    try {
      const stats = await db.getCallStats(parseInt(req.query.days) || 7);
      res.json({ success: true, stats });
    } catch(e) { res.status(500).json({ success: false, error: e.message }); }
  });

  app.get('/api/phone/calls/:callSid', async (req, res) => {
    try {
      const call = await db.getCallRecord(req.params.callSid);
      if (!call) return res.status(404).json({ success: false, error: 'Call not found' });
      res.json({ success: true, call });
    } catch(e) { res.status(500).json({ success: false, error: e.message }); }
  });

  // ==================== PHONE SYSTEM: CALL CONTROL ====================

  // Initiate outbound call
  app.post('/api/phone/call/initiate', async (req, res) => {
    try {
      const { carrier_id, to, from, campaign_id } = req.body;
      if (!carrier_id || !to || !from) return res.status(400).json({ success: false, error: 'carrier_id, to, and from required' });
      const client = await getCarrierClient(parseInt(carrier_id));
      if (client.type === 'telnyx') {
        const webhookUrl = `${process.env.RENDER_EXTERNAL_URL || process.env.SELF_URL}/api/phone/webhook/telnyx`;
        const result = await client._request('POST', '/calls', {
          connection_id: client.carrier.telnyx_connection_id,
          to, from,
          webhook_url: webhookUrl,
          webhook_url_method: 'POST'
        });
        const callRecord = await db.createCallRecord({
          call_sid: result.data?.call_session_id || result.data?.call_control_id,
          carrier_id: parseInt(carrier_id),
          caller_number: from,
          did_number: from,
          buyer_number: to,
          direction: 'outbound',
          campaign_id,
          disposition: 'initiated'
        });
        res.json({ success: true, call: callRecord, carrier_data: result.data });
      } else {
        res.status(400).json({ success: false, error: 'Outbound calling only supported for Telnyx carrier currently' });
      }
    } catch(e) { res.status(500).json({ success: false, error: e.message }); }
  });

  // Hangup active call
  app.post('/api/phone/call/:callSid/hangup', async (req, res) => {
    try {
      const record = await db.getCallRecord(req.params.callSid);
      if (!record) return res.status(404).json({ success: false, error: 'Call not found' });
      const meta = record.metadata ? (typeof record.metadata === 'string' ? JSON.parse(record.metadata) : record.metadata) : {};
      const client = await getCarrierClient(record.carrier_id);
      await client.hangupCall(meta.telnyx_call_control_id || req.params.callSid);
      res.json({ success: true });
    } catch(e) { res.status(500).json({ success: false, error: e.message }); }
  });

  // ==================== PHONE SYSTEM: WEBHOOKS ====================

  // Telnyx webhook receiver
  app.post('/api/phone/webhook/telnyx', async (req, res) => {
    try {
      const event = req.body.data || req.body;
      console.log(`[TELNYX-WH] ${event.event_type} | ${event.payload?.call_control_id || 'no-id'}`);
      // Process async — respond immediately
      processTelnyxWebhook(event, bot).catch(e => console.error('[TELNYX-WH] Process error:', e.message));
      res.json({ ok: true });
    } catch(e) {
      console.error('[TELNYX-WH] Error:', e.message);
      res.status(200).json({ ok: true }); // Always 200 to prevent retries
    }
  });

  // Twilio webhook receiver (TwiML response)
  app.post('/api/phone/webhook/twilio', async (req, res) => {
    try {
      const { CallSid, From, To, CallStatus, Direction } = req.body;
      console.log(`[TWILIO-WH] ${CallStatus} | ${CallSid} | ${From} → ${To}`);

      if (CallStatus === 'ringing' && Direction === 'inbound') {
        const routing = await routeInboundCall(To, From);
        if (routing.action === 'bridge' && routing.destination) {
          // Create call record
          await db.createCallRecord({
            call_sid: CallSid,
            carrier_id: routing.did.carrier_id,
            did_id: routing.did.id,
            campaign_id: routing.campaignId,
            buyer_id: routing.buyerId,
            route_id: routing.route.id,
            caller_number: From,
            did_number: To,
            buyer_number: routing.destination,
            direction: 'inbound',
            disposition: 'ringing'
          });
          // TwiML response — dial buyer
          res.type('text/xml').send(`<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Dial callerId="${To}" record="record-from-answer" timeout="45" action="${process.env.RENDER_EXTERNAL_URL || ''}/api/phone/webhook/twilio/status">
    <Number>${routing.destination}</Number>
  </Dial>
</Response>`);
          return;
        }
        // No route — play message
        res.type('text/xml').send(`<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="alice">Thank you for calling. All agents are currently busy. Please try again later.</Say>
  <Hangup/>
</Response>`);
        return;
      }

      res.type('text/xml').send(`<Response></Response>`);
    } catch(e) {
      console.error('[TWILIO-WH] Error:', e.message);
      res.type('text/xml').send(`<Response><Say>An error occurred.</Say><Hangup/></Response>`);
    }
  });

  // Twilio status callback
  app.post('/api/phone/webhook/twilio/status', async (req, res) => {
    try {
      const { CallSid, CallDuration, RecordingUrl, DialCallStatus } = req.body;
      const durationSec = parseInt(CallDuration) || 0;

      const record = await db.getCallRecord(CallSid);
      if (record) {
        let billable = false;
        let buyerCharge = 0;
        if (record.route_id) {
          const routes = await db.getBuyerRoutes(record.campaign_id);
          const route = routes.find(r => r.id === record.route_id);
          if (route && durationSec >= route.min_duration_for_billing) {
            billable = true;
            buyerCharge = parseFloat(route.bid_per_call || 0);
          }
        }
        await db.updateCallRecord(CallSid, {
          ended_at: new Date(),
          duration_sec: durationSec,
          talk_time_sec: durationSec,
          disposition: DialCallStatus === 'completed' ? 'completed' : DialCallStatus,
          billable,
          buyer_charge: buyerCharge,
          recording_url: RecordingUrl || null
        });
      }
      res.type('text/xml').send(`<Response></Response>`);
    } catch(e) {
      res.type('text/xml').send(`<Response></Response>`);
    }
  });

  // ==================== PHONE SYSTEM: DASHBOARD DATA ====================

  app.get('/api/phone/dashboard', async (req, res) => {
    try {
      const [carriers, dids, routes, liveCalls, stats7d, statsToday] = await Promise.all([
        db.getCarriers(),
        db.getDIDs({}),
        db.getAllBuyerRoutes(),
        db.getLiveCalls(),
        db.getCallStats(7),
        db.getCallStats(1)
      ]);
      res.json({
        success: true,
        dashboard: {
          carriers: carriers.length,
          dids: dids.length,
          routes: routes.length,
          liveCalls: liveCalls.length,
          today: statsToday,
          week: stats7d
        }
      });
    } catch(e) { res.status(500).json({ success: false, error: e.message }); }
  });

  return app;
}

module.exports = { createAPI };
