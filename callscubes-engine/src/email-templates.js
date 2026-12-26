// ============================================================================
// Calls Cubes - Email Template Engine
// AI-Powered Pay-Per-Call Performance Network
// https://callscubes.live
// ============================================================================

const BRAND = {
  name: 'Calls Cubes',
  tagline: 'AI-Powered Pay-Per-Call Performance Network',
  url: 'https://callscubes.live',
  primaryColor: '#FF4D00',
  darkColor: '#1a1a2e',
  darkSecondary: '#16213e',
  lightText: '#f0f0f0',
  grayText: '#b0b0b0',
  white: '#ffffff',
  borderColor: '#2a2a4a',
};

// ---------------------------------------------------------------------------
// Shared layout wrapper
// ---------------------------------------------------------------------------
function wrapHtml(bodyContent) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${BRAND.name}</title>
<!--[if mso]>
<noscript>
<xml>
<o:OfficeDocumentSettings>
<o:PixelsPerInch>96</o:PixelsPerInch>
</o:OfficeDocumentSettings>
</xml>
</noscript>
<![endif]-->
</head>
<body style="margin:0;padding:0;background-color:#121225;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#121225;">
<tr><td align="center" style="padding:24px 16px;">

<!-- Container -->
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;width:100%;background-color:${BRAND.darkColor};border-radius:12px;overflow:hidden;border:1px solid ${BRAND.borderColor};">

<!-- Header -->
<tr>
<td style="background:linear-gradient(135deg,${BRAND.darkColor},${BRAND.darkSecondary});padding:32px 40px 24px;text-align:center;border-bottom:3px solid ${BRAND.primaryColor};">
  <h1 style="margin:0;font-size:28px;font-weight:800;letter-spacing:-0.5px;">
    <span style="color:${BRAND.primaryColor};">Calls</span><span style="color:${BRAND.white};"> Cubes</span>
  </h1>
  <p style="margin:6px 0 0;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${BRAND.grayText};">${BRAND.tagline}</p>
</td>
</tr>

<!-- Body -->
<tr>
<td style="padding:36px 40px;color:${BRAND.lightText};font-size:15px;line-height:1.7;">
${bodyContent}
</td>
</tr>

<!-- Footer -->
<tr>
<td style="background-color:#111127;padding:28px 40px;border-top:1px solid ${BRAND.borderColor};text-align:center;">
  <p style="margin:0 0 8px;font-size:13px;color:${BRAND.grayText};">
    <a href="${BRAND.url}" style="color:${BRAND.primaryColor};text-decoration:none;font-weight:600;">${BRAND.name}</a> &mdash; ${BRAND.tagline}
  </p>
  <p style="margin:0 0 8px;font-size:12px;color:#777;">
    Insurance campaigns across USA, UK &amp; Australia
  </p>
  <p style="margin:0;font-size:11px;color:#555;">
    <a href="{{unsubscribe_url}}" style="color:#666;text-decoration:underline;">Unsubscribe</a> &nbsp;|&nbsp;
    <a href="${BRAND.url}/privacy" style="color:#666;text-decoration:underline;">Privacy Policy</a>
  </p>
</td>
</tr>

</table>
<!-- /Container -->

</td></tr>
</table>
</body>
</html>`;
}

function ctaButton(text, href) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:28px auto;">
<tr>
<td align="center" style="background-color:${BRAND.primaryColor};border-radius:8px;">
  <a href="${href}" style="display:inline-block;padding:14px 36px;font-size:15px;font-weight:700;color:${BRAND.white};text-decoration:none;letter-spacing:0.3px;">${text}</a>
</td>
</tr>
</table>`;
}

function divider() {
  return `<hr style="border:none;border-top:1px solid ${BRAND.borderColor};margin:28px 0;" />`;
}

