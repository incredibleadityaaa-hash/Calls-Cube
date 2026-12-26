/**
 * Calls Cubes Phone System
 * Carrier abstraction + Call routing + Telnyx/Twilio integration
 */
const { db } = require('./db');

// ==================== CARRIER ABSTRACTION ====================

class CarrierClient {
  constructor(carrier) {
    this.carrier = carrier;
    this.id = carrier.id;
    this.type = carrier.type;
    this.name = carrier.name;
  }

  // Override in subclasses
  async answerCall(callSid, webhookUrl) { throw new Error('Not implemented'); }
  async bridgeCall(callSid, destination, opts={}) { throw new Error('Not implemented'); }
  async hangupCall(callSid) { throw new Error('Not implemented'); }
  async startRecording(callSid) { throw new Error('Not implemented'); }
  async playAudio(callSid, audioUrl) { throw new Error('Not implemented'); }
  async searchNumbers(opts={}) { throw new Error('Not implemented'); }
  async buyNumber(number) { throw new Error('Not implemented'); }
  async releaseNumber(number) { throw new Error('Not implemented'); }
}

// ==================== TELNYX CARRIER ====================

class TelnyxClient extends CarrierClient {
  constructor(carrier) {
    super(carrier);
    this.apiKey = carrier.api_key;
    this.baseUrl = 'https://api.telnyx.com/v2';
  }

