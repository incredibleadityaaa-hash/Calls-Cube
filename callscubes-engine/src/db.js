const { Pool } = require('pg');

const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false });

async function initDB() {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS buyers (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        company TEXT,
        phone TEXT,
        email TEXT,
        whatsapp TEXT,
        platform TEXT,
        verified BOOLEAN DEFAULT false,
        payment_terms TEXT,
        notes TEXT,
        status TEXT DEFAULT 'active',
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS publishers (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        company TEXT,
        phone TEXT,
        email TEXT,
        whatsapp TEXT,
        teams_id TEXT,
        platform TEXT,
        notes TEXT,
        status TEXT DEFAULT 'active',
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS campaigns (
        id SERIAL PRIMARY KEY,
        buyer_id INTEGER REFERENCES buyers(id),
        name TEXT NOT NULL,
        vertical TEXT NOT NULL,
        type TEXT NOT NULL CHECK (type IN ('CPA','CPL')),
        geo TEXT DEFAULT 'US',
        buyer_rate NUMERIC(10,2),
        publisher_rate NUMERIC(10,2),
        commission NUMERIC(10,2),
        did TEXT,
        tracker TEXT,
        tracker_type TEXT,
        buffer TEXT,
        hours TEXT,
        requirements TEXT,
        status TEXT DEFAULT 'active',
        notes TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS publisher_campaigns (
        id SERIAL PRIMARY KEY,
        publisher_id INTEGER REFERENCES publishers(id),
        campaign_id INTEGER REFERENCES campaigns(id),
        did_shared BOOLEAN DEFAULT false,
        assigned_did TEXT,
        status TEXT DEFAULT 'active',
        started_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(publisher_id, campaign_id)
      );

      CREATE TABLE IF NOT EXISTS leads (
        id SERIAL PRIMARY KEY,
        form_type TEXT NOT NULL,
        name TEXT,
        company TEXT,
        phone TEXT,
        email TEXT,
        whatsapp TEXT,
        teams_id TEXT,
        message TEXT,
        campaigns_interested TEXT,
        status TEXT DEFAULT 'new',
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS call_logs (
        id SERIAL PRIMARY KEY,
        campaign_id INTEGER REFERENCES campaigns(id),
        publisher_id INTEGER REFERENCES publishers(id),
        total_calls INTEGER DEFAULT 0,
        billable_calls INTEGER DEFAULT 0,
        revenue NUMERIC(10,2) DEFAULT 0,
        payout NUMERIC(10,2) DEFAULT 0,
        profit NUMERIC(10,2) DEFAULT 0,
        log_date DATE DEFAULT CURRENT_DATE,
        notes TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS payments (
        id SERIAL PRIMARY KEY,
        type TEXT CHECK (type IN ('incoming','outgoing')),
        buyer_id INTEGER REFERENCES buyers(id),
        publisher_id INTEGER REFERENCES publishers(id),
        amount NUMERIC(10,2) NOT NULL,
        status TEXT DEFAULT 'pending',
        payment_mode TEXT,
        reference TEXT,
        notes TEXT,
        payment_date DATE,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      -- ==================== PHONE SYSTEM ====================

      CREATE TABLE IF NOT EXISTS carriers (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        type TEXT NOT NULL CHECK (type IN ('telnyx','twilio','sip','custom')),
        api_key TEXT,
        api_secret TEXT,
        sip_host TEXT,
        sip_username TEXT,
        sip_password TEXT,
        sip_port INTEGER DEFAULT 5060,
        telnyx_connection_id TEXT,
        telnyx_app_id TEXT,
        twilio_account_sid TEXT,
        twilio_auth_token TEXT,
        cost_per_min_inbound NUMERIC(6,4) DEFAULT 0,
        cost_per_min_outbound NUMERIC(6,4) DEFAULT 0,
        max_concurrent INTEGER DEFAULT 50,
        status TEXT DEFAULT 'active',
        notes TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS dids (
        id SERIAL PRIMARY KEY,
        number TEXT NOT NULL UNIQUE,
        carrier_id INTEGER REFERENCES carriers(id),
        campaign_id INTEGER REFERENCES campaigns(id),
        label TEXT,
        type TEXT DEFAULT 'tracking' CHECK (type IN ('tracking','main','tollfree','local')),
        monthly_cost NUMERIC(6,2) DEFAULT 0,
        status TEXT DEFAULT 'active',
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS buyer_routes (
        id SERIAL PRIMARY KEY,
        campaign_id INTEGER REFERENCES campaigns(id),
        buyer_id INTEGER REFERENCES buyers(id),
        destination TEXT NOT NULL,
        weight INTEGER DEFAULT 100,
        daily_cap INTEGER DEFAULT 0,
        monthly_cap INTEGER DEFAULT 0,
        concurrent_cap INTEGER DEFAULT 10,
        operating_hours TEXT,
        timezone TEXT DEFAULT 'America/New_York',
        geo_filter TEXT,
        min_duration_for_billing INTEGER DEFAULT 120,
        bid_per_call NUMERIC(10,2),
        priority INTEGER DEFAULT 1,
        status TEXT DEFAULT 'active',
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS call_records (
        id SERIAL PRIMARY KEY,
        call_sid TEXT UNIQUE,
        carrier_id INTEGER REFERENCES carriers(id),
        did_id INTEGER REFERENCES dids(id),
        campaign_id INTEGER REFERENCES campaigns(id),
        buyer_id INTEGER REFERENCES buyers(id),
        publisher_id INTEGER REFERENCES publishers(id),
        route_id INTEGER REFERENCES buyer_routes(id),
        caller_number TEXT,
        did_number TEXT,
        buyer_number TEXT,
        direction TEXT DEFAULT 'inbound' CHECK (direction IN ('inbound','outbound')),
        initiated_at TIMESTAMPTZ,
        answered_at TIMESTAMPTZ,
        bridged_at TIMESTAMPTZ,
        ended_at TIMESTAMPTZ,
        duration_sec INTEGER DEFAULT 0,
        talk_time_sec INTEGER DEFAULT 0,
        disposition TEXT DEFAULT 'initiated',
        billable BOOLEAN DEFAULT false,
        ai_qualified BOOLEAN,
        ai_data JSONB,
        recording_url TEXT,
        transcript TEXT,
        buyer_charge NUMERIC(10,2) DEFAULT 0,
        publisher_payout NUMERIC(10,2) DEFAULT 0,
        carrier_cost NUMERIC(10,4) DEFAULT 0,
        profit NUMERIC(10,2) DEFAULT 0,
        hangup_cause TEXT,
        metadata JSONB,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_call_records_call_sid ON call_records(call_sid);
      CREATE INDEX IF NOT EXISTS idx_call_records_did ON call_records(did_number);
      CREATE INDEX IF NOT EXISTS idx_call_records_campaign ON call_records(campaign_id);
      CREATE INDEX IF NOT EXISTS idx_call_records_initiated ON call_records(initiated_at);
      CREATE INDEX IF NOT EXISTS idx_dids_number ON dids(number);

      -- BYOC outbound + stored Telnyx-generated inbound creds (safe to re-run)
      ALTER TABLE carriers ADD COLUMN IF NOT EXISTS telnyx_outbound_connection_id TEXT;
      ALTER TABLE carriers ADD COLUMN IF NOT EXISTS telnyx_fqdn_id TEXT;
      ALTER TABLE carriers ADD COLUMN IF NOT EXISTS telnyx_ovp_id TEXT;
      ALTER TABLE carriers ADD COLUMN IF NOT EXISTS inbound_sip_username TEXT;
      ALTER TABLE carriers ADD COLUMN IF NOT EXISTS inbound_sip_password TEXT;
    `);
    console.log('[DB] All tables ready (including phone system)');
  } finally { client.release(); }
}

const db = {
  query: (text, params) => pool.query(text, params),

  // Buyers
  addBuyer: (b) => pool.query(
    `INSERT INTO buyers (name,company,phone,email,whatsapp,platform,verified,payment_terms,notes) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [b.name,b.company,b.phone,b.email,b.whatsapp,b.platform,b.verified||false,b.payment_terms,b.notes]
  ).then(r=>r.rows[0]),

  getBuyers: (status='active') => pool.query(
    `SELECT * FROM buyers WHERE status=$1 ORDER BY id DESC`, [status]
  ).then(r=>r.rows),

  getBuyer: (id) => pool.query(`SELECT * FROM buyers WHERE id=$1`,[id]).then(r=>r.rows[0]),

  // Publishers
  addPublisher: (p) => pool.query(
    `INSERT INTO publishers (name,company,phone,email,whatsapp,teams_id,platform,notes) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [p.name,p.company,p.phone,p.email,p.whatsapp,p.teams_id,p.platform,p.notes]
  ).then(r=>r.rows[0]),

  getPublishers: (status='active') => pool.query(
    `SELECT * FROM publishers WHERE status=$1 ORDER BY id DESC`, [status]
  ).then(r=>r.rows),

  getPublisher: (id) => pool.query(`SELECT * FROM publishers WHERE id=$1`,[id]).then(r=>r.rows[0]),

  // Campaigns
  addCampaign: (c) => pool.query(
    `INSERT INTO campaigns (buyer_id,name,vertical,type,geo,buyer_rate,publisher_rate,commission,did,tracker,tracker_type,buffer,hours,requirements,notes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *`,
    [c.buyer_id,c.name,c.vertical,c.type,c.geo||'US',c.buyer_rate,c.publisher_rate,c.commission,c.did,c.tracker,c.tracker_type,c.buffer,c.hours,c.requirements,c.notes]
  ).then(r=>r.rows[0]),

  getCampaigns: (status='active') => pool.query(
    `SELECT c.*, b.name as buyer_name, b.company as buyer_company
     FROM campaigns c LEFT JOIN buyers b ON c.buyer_id=b.id
     WHERE c.status=$1 ORDER BY c.id DESC`, [status]
  ).then(r=>r.rows),

  getCampaign: (id) => pool.query(
    `SELECT c.*, b.name as buyer_name FROM campaigns c LEFT JOIN buyers b ON c.buyer_id=b.id WHERE c.id=$1`,[id]
  ).then(r=>r.rows[0]),

  updateCampaignStatus: (id, status) => pool.query(
    `UPDATE campaigns SET status=$1 WHERE id=$2 RETURNING *`, [status, id]
  ).then(r=>r.rows[0]),

  // Publisher-Campaign assignments
  assignPublisher: (publisherId, campaignId) => pool.query(
    `INSERT INTO publisher_campaigns (publisher_id, campaign_id) VALUES ($1,$2)
     ON CONFLICT (publisher_id, campaign_id) DO UPDATE SET status='active', started_at=NOW()
     RETURNING *`, [publisherId, campaignId]
  ).then(r=>r.rows[0]),

  shareDID: (publisherId, campaignId, did) => pool.query(
    `UPDATE publisher_campaigns SET did_shared=true, assigned_did=$3 WHERE publisher_id=$1 AND campaign_id=$2 RETURNING *`,
    [publisherId, campaignId, did]
  ).then(r=>r.rows[0]),

  getPublisherCampaigns: (publisherId) => pool.query(
    `SELECT pc.*, c.name as campaign_name, c.vertical, c.type, c.publisher_rate
     FROM publisher_campaigns pc JOIN campaigns c ON pc.campaign_id=c.id
     WHERE pc.publisher_id=$1 AND pc.status='active'`, [publisherId]
  ).then(r=>r.rows),

  getCampaignPublishers: (campaignId) => pool.query(
    `SELECT pc.*, p.name as publisher_name, p.company, p.whatsapp
     FROM publisher_campaigns pc JOIN publishers p ON pc.publisher_id=p.id
     WHERE pc.campaign_id=$1 AND pc.status='active'`, [campaignId]
  ).then(r=>r.rows),

  // Leads (form submissions)
  addLead: (l) => pool.query(
    `INSERT INTO leads (form_type,name,company,phone,email,whatsapp,teams_id,message,campaigns_interested) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [l.form_type,l.name,l.company,l.phone,l.email,l.whatsapp,l.teams_id,l.message,l.campaigns_interested]
  ).then(r=>r.rows[0]),

  getLeads: (status='new', limit=20) => pool.query(
    `SELECT * FROM leads WHERE status=$1 ORDER BY created_at DESC LIMIT $2`, [status, limit]
  ).then(r=>r.rows),

  updateLeadStatus: (id, status) => pool.query(
    `UPDATE leads SET status=$1 WHERE id=$2`, [status, id]
  ),

  // Call logs
  addCallLog: (l) => pool.query(
    `INSERT INTO call_logs (campaign_id,publisher_id,total_calls,billable_calls,revenue,payout,profit,log_date,notes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [l.campaign_id,l.publisher_id,l.total_calls,l.billable_calls,l.revenue,l.payout,l.profit,l.log_date||new Date(),l.notes]
  ).then(r=>r.rows[0]),

  // Stats
  getStats: async () => {
    const [buyers, publishers, campaigns, revenue, leads] = await Promise.all([
      pool.query(`SELECT COUNT(*) as c FROM buyers WHERE status='active'`),
      pool.query(`SELECT COUNT(*) as c FROM publishers WHERE status='active'`),
      pool.query(`SELECT COUNT(*) as c FROM campaigns WHERE status='active'`),
      pool.query(`SELECT COALESCE(SUM(profit),0) as total_profit, COALESCE(SUM(revenue),0) as total_revenue FROM call_logs`),
      pool.query(`SELECT COUNT(*) as c FROM leads WHERE status='new'`)
    ]);
    return {
      buyers: buyers.rows[0].c,
      publishers: publishers.rows[0].c,
      campaigns: campaigns.rows[0].c,
      totalProfit: revenue.rows[0].total_profit,
      totalRevenue: revenue.rows[0].total_revenue,
      newLeads: leads.rows[0].c
    };
  },

  getWeeklyStats: () => pool.query(
    `SELECT COALESCE(SUM(revenue),0) as revenue, COALESCE(SUM(payout),0) as payout, COALESCE(SUM(profit),0) as profit,
     COALESCE(SUM(total_calls),0) as calls, COALESCE(SUM(billable_calls),0) as billable
     FROM call_logs WHERE log_date >= CURRENT_DATE - INTERVAL '7 days'`
  ).then(r=>r.rows[0]),

  // ==================== CARRIERS ====================
  addCarrier: (c) => pool.query(
    `INSERT INTO carriers (name,type,api_key,api_secret,sip_host,sip_username,sip_password,sip_port,telnyx_connection_id,telnyx_outbound_connection_id,telnyx_fqdn_id,telnyx_ovp_id,telnyx_app_id,twilio_account_sid,twilio_auth_token,inbound_sip_username,inbound_sip_password,cost_per_min_inbound,cost_per_min_outbound,max_concurrent,notes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21) RETURNING *`,
    [c.name,c.type,c.api_key,c.api_secret,c.sip_host,c.sip_username,c.sip_password,c.sip_port||5060,c.telnyx_connection_id,c.telnyx_outbound_connection_id,c.telnyx_fqdn_id,c.telnyx_ovp_id,c.telnyx_app_id,c.twilio_account_sid,c.twilio_auth_token,c.inbound_sip_username,c.inbound_sip_password,c.cost_per_min_inbound||0,c.cost_per_min_outbound||0,c.max_concurrent||50,c.notes]
  ).then(r=>r.rows[0]),

  getCarriers: (status='active') => pool.query(
    `SELECT id,name,type,sip_host,telnyx_connection_id,cost_per_min_inbound,cost_per_min_outbound,max_concurrent,status,created_at FROM carriers WHERE status=$1 ORDER BY id`, [status]
  ).then(r=>r.rows),

  getCarrier: (id) => pool.query(`SELECT * FROM carriers WHERE id=$1`,[id]).then(r=>r.rows[0]),

  updateCarrier: (id, fields) => {
    const sets = []; const vals = []; let i = 1;
    for (const [k,v] of Object.entries(fields)) { sets.push(`${k}=$${i}`); vals.push(v); i++; }
    vals.push(id);
    return pool.query(`UPDATE carriers SET ${sets.join(',')} WHERE id=$${i} RETURNING *`, vals).then(r=>r.rows[0]);
  },

  deleteCarrier: (id) => pool.query(`UPDATE carriers SET status='deleted' WHERE id=$1 RETURNING *`,[id]).then(r=>r.rows[0]),

  // ==================== DIDs ====================
  addDID: (d) => pool.query(
    `INSERT INTO dids (number,carrier_id,campaign_id,label,type,monthly_cost) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [d.number,d.carrier_id,d.campaign_id,d.label,d.type||'tracking',d.monthly_cost||0]
  ).then(r=>r.rows[0]),

  getDIDs: (filters={}) => {
    let where = 'status=$1'; const params = [filters.status||'active'];
    if (filters.carrier_id) { params.push(filters.carrier_id); where += ` AND carrier_id=$${params.length}`; }
    if (filters.campaign_id) { params.push(filters.campaign_id); where += ` AND campaign_id=$${params.length}`; }
    return pool.query(
      `SELECT d.*, c.name as carrier_name, camp.name as campaign_name
       FROM dids d LEFT JOIN carriers c ON d.carrier_id=c.id LEFT JOIN campaigns camp ON d.campaign_id=camp.id
       WHERE d.${where} ORDER BY d.id`, params
    ).then(r=>r.rows);
  },

  getDID: (id) => pool.query(`SELECT * FROM dids WHERE id=$1`,[id]).then(r=>r.rows[0]),

  getDIDByNumber: (number) => pool.query(
    `SELECT d.*, c.name as carrier_name, c.type as carrier_type, c.api_key as carrier_api_key, c.telnyx_connection_id,
            camp.id as campaign_id, camp.name as campaign_name, camp.vertical, camp.buyer_rate, camp.publisher_rate
     FROM dids d LEFT JOIN carriers c ON d.carrier_id=c.id LEFT JOIN campaigns camp ON d.campaign_id=camp.id
     WHERE d.number=$1 AND d.status='active'`, [number]
  ).then(r=>r.rows[0]),

  updateDID: (id, fields) => {
    const sets = []; const vals = []; let i = 1;
    for (const [k,v] of Object.entries(fields)) { sets.push(`${k}=$${i}`); vals.push(v); i++; }
    vals.push(id);
    return pool.query(`UPDATE dids SET ${sets.join(',')} WHERE id=$${i} RETURNING *`, vals).then(r=>r.rows[0]);
  },

  deleteDID: (id) => pool.query(`UPDATE dids SET status='deleted' WHERE id=$1 RETURNING *`,[id]).then(r=>r.rows[0]),

  // ==================== BUYER ROUTES ====================
  addBuyerRoute: (r) => pool.query(
    `INSERT INTO buyer_routes (campaign_id,buyer_id,destination,weight,daily_cap,monthly_cap,concurrent_cap,operating_hours,timezone,geo_filter,min_duration_for_billing,bid_per_call,priority)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
    [r.campaign_id,r.buyer_id,r.destination,r.weight||100,r.daily_cap||0,r.monthly_cap||0,r.concurrent_cap||10,r.operating_hours,r.timezone||'America/New_York',r.geo_filter,r.min_duration_for_billing||120,r.bid_per_call,r.priority||1]
  ).then(r=>r.rows[0]),

  getBuyerRoutes: (campaignId) => pool.query(
    `SELECT br.*, b.name as buyer_name, b.company as buyer_company
     FROM buyer_routes br LEFT JOIN buyers b ON br.buyer_id=b.id
     WHERE br.campaign_id=$1 AND br.status='active' ORDER BY br.priority, br.weight DESC`, [campaignId]
  ).then(r=>r.rows),

  getAllBuyerRoutes: () => pool.query(
    `SELECT br.*, b.name as buyer_name, c.name as campaign_name
     FROM buyer_routes br LEFT JOIN buyers b ON br.buyer_id=b.id LEFT JOIN campaigns c ON br.campaign_id=c.id
     WHERE br.status='active' ORDER BY br.campaign_id, br.priority`
  ).then(r=>r.rows),

  updateBuyerRoute: (id, fields) => {
    const sets = []; const vals = []; let i = 1;
    for (const [k,v] of Object.entries(fields)) { sets.push(`${k}=$${i}`); vals.push(v); i++; }
    vals.push(id);
    return pool.query(`UPDATE buyer_routes SET ${sets.join(',')} WHERE id=$${i} RETURNING *`, vals).then(r=>r.rows[0]);
  },

  deleteBuyerRoute: (id) => pool.query(`UPDATE buyer_routes SET status='deleted' WHERE id=$1 RETURNING *`,[id]).then(r=>r.rows[0]),

  // ==================== CALL RECORDS ====================
  createCallRecord: (c) => pool.query(
    `INSERT INTO call_records (call_sid,carrier_id,did_id,campaign_id,buyer_id,publisher_id,route_id,caller_number,did_number,buyer_number,direction,initiated_at,disposition,metadata)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *`,
    [c.call_sid,c.carrier_id,c.did_id,c.campaign_id,c.buyer_id,c.publisher_id,c.route_id,c.caller_number,c.did_number,c.buyer_number,c.direction||'inbound',c.initiated_at||new Date(),c.disposition||'initiated',c.metadata]
  ).then(r=>r.rows[0]),

  updateCallRecord: (callSid, fields) => {
    const sets = []; const vals = []; let i = 1;
    for (const [k,v] of Object.entries(fields)) { sets.push(`${k}=$${i}`); vals.push(v); i++; }
    vals.push(callSid);
    return pool.query(`UPDATE call_records SET ${sets.join(',')} WHERE call_sid=$${i} RETURNING *`, vals).then(r=>r.rows[0]);
  },

  getCallRecord: (callSid) => pool.query(
    `SELECT cr.*, d.number as did_display, c.name as campaign_name, b.name as buyer_name
     FROM call_records cr LEFT JOIN dids d ON cr.did_id=d.id LEFT JOIN campaigns c ON cr.campaign_id=c.id LEFT JOIN buyers b ON cr.buyer_id=b.id
     WHERE cr.call_sid=$1`, [callSid]
  ).then(r=>r.rows[0]),

  getCallRecords: (filters={}) => {
    let where = '1=1'; const params = [];
    if (filters.campaign_id) { params.push(filters.campaign_id); where += ` AND cr.campaign_id=$${params.length}`; }
    if (filters.buyer_id) { params.push(filters.buyer_id); where += ` AND cr.buyer_id=$${params.length}`; }
    if (filters.disposition) { params.push(filters.disposition); where += ` AND cr.disposition=$${params.length}`; }
    if (filters.billable !== undefined) { params.push(filters.billable); where += ` AND cr.billable=$${params.length}`; }
    if (filters.from_date) { params.push(filters.from_date); where += ` AND cr.initiated_at >= $${params.length}`; }
    if (filters.to_date) { params.push(filters.to_date); where += ` AND cr.initiated_at <= $${params.length}`; }
    const limit = filters.limit || 100;
    params.push(limit);
    return pool.query(
      `SELECT cr.*, c.name as campaign_name, b.name as buyer_name, d.number as did_display
       FROM call_records cr LEFT JOIN campaigns c ON cr.campaign_id=c.id LEFT JOIN buyers b ON cr.buyer_id=b.id LEFT JOIN dids d ON cr.did_id=d.id
       WHERE ${where} ORDER BY cr.initiated_at DESC LIMIT $${params.length}`, params
    ).then(r=>r.rows);
  },

  getLiveCalls: () => pool.query(
    `SELECT cr.*, c.name as campaign_name, b.name as buyer_name
     FROM call_records cr LEFT JOIN campaigns c ON cr.campaign_id=c.id LEFT JOIN buyers b ON cr.buyer_id=b.id
     WHERE cr.disposition IN ('initiated','ringing','answered','transferred') AND cr.initiated_at > NOW() - INTERVAL '1 hour'
     ORDER BY cr.initiated_at DESC`
  ).then(r=>r.rows),

  getCallStats: (days=7) => pool.query(
    `SELECT COUNT(*) as total_calls,
            COUNT(*) FILTER (WHERE billable=true) as billable_calls,
            COUNT(*) FILTER (WHERE disposition='completed') as completed_calls,
            COALESCE(AVG(duration_sec) FILTER (WHERE disposition='completed'),0)::int as avg_duration,
            COALESCE(AVG(talk_time_sec) FILTER (WHERE talk_time_sec>0),0)::int as avg_talk_time,
            COALESCE(SUM(buyer_charge),0) as total_revenue,
            COALESCE(SUM(publisher_payout),0) as total_payout,
            COALESCE(SUM(carrier_cost),0) as total_carrier_cost,
            COALESCE(SUM(profit),0) as total_profit
     FROM call_records WHERE initiated_at >= NOW() - ($1 || ' days')::INTERVAL`, [days]
  ).then(r=>r.rows[0]),

  getTodayRouteCallCount: (routeId) => pool.query(
    `SELECT COUNT(*) as cnt FROM call_records WHERE route_id=$1 AND initiated_at >= CURRENT_DATE AND disposition IN ('completed','answered','transferred')`, [routeId]
  ).then(r=>parseInt(r.rows[0].cnt)),

  getActiveCallCount: (routeId) => pool.query(
    `SELECT COUNT(*) as cnt FROM call_records WHERE route_id=$1 AND disposition IN ('initiated','ringing','answered','transferred')`, [routeId]
  ).then(r=>parseInt(r.rows[0].cnt)),

  // Weekly lead summary for reporting
  getWeeklyLeadSummary: async () => {
    const [total, byType, recent] = await Promise.all([
      pool.query(`SELECT COUNT(*) as c FROM leads WHERE created_at >= NOW() - INTERVAL '7 days'`),
      pool.query(`SELECT form_type, COUNT(*) as c FROM leads WHERE created_at >= NOW() - INTERVAL '7 days' GROUP BY form_type ORDER BY c DESC`),
      pool.query(`SELECT id, form_type, name, company, email, status, created_at FROM leads WHERE created_at >= NOW() - INTERVAL '7 days' ORDER BY created_at DESC LIMIT 10`)
    ]);
    return {
      totalLeads: total.rows[0].c,
      byType: byType.rows,
      recentLeads: recent.rows
    };
  }
};

module.exports = { initDB, db };