// ============================================================================
// 1. LEAD AUTO-REPLY
//    Sent immediately when a visitor submits a publisher/buyer/contact form.
// ============================================================================
function leadAutoReply(data) {
  const { name, company, type, email } = data;

  const typeMessages = {
    Publisher: "We're excited that you're interested in driving high-intent calls through our network. Our publisher partnerships are built on transparency, fast payouts, and AI-optimized routing that maximizes your earnings.",
    Buyer: "We're glad you're exploring premium pay-per-call leads for your campaigns. Our AI-powered routing delivers pre-qualified, high-intent insurance calls that convert.",
    Contact: "Thanks for reaching out. Whatever your question, we're here to help and will get you the right answer fast.",
  };

  const contextMessage = typeMessages[type] || typeMessages.Contact;

  const subject = `Got it, ${name}! Your ${type} inquiry is with our team`;

  const html = wrapHtml(`
<p style="margin:0 0 20px;font-size:20px;font-weight:700;color:${BRAND.white};">
  Hey ${name}! <span style="color:${BRAND.primaryColor};">Welcome aboard.</span>
</p>

<p style="margin:0 0 16px;">
  We received your <strong style="color:${BRAND.primaryColor};">${type}</strong> inquiry${company ? ` from <strong>${company}</strong>` : ''} and a real person on our team is already reviewing it.
</p>

<p style="margin:0 0 16px;">
  ${contextMessage}
</p>

<p style="margin:0 0 6px;font-weight:600;color:${BRAND.white};">What happens next:</p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;">
  <tr>
    <td style="padding:6px 12px 6px 0;vertical-align:top;color:${BRAND.primaryColor};font-weight:700;font-size:18px;">1.</td>
    <td style="padding:6px 0;color:${BRAND.lightText};">Our team reviews your submission (usually within a few hours)</td>
  </tr>
  <tr>
    <td style="padding:6px 12px 6px 0;vertical-align:top;color:${BRAND.primaryColor};font-weight:700;font-size:18px;">2.</td>
    <td style="padding:6px 0;color:${BRAND.lightText};">We match you with the right campaigns and verticals</td>
  </tr>
  <tr>
    <td style="padding:6px 12px 6px 0;vertical-align:top;color:${BRAND.primaryColor};font-weight:700;font-size:18px;">3.</td>
    <td style="padding:6px 0;color:${BRAND.lightText};">A dedicated account manager reaches out to you <strong>within 24 hours</strong></td>
  </tr>
</table>

${ctaButton('Visit Calls Cubes', BRAND.url)}

<p style="margin:0;font-size:13px;color:${BRAND.grayText};">
  In the meantime, feel free to reply to this email if you have any questions. We read every message.
</p>
`);

  const text = `Hey ${name}!

Thanks for submitting your ${type} inquiry${company ? ` from ${company}` : ''} on Calls Cubes.

${contextMessage}

What happens next:
1. Our team reviews your submission (usually within a few hours)
2. We match you with the right campaigns and verticals
3. A dedicated account manager reaches out to you within 24 hours

Visit us: ${BRAND.url}

Feel free to reply to this email if you have any questions. We read every message.

---
${BRAND.name} - ${BRAND.tagline}
Insurance campaigns across USA, UK & Australia
Unsubscribe: {{unsubscribe_url}}`;

  return { subject, html, text };
}

// ============================================================================
// 2. FOLLOW-UP DAY 1
//    Personalized check-in with CTA to schedule a call.
// ============================================================================
function followupDay1(data) {
  const { name, company, type, email } = data;

  const isPublisher = type === 'Publisher';
  const isBuyer = type === 'Buyer';

  const rolePitch = isPublisher
    ? "Publishers on our network see an average 30-40% lift in call values thanks to our AI routing engine. It matches your traffic to the highest-paying campaigns in real time -- no manual optimization needed."
    : isBuyer
    ? "Our buyers get access to exclusive, pre-qualified insurance calls across auto, health, life, and Medicare verticals. Every call is screened and routed by our AI to maximize your close rate."
    : "We work with both publishers and buyers across the insurance pay-per-call space, and we'd love to find the right fit for you.";

  const subject = `${name}, quick question about your ${type || 'inquiry'} interest`;

  const html = wrapHtml(`
<p style="margin:0 0 20px;font-size:20px;font-weight:700;color:${BRAND.white};">
  Hi ${name}, just checking in.
</p>

<p style="margin:0 0 16px;">
  It's Aaditya from Calls Cubes. You submitted a ${type ? `<strong style="color:${BRAND.primaryColor};">${type}</strong> ` : ''}request${company ? ` for <strong>${company}</strong>` : ''} yesterday, and I wanted to personally follow up.
</p>

<p style="margin:0 0 16px;">
  ${rolePitch}
</p>

${divider()}

<p style="margin:0 0 10px;font-weight:600;color:${BRAND.white};font-size:16px;">
  The fastest way to get started? A quick call.
</p>
<p style="margin:0 0 16px;">
  Let's hop on a 15-minute intro call so I can learn about your goals and show you exactly how Calls Cubes can fit into your strategy. No pitch deck, no fluff -- just a direct conversation.
</p>

${ctaButton('Schedule a Call', `${BRAND.url}/schedule`)}

<p style="margin:0;font-size:13px;color:${BRAND.grayText};">
  Or just reply to this email with a time that works for you. I'm flexible.
</p>
`);

  const text = `Hi ${name}, just checking in.

It's Aaditya from Calls Cubes. You submitted a ${type || ''} request${company ? ` for ${company}` : ''} yesterday, and I wanted to personally follow up.

${rolePitch}

---

The fastest way to get started? A quick call.

Let's hop on a 15-minute intro call so I can learn about your goals and show you exactly how Calls Cubes can fit into your strategy. No pitch deck, no fluff -- just a direct conversation.

Schedule here: ${BRAND.url}/schedule

Or just reply to this email with a time that works for you. I'm flexible.

---
${BRAND.name} - ${BRAND.tagline}
Unsubscribe: {{unsubscribe_url}}`;

  return { subject, html, text };
}