  async _request(method, path, body) {
    const opts = {
      method,
      headers: {
        'Authorization': `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json'
      }
    };
    if (body) opts.body = JSON.stringify(body);
    const res = await fetch(`${this.baseUrl}${path}`, opts);
    const data = await res.json();
    if (!res.ok) {
      const errMsg = data.errors ? data.errors.map(e => e.detail || e.title).join('; ') : JSON.stringify(data);
      throw new Error(`Telnyx API ${res.status}: ${errMsg}`);
    }
    return data;
  }

  async answerCall(callControlId, webhookUrl) {
    return this._request('POST', `/calls/${callControlId}/actions/answer`, {
      client_state: Buffer.from(JSON.stringify({ ts: Date.now() })).toString('base64')
    });
  }

  async bridgeCall(callControlId, destination, opts = {}) {
    return this._request('POST', `/calls/${callControlId}/actions/transfer`, {
      to: destination,
      from: opts.callerId || opts.did_number,
      timeout_secs: opts.timeout || 60,
      custom_headers: opts.headers || [],
      client_state: opts.clientState ? Buffer.from(JSON.stringify(opts.clientState)).toString('base64') : undefined
    });
  }

  async hangupCall(callControlId) {
    return this._request('POST', `/calls/${callControlId}/actions/hangup`, {});
  }

  async startRecording(callControlId, opts = {}) {
    return this._request('POST', `/calls/${callControlId}/actions/record_start`, {
      format: opts.format || 'mp3',
      channels: opts.channels || 'dual',
      play_beep: opts.playBeep || false
    });
  }

  async stopRecording(callControlId) {
    return this._request('POST', `/calls/${callControlId}/actions/record_stop`, {});
  }

  async playAudio(callControlId, audioUrl) {
    return this._request('POST', `/calls/${callControlId}/actions/playback_start`, {
      audio_url: audioUrl,
      overlay: false
    });
  }

  async speakText(callControlId, text, opts = {}) {
    return this._request('POST', `/calls/${callControlId}/actions/speak`, {
      payload: text,
      voice: opts.voice || 'female',
      language: opts.language || 'en-US'
    });
  }

  async gatherDTMF(callControlId, opts = {}) {
    return this._request('POST', `/calls/${callControlId}/actions/gather`, {
      minimum_digits: opts.minDigits || 1,
      maximum_digits: opts.maxDigits || 1,
      timeout_millis: opts.timeout || 10000,
      inter_digit_timeout_millis: opts.interDigitTimeout || 5000,
      valid_digits: opts.validDigits || '0123456789',
      client_state: opts.clientState ? Buffer.from(JSON.stringify(opts.clientState)).toString('base64') : undefined
    });
  }

  async searchNumbers(opts = {}) {
    const params = new URLSearchParams();
    if (opts.country) params.set('filter[country_code]', opts.country);
    if (opts.state) params.set('filter[administrative_area]', opts.state);
    if (opts.city) params.set('filter[locality]', opts.city);
    if (opts.areaCode) params.set('filter[national_destination_code]', opts.areaCode);
    if (opts.contains) params.set('filter[phone_number][contains]', opts.contains);
    params.set('filter[features][]', 'voice');
    params.set('page[size]', opts.limit || 10);
    return this._request('GET', `/available_phone_numbers?${params}`);
  }

  async buyNumber(number, connectionId) {
    return this._request('POST', '/number_orders', {
      phone_numbers: [{ phone_number: number }],
      connection_id: connectionId || this.carrier.telnyx_connection_id
    });
  }

  async releaseNumber(number) {
    // First find the number's ID
    const nums = await this._request('GET', `/phone_numbers?filter[phone_number]=${encodeURIComponent(number)}`);
    if (nums.data && nums.data.length > 0) {
      return this._request('DELETE', `/phone_numbers/${nums.data[0].id}`);
    }
    throw new Error(`Number ${number} not found`);
  }

  async listNumbers() {
    return this._request('GET', '/phone_numbers?page[size]=250');
  }

  // Create TeXML application for webhook routing
  async createTeXMLApp(name, webhookUrl) {
    return this._request('POST', '/call_control_applications', {
      application_name: name,
      webhook_event_url: webhookUrl,
      webhook_event_failover_url: webhookUrl,
      active: true,
      inbound: { channel_limit: 100, sip_subdomain_receive_settings: 'from_anyone' },
      outbound: { channel_limit: 100 }
    });
  }

  // ==================== BYOC (Bring Your Own Carrier) ====================

  // Create a Credential Connection on Telnyx — the upstream VoIP vendor uses
  // these credentials to authenticate calls into Telnyx
  async createCredentialConnection(opts) {
    return this._request('POST', '/credential_connections', {
      connection_name: opts.name,
      user_name: opts.username,
      password: opts.password,
      webhook_event_url: opts.webhook_url,
      webhook_event_failover_url: opts.webhook_url,
      webhook_api_version: '2',
      active: true,
      anchorsite_override: 'Latency',
      dtmf_type: 'RFC 2833',
      inbound: {
        ani_number_format: 'E.164',
        dnis_number_format: 'e164',
        codecs: ['G722', 'G711U', 'G711A', 'OPUS']
      },
      outbound: {
        ani_override: '',
        ani_override_type: 'always',
        call_parking_enabled: false,
        channel_limit: 10
      }
    });
  }

  async getCredentialConnection(id) {
    return this._request('GET', `/credential_connections/${id}`);
  }

  async deleteCredentialConnection(id) {
    return this._request('DELETE', `/credential_connections/${id}`);
  }

  async listCredentialConnections() {
    return this._request('GET', '/credential_connections?page[size]=100');
  }

  // Update the Call Control App's inbound settings to accept calls from
  // Credential Connections on our account
  async updateAppInbound(appId, settings) {
    return this._request('PATCH', `/call_control_applications/${appId}`, settings);
  }

  // ==================== OUTBOUND BYOC (Telnyx → Vendor) ====================

  // Outbound Voice Profile — routing policy for outbound calls. Required before
  // FQDN Connections can be used for outbound traffic.
  async createOutboundVoiceProfile(opts) {
    return this._request('POST', '/outbound_voice_profiles', {
      name: opts.name,
      traffic_type: 'conversational',
      service_plan: 'global',
      concurrent_call_limit: opts.channel_limit || 10,
      enabled: true,
      tags: ['byoc', 'callscubes'],
      usage_payment_method: 'rate-deck',
      whitelisted_destinations: ['US','CA'],
      max_destination_rate: 10
    });
  }

  async deleteOutboundVoiceProfile(id) {
    return this._request('DELETE', `/outbound_voice_profiles/${id}`);
  }

  // FQDN Connection — Telnyx SIP-INVITEs the remote server (our VoIP vendor)
  // for outbound calls. Pair with FQDN record + OVP.
  async createFQDNConnection(opts) {
    return this._request('POST', '/fqdn_connections', {
      connection_name: opts.name,
      username: opts.auth_username || null,
      password: opts.auth_password || null,
      active: true,
      anchorsite_override: 'Latency',
      dtmf_type: 'RFC 2833',
      transport_protocol: opts.transport || 'UDP',
      webhook_event_url: opts.webhook_url,
      webhook_event_failover_url: opts.webhook_url,
      webhook_api_version: '2',
      inbound: {
        ani_number_format: 'E.164',
        dnis_number_format: 'e164',
        codecs: ['G722','G711U','G711A','OPUS']
      },
      outbound: {
        outbound_voice_profile_id: opts.outbound_voice_profile_id,
        channel_limit: opts.channel_limit || 10,
        call_parking_enabled: false
      }
    });
  }

  async deleteFQDNConnection(id) {
    return this._request('DELETE', `/fqdn_connections/${id}`);
  }

  // FQDN record — points a Connection at a remote SIP server
  async createFQDN(opts) {
    return this._request('POST', '/fqdns', {
      connection_id: opts.connection_id,
      fqdn: opts.fqdn,
      port: opts.port || 5060,
      dns_record_type: opts.dns_record_type || 'a'
    });
  }

  async deleteFQDN(id) {
    return this._request('DELETE', `/fqdns/${id}`);
  }
}

// ==================== TWILIO CARRIER ====================

class TwilioClient extends CarrierClient {
  constructor(carrier) {
    super(carrier);
    this.accountSid = carrier.twilio_account_sid || carrier.api_key;
    this.authToken = carrier.twilio_auth_token || carrier.api_secret;
    this.baseUrl = `https://api.twilio.com/2010-04-01/Accounts/${this.accountSid}`;
  }

  _auth() {
    return 'Basic ' + Buffer.from(`${this.accountSid}:${this.authToken}`).toString('base64');
  }

  async _request(method, path, formData) {
    const opts = {
      method,
      headers: { 'Authorization': this._auth() }
    };
    if (formData) {
      opts.headers['Content-Type'] = 'application/x-www-form-urlencoded';
      opts.body = new URLSearchParams(formData).toString();
    }
    const res = await fetch(`${this.baseUrl}${path}.json`, opts);
    return res.json();
  }

  async bridgeCall(callSid, destination, opts = {}) {
    return this._request('POST', `/Calls/${callSid}`, {
      Url: opts.twimlUrl, // TwiML URL that dials the destination
      Method: 'POST'
    });
  }

  async hangupCall(callSid) {
    return this._request('POST', `/Calls/${callSid}`, { Status: 'completed' });
  }

  async searchNumbers(opts = {}) {
    const country = opts.country || 'US';
    const params = new URLSearchParams();
    if (opts.areaCode) params.set('AreaCode', opts.areaCode);
    if (opts.contains) params.set('Contains', opts.contains);
    params.set('VoiceEnabled', 'true');
    params.set('PageSize', opts.limit || 10);
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${this.accountSid}/AvailablePhoneNumbers/${country}/Local.json?${params}`, {
      headers: { 'Authorization': this._auth() }
    });
    return res.json();
  }

  async buyNumber(number) {
    return this._request('POST', '/IncomingPhoneNumbers', {
      PhoneNumber: number
    });
  }
}

// ==================== CARRIER FACTORY ====================

function createCarrierClient(carrier) {
  switch (carrier.type) {
    case 'telnyx': return new TelnyxClient(carrier);
    case 'twilio': return new TwilioClient(carrier);
    case 'sip':
    case 'custom':
      return new CarrierClient(carrier); // Base class — webhook-only mode
    default:
      throw new Error(`Unknown carrier type: ${carrier.type}`);
  }
}

// Cache carrier clients
const carrierClients = {};

async function getCarrierClient(carrierId) {
  if (carrierClients[carrierId]) return carrierClients[carrierId];
  const carrier = await db.getCarrier(carrierId);
  if (!carrier) throw new Error(`Carrier ${carrierId} not found`);
  const client = createCarrierClient(carrier);
  carrierClients[carrierId] = client;
  return client;
}

function clearCarrierCache(carrierId) {
  if (carrierId) delete carrierClients[carrierId];
  else Object.keys(carrierClients).forEach(k => delete carrierClients[k]);
}

// ==================== CALL ROUTER ====================

async function routeInboundCall(didNumber, callerNumber) {
  // 1. Lookup DID → campaign
  const did = await db.getDIDByNumber(didNumber);
  if (!did) {
    console.log(`[PHONE] No DID found for ${didNumber}`);
    return { action: 'reject', reason: 'unknown_did' };
  }

  if (!did.campaign_id) {
    console.log(`[PHONE] DID ${didNumber} not assigned to campaign`);
    return { action: 'reject', reason: 'no_campaign', did };
  }

  // 2. Get buyer routes for this campaign
  const routes = await db.getBuyerRoutes(did.campaign_id);
  if (!routes || routes.length === 0) {
    console.log(`[PHONE] No buyer routes for campaign ${did.campaign_id}`);
    return { action: 'voicemail', reason: 'no_routes', did };
  }

  // 3. Find best available route
  const now = new Date();
  for (const route of routes) {
    // Check if route is active
    if (route.status !== 'active') continue;

    // Check daily cap
    if (route.daily_cap > 0) {
      const todayCount = await db.getTodayRouteCallCount(route.id);
      if (todayCount >= route.daily_cap) {
        console.log(`[PHONE] Route ${route.id} daily cap reached (${todayCount}/${route.daily_cap})`);
        continue;
      }
    }

    // Check concurrent cap
    if (route.concurrent_cap > 0) {
      const activeCalls = await db.getActiveCallCount(route.id);
      if (activeCalls >= route.concurrent_cap) {
        console.log(`[PHONE] Route ${route.id} concurrent cap reached (${activeCalls}/${route.concurrent_cap})`);
        continue;
      }
    }

    // Check operating hours
    if (route.operating_hours) {
      try {
        const hours = JSON.parse(route.operating_hours);
        const tz = route.timezone || 'America/New_York';
        const localTime = new Date(now.toLocaleString('en-US', { timeZone: tz }));
        const dayNames = ['sun','mon','tue','wed','thu','fri','sat'];
        const dayKey = dayNames[localTime.getDay()];
        if (hours[dayKey]) {
          const [start, end] = hours[dayKey].split('-');
          const currentMinutes = localTime.getHours() * 60 + localTime.getMinutes();
          const [sh, sm] = start.split(':').map(Number);
          const [eh, em] = end.split(':').map(Number);
          const startMin = sh * 60 + (sm || 0);
          const endMin = eh * 60 + (em || 0);
          if (currentMinutes < startMin || currentMinutes > endMin) {
            console.log(`[PHONE] Route ${route.id} outside operating hours`);
            continue;
          }
        }
      } catch (e) { /* skip hour check if parsing fails */ }
    }

    // Check geo filter (basic — match area code to state if needed)
    // For now skip geo filtering — can be added later

    // Route is available!
    return {
      action: 'bridge',
      did,
      route,
      destination: route.destination,
      campaignId: did.campaign_id,
      buyerId: route.buyer_id,
      minDuration: route.min_duration_for_billing,
      bidPerCall: route.bid_per_call
    };
  }

  // All routes exhausted
  console.log(`[PHONE] All routes capped or unavailable for campaign ${did.campaign_id}`);
  return { action: 'voicemail', reason: 'all_routes_capped', did };
}

// ==================== TELNYX WEBHOOK PROCESSOR ====================

async function processTelnyxWebhook(event, bot) {
  const eventType = event.event_type;
  const payload = event.payload;
  const callControlId = payload.call_control_id;
  const callSid = payload.call_leg_id || payload.call_session_id || callControlId;
  const DIRECTOR = process.env.DIRECTOR_CHAT_ID;

  console.log(`[TELNYX] Event: ${eventType} | Call: ${callSid}`);

  switch (eventType) {
    case 'call.initiated': {
      const didNumber = payload.to;
      const callerNumber = payload.from;
      const direction = payload.direction;

      if (direction === 'incoming') {
        // Route the call
        const routing = await routeInboundCall(didNumber, callerNumber);

        if (routing.action === 'reject') {
          // Unknown DID — reject
          const carrier = routing.did ? await getCarrierClient(routing.did.carrier_id) : null;
          if (carrier) await carrier.hangupCall(callControlId).catch(() => {});
          return { handled: true, action: 'rejected' };
        }

        // Create call record
        const callRecord = await db.createCallRecord({
          call_sid: callSid,
          carrier_id: routing.did.carrier_id,
          did_id: routing.did.id,
          campaign_id: routing.campaignId || null,
          buyer_id: routing.buyerId || null,
          route_id: routing.route ? routing.route.id : null,
          caller_number: callerNumber,
          did_number: didNumber,
          buyer_number: routing.destination || null,
          direction: 'inbound',
          initiated_at: new Date(),
          disposition: 'initiated',
          metadata: JSON.stringify({ telnyx_call_control_id: callControlId })
        });

        // Answer the call
        const carrier = await getCarrierClient(routing.did.carrier_id);
        await carrier.answerCall(callControlId);

        // Notify director
        if (bot) {
          bot.telegram.sendMessage(DIRECTOR,
            `📞 INCOMING CALL\n━━━━━━━━━━━━━\nFrom: ${callerNumber}\nTo DID: ${didNumber}\nCampaign: ${routing.did.campaign_name || 'Unassigned'}\nRouting: ${routing.action === 'bridge' ? `→ ${routing.destination}` : routing.action}\nCall #${callRecord.id}`
          ).catch(() => {});
        }

        return { handled: true, action: routing.action, callRecord, routing };
      }
      break;
    }

    case 'call.answered': {
      // Call was answered — start recording and bridge to buyer
      const record = await db.getCallRecord(callSid);
      if (!record) break;

      await db.updateCallRecord(callSid, {
        answered_at: new Date(),
        disposition: 'answered'
      });

      // Start recording
      try {
        const carrier = await getCarrierClient(record.carrier_id);
        await carrier.startRecording(callControlId);
      } catch (e) {
        console.error('[PHONE] Recording start failed:', e.message);
      }

      // Bridge to buyer if we have a destination
      if (record.buyer_number) {
        try {
          const carrier = await getCarrierClient(record.carrier_id);
          await carrier.bridgeCall(callControlId, record.buyer_number, {
            callerId: record.did_number,
            timeout: 45,
            clientState: { call_id: record.id, buyer_id: record.buyer_id }
          });
          await db.updateCallRecord(callSid, { disposition: 'transferred' });
        } catch (e) {
          console.error('[PHONE] Bridge failed:', e.message);
          await db.updateCallRecord(callSid, { disposition: 'failed', hangup_cause: 'bridge_failed' });
        }
      }
      break;
    }

    case 'call.bridged': {
      // Call successfully connected to buyer
      const record = await db.getCallRecord(callSid);
      if (!record) break;

      await db.updateCallRecord(callSid, {
        bridged_at: new Date(),
        disposition: 'answered'
      });

      if (bot) {
        bot.telegram.sendMessage(DIRECTOR,
          `🔗 CALL CONNECTED\nCaller: ${record.caller_number} → Buyer: ${record.buyer_number}\nCall #${record.id}`
        ).catch(() => {});
      }
      break;
    }

    case 'call.hangup': {
      const record = await db.getCallRecord(callSid);
      if (!record) break;

      const endedAt = new Date();
      const initiatedAt = new Date(record.initiated_at);
      const answeredAt = record.answered_at ? new Date(record.answered_at) : null;
      const bridgedAt = record.bridged_at ? new Date(record.bridged_at) : null;

      const durationSec = Math.floor((endedAt - initiatedAt) / 1000);
      const talkTimeSec = bridgedAt ? Math.floor((endedAt - bridgedAt) / 1000) : (answeredAt ? Math.floor((endedAt - answeredAt) / 1000) : 0);

      // Determine if billable based on route's min duration
      let billable = false;
      let buyerCharge = 0;
      let publisherPayout = 0;
      let carrierCost = 0;

      if (record.route_id) {
        // Get route's billing rules
        const routes = await db.getBuyerRoutes(record.campaign_id);
        const route = routes.find(r => r.id === record.route_id);
        if (route && talkTimeSec >= route.min_duration_for_billing) {
          billable = true;
          buyerCharge = parseFloat(route.bid_per_call || 0);
        }
      }

      // Get carrier cost
      if (record.carrier_id) {
        try {
          const carrier = await db.getCarrier(record.carrier_id);
          carrierCost = parseFloat(carrier.cost_per_min_inbound || 0) * (durationSec / 60);
        } catch (e) {}
      }

      // Get publisher payout from campaign
      if (record.campaign_id && billable) {
        try {
          const campaign = await db.getCampaign(record.campaign_id);
          publisherPayout = parseFloat(campaign.publisher_rate || 0);
        } catch (e) {}
      }

      const profit = buyerCharge - publisherPayout - carrierCost;

      await db.updateCallRecord(callSid, {
        ended_at: endedAt,
        duration_sec: durationSec,
        talk_time_sec: talkTimeSec,
        disposition: payload.hangup_cause === 'normal_clearing' ? 'completed' : (payload.hangup_cause || 'completed'),
        billable,
        buyer_charge: buyerCharge,
        publisher_payout: publisherPayout,
        carrier_cost: carrierCost.toFixed(4),
        profit: profit.toFixed(2),
        hangup_cause: payload.hangup_cause || 'unknown'
      });

      // Notify director
      if (bot) {
        const dur = `${Math.floor(durationSec / 60)}:${String(durationSec % 60).padStart(2, '0')}`;
        const talk = `${Math.floor(talkTimeSec / 60)}:${String(talkTimeSec % 60).padStart(2, '0')}`;
        bot.telegram.sendMessage(DIRECTOR,
          `📵 CALL ENDED\n━━━━━━━━━━━━━\nFrom: ${record.caller_number}\nDuration: ${dur} | Talk: ${talk}\n${billable ? '💰 BILLABLE' : '❌ Not billable'} (min ${record.route_id ? 'met' : 'N/A'})\nRevenue: $${buyerCharge} | Payout: $${publisherPayout}\nProfit: $${profit.toFixed(2)}\nCall #${record.id}`
        ).catch(() => {});
      }
      break;
    }

    case 'call.recording.saved': {
      const record = await db.getCallRecord(callSid);
      if (!record) break;

      await db.updateCallRecord(callSid, {
        recording_url: payload.recording_urls?.mp3 || payload.public_recording_urls?.mp3 || null
      });
      break;
    }

    default:
      console.log(`[TELNYX] Unhandled event: ${eventType}`);
  }

  return { handled: true, eventType };
}

