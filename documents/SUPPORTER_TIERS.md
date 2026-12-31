# Anilyze Development Fund — Supporter Tiers & Perks

Master reference for Anilyze's community funding tiers, pricing, perks, Paystack links, and supporter management workflow.

> **Core Principle:** All core animation tools in Anilyze stay **100% free and offline**. Supporter tiers fund ongoing development and reward backers with recognition, priority input, and studio visibility — never paywalled features.

---

## Quick Comparison Table

| Tier | Monthly Price (USD) | Paystack NGN (₦1,391/\$1) | Key Perks |
| :--- | :--- | :--- | :--- |
| **One-Time** | Any amount | Custom | Listed under **One-Time Donors** on the Supporters Wall |
| **Supporter** | \$5 / mo | ₦6,955 (or ₦7,000) | Supporters Wall name + Shareable Supporter Badge PNG |
| **Bronze** | \$12 / mo | ₦16,692 (or ₦16,700) | Everything in Supporter + Bronze tier placement + Optional Role/Title |
| **Silver** | \$24 / mo | ₦33,384 (or ₦33,400) | Everything in Bronze + Clickable Portfolio/Social link + **Priority Suggestions** |
| **Gold** | \$50 / mo | ₦69,550 (or ₦70,000) | Everything in Silver + **Name inside Anilyze's About tab** in every new release |
| **Platinum** | \$100 / mo | ₦139,100 (or ₦140,000) | Everything in Gold + Platinum spotlight with link + **Credited in Release Notes** |
| **Titanium** | \$250 / mo | ₦347,750 (or ₦348,000) | Everything in Platinum + **Studio Logo** on Supporters page + High-priority workflow input |
| **Diamond** | \$500 / mo | ₦695,500 (or ₦696,000) | Everything in Titanium + **Founding Partner** top spotlight (site & in-app About) + Top-priority roadmap input |

---

## Detailed Tier Breakdown

### 1. One-Time Donation
- **Checkout Link:** `https://paystack.shop/pay/anilyze-onetime`
- **Badge Asset:** `website/assets/tiers/tier-onetime.png`
- **Perks:**
  - Optional listing under **One-Time Donors** on `/supporters.html`

### 2. Supporter — \$5 / month
- **Checkout Link:** `https://paystack.shop/pay/anilyze-supporter-tier`
- **Badge Asset:** `website/assets/tiers/tier-supporter.png`
- **Description:** Back Anilyze and help keep it free and offline for every animator.
- **Perks:**
  - Name listed on the **Supporters Wall** (`/supporters.html`)
  - Personalized / shareable **Supporter Badge PNG** *(+ planned future in-app badge)*

### 3. Bronze — \$12 / month
- **Checkout Link:** `https://paystack.shop/pay/anilyze-bronze-tier`
- **Badge Asset:** `website/assets/tiers/tier-bronze.png`
- **Description:** Show your role on the wall while sustaining ongoing updates.
- **Perks:**
  - Everything in **Supporter**
  - **Bronze** tier placement on the Supporters Wall
  - Optional **Role or Title** displayed next to your name (e.g., *3D Animator*, *Character Rigger*)

### 4. Silver — \$24 / month
- **Checkout Link:** `https://paystack.shop/pay/anilyze-silver-tier`
- **Badge Asset:** `website/assets/tiers/tier-silver.png`
- **Description:** Link your portfolio and get priority on feature and bug suggestions.
- **Perks:**
  - Everything in **Bronze**
  - Clickable **Portfolio / Social link** on your Supporters Wall entry
  - **Priority Suggestions** — suggestions submitted with your supporter email in the website Suggestions box are prioritized

### 5. Gold — \$50 / month
- **Checkout Link:** `https://paystack.shop/pay/anilyze-gold-tier`
- **Badge Asset:** `website/assets/tiers/tier-gold.png`
- **Description:** Be credited directly inside Anilyze in every new release.
- **Perks:**
  - Everything in **Silver**
  - **Gold** tier placement on the Supporters Wall
  - **In-App Credits:** Name listed in the dedicated **Community Supporters** section inside Anilyze's **Settings → About & Licenses** tab in every new release

### 6. Platinum — \$100 / month *(Studio Patron)*
- **Checkout Link:** `https://paystack.shop/pay/anilyze-platinum-tier`
- **Badge Asset:** `website/assets/tiers/tier-platinum.png`
- **Description:** Studio Patron recognition across the website, app, and release notes.
- **Perks:**
  - Everything in **Gold**
  - **Platinum Patron** spotlight on the Supporters Wall with clickable link
  - **Credited in Release Notes** on every new GitHub Release / changelog

### 7. Titanium — \$250 / month *(Studio Partner)*
- **Checkout Link:** `https://paystack.shop/pay/anilyze-titanium-tier`
- **Badge Asset:** `website/assets/tiers/tier-titanium.png`
- **Description:** Feature your studio logo and shape studio workflow priorities.
- **Perks:**
  - Everything in **Platinum**
  - **Studio Logo** featured on the Supporters page
  - **High-priority studio workflow input** via the Suggestions box (codecs, export formats, pipeline needs)

### 8. Diamond — \$500 / month *(Founding Partner)*
- **Checkout Link:** `https://paystack.shop/pay/anilyze-diamond-tier`
- **Badge Asset:** `website/assets/tiers/tier-diamond.png`
- **Description:** Top-of-page Founding Partner spotlight sustaining full-time work.
- **Perks:**
  - Everything in **Titanium**
  - **Founding Partner** top-of-page spotlight with prominent **Studio Logo** on both the website and inside Anilyze's **About → Community Supporters** section
  - **Top-priority roadmap input** on major upcoming releases

---

## Supporter Management Workflow

1. **New Supporter / Subscriber (Paystack Notification):**
   - Check Paystack Dashboard → **Subscriptions** (or **Transactions**) for their **Tier**, **Email**, and **Supporters Wall Name** custom field.
   - Review the name to ensure it's appropriate (or omit if they requested `Anonymous`).
   - Add them to `website/supporters.js` and push to `main` (Cloudflare auto-deploys in ~20–30s).
   - If **Gold or higher**, also add them to `src/data/inAppSupporters.ts` so they appear inside Anilyze's **About** tab in the next release.
   - Generate and email their personalized **Supporter Badge PNG** to their Paystack email.
2. **Priority Suggestions (Formspree):**
   - When a suggestion arrives with an **Email**, search that email in Paystack → **Subscriptions** to verify if they are an active **Silver+** supporter and prioritize accordingly.
3. **Cancellations:**
   - When Paystack notifies you a subscription ended, remove the entry from `website/supporters.js` (and `src/data/inAppSupporters.ts` before the next app release).