// ============================================================================
// 3. FOLLOW-UP DAY 3
//    Benefit highlights + urgency.
// ============================================================================
function followupDay3(data) {
  const { name, company, type, email } = data;

  const subject = `${name}, here's what you're leaving on the table`;

  const benefitBlock = (icon, title, desc) => `
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin-bottom:20px;">
<tr>
  <td style="width:48px;vertical-align:top;padding-right:14px;">
    <div style="width:44px;height:44px;border-radius:10px;background-color:${BRAND.darkSecondary};border:1px solid ${BRAND.borderColor};text-align:center;line-height:44px;font-size:20px;">${icon}</div>
  </td>
  <td style="vertical-align:top;">
    <p style="margin:0 0 4px;font-weight:700;color:${BRAND.white};font-size:15px;">${title}</p>
    <p style="margin:0;font-size:14px;color:${BRAND.grayText};line-height:1.5;">${desc}</p>
  </td>
</tr>
</table>`;

  const html = wrapHtml(`
<p style="margin:0 0 20px;font-size:20px;font-weight:700;color:${BRAND.white};">
  ${name}, let's talk numbers.
</p>

<p style="margin:0 0 16px;">
  A few days ago you reached out about ${type ? `joining as a <strong style="color:${BRAND.primaryColor};">${type}</strong>` : 'working with us'}. I get it -- you're busy, and there are a lot of networks out there. So let me cut straight to why Calls Cubes is different:
</p>

${divider()}

${benefitBlock(
  '&#x1F916;',
  'AI-Powered Call Routing',
  'Our proprietary engine matches callers to campaigns in real time, optimizing for conversion and payout. Not rules-based -- actually intelligent.'
)}

${benefitBlock(
  '&#x1F4CA;',
  'Real-Time Analytics Dashboard',
  'See every call, every conversion, every dollar -- live. No waiting for end-of-day reports. Make decisions fast.'
)}

${benefitBlock(
  '&#x1F3AF;',
  'Premium Insurance Verticals',
  'Auto, health, life, Medicare, home -- we cover the highest-value insurance verticals in the USA, UK, and Australia.'
)}

${benefitBlock(
  '&#x26A1;',
  'Fast Payouts & Transparent Billing',
  'Weekly payouts for publishers, clear per-call pricing for buyers. No hidden fees, no surprises.'
)}

${divider()}

<div style="background-color:${BRAND.darkSecondary};border-left:4px solid ${BRAND.primaryColor};border-radius:6px;padding:18px 22px;margin:0 0 20px;">
  <p style="margin:0 0 6px;font-weight:700;color:${BRAND.primaryColor};font-size:15px;">Limited Availability</p>
  <p style="margin:0;font-size:14px;color:${BRAND.lightText};line-height:1.6;">
    We're onboarding a select group of ${type === 'Publisher' ? 'publishers' : type === 'Buyer' ? 'buyers' : 'partners'} this month to maintain call quality across our network. Spots are filling up -- I'd hate for you to miss out.
  </p>
</div>

${ctaButton("Let's Get Started", `${BRAND.url}/schedule`)}

<p style="margin:0;font-size:13px;color:${BRAND.grayText};">
  Questions? Just hit reply. I respond to every email personally.<br/>
  -- Aaditya, Calls Cubes
</p>
`);

  const text = `${name}, let's talk numbers.

A few days ago you reached out about ${type ? `joining as a ${type}` : 'working with us'}. I get it -- you're busy, and there are a lot of networks out there. So let me cut straight to why Calls Cubes is different:

---

>> AI-Powered Call Routing
Our proprietary engine matches callers to campaigns in real time, optimizing for conversion and payout. Not rules-based -- actually intelligent.

>> Real-Time Analytics Dashboard
See every call, every conversion, every dollar -- live. No waiting for end-of-day reports. Make decisions fast.

>> Premium Insurance Verticals
Auto, health, life, Medicare, home -- we cover the highest-value insurance verticals in the USA, UK, and Australia.

>> Fast Payouts & Transparent Billing
Weekly payouts for publishers, clear per-call pricing for buyers. No hidden fees, no surprises.

---

LIMITED AVAILABILITY: We're onboarding a select group of ${type === 'Publisher' ? 'publishers' : type === 'Buyer' ? 'buyers' : 'partners'} this month to maintain call quality across our network. Spots are filling up.

Get started: ${BRAND.url}/schedule

Questions? Just hit reply. I respond to every email personally.
-- Aaditya, Calls Cubes

---
${BRAND.name} - ${BRAND.tagline}
Unsubscribe: {{unsubscribe_url}}`;

  return { subject, html, text };
}