// ==================== BYOC PROVISIONING ====================

/**
 * Provision a BYOC VoIP carrier through Telnyx — creates BOTH directions:
 *
 *   INBOUND  (Vendor → Telnyx):
 *     Credential Connection with Telnyx-generated username/password.
 *     Vendor puts these into their outbound trunk settings so their DIDs
 *     deliver calls into Telnyx, which webhooks the engine.
 *
 *   OUTBOUND (Telnyx → Vendor):
 *     Outbound Voice Profile + FQDN Connection + FQDN record pointing at
 *     the vendor's SIP server. Telnyx authenticates to the vendor using
 *     the credentials the user entered (vendor-provided).
 *
 * Called on carrier create when type='sip' and use_telnyx_byoc=true
 */
async function provisionBYOCCarrier(carrierData, webhookUrl) {
  // 1. Find the primary Telnyx carrier. getCarriers() returns a summary without api_key,
  //    so re-fetch the full record via getCarrier(id) to get credentials.
  const carriers = await db.getCarriers('active');
  const telnyxSummary = carriers.find(c => c.type === 'telnyx');
  if (!telnyxSummary) {
    throw new Error('No active Telnyx carrier found. Add a Telnyx carrier with API key first.');
  }
  const telnyx = await db.getCarrier(telnyxSummary.id);
  if (!telnyx || !telnyx.api_key) {
    throw new Error('Telnyx carrier exists but has no API key. Edit the Telnyx carrier and add its API key.');
  }

  const client = new TelnyxClient(telnyx);
  const vendorName = carrierData.name || 'BYOC Vendor';
  const crypto = require('crypto');

  // ---------- INBOUND: Credential Connection ----------
  const inbound_username = 'cc_' + vendorName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12) + '_' + crypto.randomBytes(3).toString('hex');
  const inbound_password = crypto.randomBytes(18).toString('base64').replace(/[^a-zA-Z0-9]/g, '').slice(0, 24);

  const credResp = await client.createCredentialConnection({
    name: vendorName + ' - CallsCubes Inbound',
    username: inbound_username,
    password: inbound_password,
    webhook_url: webhookUrl
  });
  const credConnection = credResp.data;

  // ---------- OUTBOUND: OVP + FQDN Connection + FQDN record ----------
  // Only provision outbound if vendor SIP host was provided.
  let ovp = null;
  let fqdnConnection = null;
  let fqdnRecord = null;
  let outboundError = null;

  if (carrierData.sip_host) {
    try {
      // a) Outbound Voice Profile — routing/billing policy
      const ovpResp = await client.createOutboundVoiceProfile({
        name: vendorName + ' OVP - CallsCubes',
        channel_limit: carrierData.max_concurrent || 10
      });
      ovp = ovpResp.data;

      // b) FQDN Connection — Telnyx authenticates to vendor with vendor creds
      const fqdnConnResp = await client.createFQDNConnection({
        name: vendorName + ' - CallsCubes Outbound',
        auth_username: carrierData.sip_username || null,
        auth_password: carrierData.sip_password || null,
        webhook_url: webhookUrl,
        outbound_voice_profile_id: ovp.id,
        channel_limit: carrierData.max_concurrent || 10
      });
      fqdnConnection = fqdnConnResp.data;

      // c) FQDN record — points the connection at the vendor's SIP server
      const fqdnResp = await client.createFQDN({
        connection_id: fqdnConnection.id,
        fqdn: carrierData.sip_host,
        port: carrierData.sip_port || 5060,
        dns_record_type: 'a'
      });
      fqdnRecord = fqdnResp.data;
    } catch (e) {
      outboundError = e.message;
      // Roll back partial outbound setup so we don't leak Telnyx entities
      try { if (fqdnRecord) await client.deleteFQDN(fqdnRecord.id); } catch {}
      try { if (fqdnConnection) await client.deleteFQDNConnection(fqdnConnection.id); } catch {}
      try { if (ovp) await client.deleteOutboundVoiceProfile(ovp.id); } catch {}
      ovp = null; fqdnConnection = null; fqdnRecord = null;
    }
  }

  return {
    // Inbound — paste into vendor portal
    telnyx_connection_id: credConnection.id,
    inbound_sip_username: inbound_username,
    inbound_sip_password: inbound_password,
    inbound_sip_host: 'sip.telnyx.com',
    inbound_sip_port: 5060,
    inbound_sip_uri: 'sip:{DID}@sip.telnyx.com',
    // Outbound — what Telnyx will use to reach the vendor
    telnyx_outbound_connection_id: fqdnConnection ? fqdnConnection.id : null,
    telnyx_fqdn_id: fqdnRecord ? fqdnRecord.id : null,
    telnyx_ovp_id: ovp ? ovp.id : null,
    outbound_configured: !!fqdnConnection,
    outbound_error: outboundError,
    // Raw for debugging
    credConnection, fqdnConnection, fqdnRecord, ovp
  };
}