// ============================================================================
// 4. FOLLOW-UP DAY 7
//    Final follow-up with exclusive onboarding bonus.
// ============================================================================
function followupDay7(data) {
  const { name, company, type, email } = data;

  const isPublisher = type === 'Publisher';

  const bonusOffer = isPublisher
    ? 'a 10% payout bonus on your first 500 calls when you go live within the next 7 days'
    : 'a dedicated account manager and priority campaign access for your first 30 days -- completely free';

  const subject = `Final follow-up + a bonus for you, ${name}`;

  const html = wrapHtml(`
<p style="margin:0 0 20px;font-size:20px;font-weight:700;color:${BRAND.white};">
  ${name}, one last thing.
</p>

<p style="margin:0 0 16px;">
  I've reached out a couple of times and haven't heard back -- totally understand, timing is everything. But before I close out your inquiry, I wanted to put something on the table.
</p>

${divider()}

<!-- Bonus box -->
<div style="background:linear-gradient(135deg,${BRAND.darkSecondary},#1a1a3a);border:2px solid ${BRAND.primaryColor};border-radius:10px;padding:26px 28px;margin:0 0 24px;text-align:center;">
  <p style="margin:0 0 4px;font-size:11px;letter-spacing:2.5px;text-transform:uppercase;color:${BRAND.primaryColor};font-weight:700;">Exclusive Onboarding Bonus</p>
  <p style="margin:0 0 14px;font-size:18px;font-weight:700;color:${BRAND.white};line-height:1.4;">
    Sign up this week and get ${bonusOffer}.
  </p>
  <p style="margin:0;font-size:13px;color:${BRAND.grayText};">
    This offer is only for leads who came through our direct form and expires 7 days from this email.
  </p>
</div>

<p style="margin:0 0 16px;">
  Here's the bottom line: pay-per-call in insurance is booming, and the networks that invest in AI-driven routing are pulling ahead. We've built Calls Cubes to be that network -- and we want ${company ? `<strong>${company}</strong>` : 'you'} in on it.
</p>

<p style="margin:0 0 16px;font-size:14px;color:${BRAND.grayText};">
  If the timing isn't right, no hard feelings at all. You can always reach us at <a href="${BRAND.url}" style="color:${BRAND.primaryColor};text-decoration:none;">${BRAND.url}</a> when you're ready. But if you're even a little curious, let's talk this week -- the bonus is real and it won't last.
</p>

${ctaButton('Claim Your Bonus & Get Started', `${BRAND.url}/schedule?ref=onboarding-bonus`)}

<p style="margin:0;font-size:13px;color:${BRAND.grayText};">
  Thanks for your time, ${name}. Looking forward to hearing from you.<br/>
  -- Aaditya, Founder @ Calls Cubes
</p>
`);

  const text = `${name}, one last thing.

I've reached out a couple of times and haven't heard back -- totally understand, timing is everything. But before I close out your inquiry, I wanted to put something on the table.

---

EXCLUSIVE ONBOARDING BONUS:
Sign up this week and get ${bonusOffer}.

This offer is only for leads who came through our direct form and expires 7 days from this email.

---

Here's the bottom line: pay-per-call in insurance is booming, and the networks that invest in AI-driven routing are pulling ahead. We've built Calls Cubes to be that network -- and we want ${company || 'you'} in on it.

If the timing isn't right, no hard feelings at all. You can always reach us at ${BRAND.url} when you're ready. But if you're even a little curious, let's talk this week -- the bonus is real and it won't last.

Claim your bonus: ${BRAND.url}/schedule?ref=onboarding-bonus

Thanks for your time, ${name}. Looking forward to hearing from you.
-- Aaditya, Founder @ Calls Cubes

---
${BRAND.name} - ${BRAND.tagline}
Unsubscribe: {{unsubscribe_url}}`;

  return { subject, html, text };
}