/**
 * Deprovision a BYOC carrier: delete Telnyx Credential Connection, FQDN record,
 * FQDN Connection, and Outbound Voice Profile. Best-effort — logs failures but
 * always returns so we can still delete the DB record.
 */
async function deprovisionBYOCCarrier(carrier) {
  const carriers = await db.getCarriers('active');
  const telnyxSummary = carriers.find(c => c.type === 'telnyx');
  if (!telnyxSummary) return { deleted: false, reason: 'no_telnyx_carrier' };
  const telnyx = await db.getCarrier(telnyxSummary.id);
  if (!telnyx || !telnyx.api_key) return { deleted: false, reason: 'no_telnyx_api_key' };
  const client = new TelnyxClient(telnyx);

  const result = { inbound: null, fqdn: null, outbound: null, ovp: null };

  // Delete FQDN first (depends on FQDN Connection)
  if (carrier.telnyx_fqdn_id) {
    try { await client.deleteFQDN(carrier.telnyx_fqdn_id); result.fqdn = 'deleted'; }
    catch (e) { result.fqdn = 'error: ' + e.message; }
  }
  if (carrier.telnyx_outbound_connection_id) {
    try { await client.deleteFQDNConnection(carrier.telnyx_outbound_connection_id); result.outbound = 'deleted'; }
    catch (e) { result.outbound = 'error: ' + e.message; }
  }
  if (carrier.telnyx_ovp_id) {
    try { await client.deleteOutboundVoiceProfile(carrier.telnyx_ovp_id); result.ovp = 'deleted'; }
    catch (e) { result.ovp = 'error: ' + e.message; }
  }
  if (carrier.telnyx_connection_id) {
    try { await client.deleteCredentialConnection(carrier.telnyx_connection_id); result.inbound = 'deleted'; }
    catch (e) { result.inbound = 'error: ' + e.message; }
  }
  return { deleted: true, detail: result };
}

// ==================== EXPORTS ====================

module.exports = {
  CarrierClient,
  TelnyxClient,
  TwilioClient,
  createCarrierClient,
  getCarrierClient,
  clearCarrierCache,
  routeInboundCall,
  processTelnyxWebhook,
  provisionBYOCCarrier,
  deprovisionBYOCCarrier
};