// ============================================================================
// 5. WEEKLY NEWSLETTER
//    Industry update with campaign count and highlight.
// ============================================================================
function weeklyNewsletter(data) {
  const { campaigns_count, highlight } = data;

  const subject = `This Week at Calls Cubes: ${campaigns_count} Live Campaigns + Industry Intel`;

  const html = wrapHtml(`
<p style="margin:0 0 20px;font-size:20px;font-weight:700;color:${BRAND.white};">
  Your Weekly <span style="color:${BRAND.primaryColor};">Pay-Per-Call</span> Briefing
</p>

<p style="margin:0 0 20px;font-size:14px;color:${BRAND.grayText};">
  Everything you need to know about the insurance call market this week, straight from the Calls Cubes network.
</p>

<!-- Stats banner -->
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin-bottom:28px;">
<tr>
  <td style="background-color:${BRAND.darkSecondary};border:1px solid ${BRAND.borderColor};border-radius:10px;padding:24px;text-align:center;">
    <p style="margin:0 0 2px;font-size:36px;font-weight:800;color:${BRAND.primaryColor};">${campaigns_count}</p>
    <p style="margin:0;font-size:12px;letter-spacing:1.5px;text-transform:uppercase;color:${BRAND.grayText};font-weight:600;">Live Campaigns This Week</p>
  </td>
</tr>
</table>

<!-- Highlight section -->
<div style="background-color:${BRAND.darkSecondary};border-left:4px solid ${BRAND.primaryColor};border-radius:6px;padding:20px 24px;margin:0 0 28px;">
  <p style="margin:0 0 6px;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${BRAND.primaryColor};font-weight:700;">Weekly Highlight</p>
  <p style="margin:0;font-size:15px;color:${BRAND.lightText};line-height:1.6;">${highlight}</p>
</div>

${divider()}

<p style="margin:0 0 10px;font-weight:700;color:${BRAND.white};font-size:16px;">What This Means For You</p>

<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin-bottom:20px;">
  <tr>
    <td style="padding:8px 14px 8px 0;vertical-align:top;color:${BRAND.primaryColor};font-size:8px;line-height:22px;">&#x25CF;</td>
    <td style="padding:8px 0;color:${BRAND.lightText};font-size:14px;line-height:1.5;"><strong style="color:${BRAND.white};">Publishers:</strong> More campaigns = more routing options. Our AI is placing your calls into the highest-converting funnels in real time.</td>
  </tr>
  <tr>
    <td style="padding:8px 14px 8px 0;vertical-align:top;color:${BRAND.primaryColor};font-size:8px;line-height:22px;">&#x25CF;</td>
    <td style="padding:8px 0;color:${BRAND.lightText};font-size:14px;line-height:1.5;"><strong style="color:${BRAND.white};">Buyers:</strong> Fresh call inventory across all major insurance verticals. Now is the time to scale your campaigns.</td>
  </tr>
</table>

<p style="margin:0 0 16px;font-size:14px;color:${BRAND.lightText};">
  Want in on these campaigns? Whether you're generating calls or buying them, we have a spot for you.
</p>

${ctaButton('Explore Campaigns', `${BRAND.url}/campaigns`)}

${divider()}

<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width:100%;">
<tr>
  <td style="padding-right:12px;" valign="middle">
    <p style="margin:0;font-size:14px;color:${BRAND.grayText};line-height:1.5;">
      Got a tip, question, or just want to say hi?<br/>
      Reply to this email -- Aaditya reads every one.
    </p>
  </td>
</tr>
</table>
`);

  const text = `YOUR WEEKLY PAY-PER-CALL BRIEFING
from Calls Cubes
======================================

LIVE CAMPAIGNS THIS WEEK: ${campaigns_count}

---

WEEKLY HIGHLIGHT:
${highlight}

---

WHAT THIS MEANS FOR YOU:

* Publishers: More campaigns = more routing options. Our AI is placing your calls into the highest-converting funnels in real time.

* Buyers: Fresh call inventory across all major insurance verticals. Now is the time to scale your campaigns.

Want in on these campaigns? Whether you're generating calls or buying them, we have a spot for you.

Explore campaigns: ${BRAND.url}/campaigns

---

Got a tip, question, or just want to say hi?
Reply to this email -- Aaditya reads every one.

---
${BRAND.name} - ${BRAND.tagline}
Insurance campaigns across USA, UK & Australia
Unsubscribe: {{unsubscribe_url}}`;

  return { subject, html, text };
}

// ============================================================================
// Exports
// ============================================================================
module.exports = {
  leadAutoReply,
  followupDay1,
  followupDay3,
  followupDay7,
  weeklyNewsletter,
};
