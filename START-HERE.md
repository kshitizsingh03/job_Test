# Job Ready · SaaS release

This ZIP contains the complete source based on `Job-Ready-Final.zip`. Give just this package to the developer. Merge any newer local work before switching branches. Keep the existing private environment, Google credentials and database backups outside Git. There is no reset script in this release.

## Run in staging first

1. Use Node 24 and a separate working directory. Fill a private `.env` from `ENV.template` using a staging database and test credentials. Make sure the server account can create and own schemas and tables. Keep the connection's default schema set to `public`. TLS certificate verification is enabled for remote Postgres. Supply the provider's CA in `PG_CA_PEM` if necessary.
2. Set `BASE_URL` to the origin serving both the app and API. Authorize that origin plus `/api/auth/google/callback` in Google OAuth. Campus links use the same callback. Use `http://localhost:5173` for Vite when it runs on port 5173.
3. Run the following commands from the directory containing `package.json`.

```sh
npm ci
npm test
npm run build
npm run db:migrate
npm run dev
```

4. Review the migrations before connecting production. Startup also applies pending files. `012_saas.sql` adds session and enrolment fields. `013_platform.sql` creates private billing tables in `jr_control` and imports the existing workspace balance once. Existing accounts remain in `main`. Preserve the same `ADMIN_EMAIL` and `ADMIN_PASSWORD` to keep the existing backup admin. Do not run a campus reset.
5. Before release, reconcile any old unpaid payment links and checkout orders. Legacy payment creation and mark-paid endpoints are disabled. Existing records stay in the database. The new payment callback handles new orders only. Use a backup and deploy frontend and server together.

## Who can do what

- Sign in at `/admin/login` with Google using `kshitizsinghgkp@gmail.com`. The owner gets the portal choice at `/enter`. Only a verified Google admin session for that address on the main workspace gets `/saas`. The backup password never grants SaaS access. Turn on Google two-step verification. When ready, set `OWNER_ONLY=true` and redeploy to remove the owner's main client access. Ensure the main workspace has a separate client super admin before doing this.
- Choose **Clients → Add client**. Enter a company name, unique permanent address and the client's Google email. Copy and share their admin and student links from the client detail screen. Each new workspace starts empty with Job Ready active and 100 invitation credits. A new client gets a separate PostgreSQL schema and tenant-scoped sessions. Keep `jr_control` and `jr_*` out of publicly exposed database schemas. Future tenant migrations must also be rolled out to each existing tenant schema. Files ending in `_platform.sql` are global only.
- A client signs in at `/c/<slug>/admin/login`. Its students use `/c/<slug>/login`. The main workspace keeps `/admin/login` and `/login`. New workspaces use Google sign-in. Share the correct client link so students land in the right workspace. The client welcome has a silent animated greeting, a skip control and reduced motion support.
- The owner edits standard rates in **Pricing** or custom rates in a client record. Client admins and super admins can edit their own student prices in **Settings**. Branding remains restricted to client super admins. Client selling prices are read-only in the SaaS portal. In dual mode the verified Google owner can edit student prices in the main client workspace only. Client admin branding stays Job Ready. The default monthly costs are ₹150 for 3 resumes, ₹300 for 10 and ₹400 for 20 with AI mock interviews. Plan access lasts one calendar month. Same-plan student renewal extends the current expiry. There is no automatic debit of a student's payment method.
- Owner AI support uses the configured LLM and a read-only billing summary of up to 80 clients. It cannot execute commands. The summary includes slugs, balances, counts and rates. Keep personal information out of the question. The client and owner dashboards refresh in the foreground every minute.

## Wallet and campus fees

- An online recharge starts at ₹4,000. Clients may request any whole-rupee amount from ₹1 through ₹1,00,00,000 in **Payments**. Verify the bank transfer yourself, then credit the pending request in **Recharges** with a unique bank reference. To credit an unsolicited transfer, open the client record. Never credit a Razorpay wallet order manually. Duplicate references are rejected.
- Under **Products → Job Ready → Onboarding link**, select a batch, enter a new student or select an existing free student, then choose a plan. Manual activation assumes the client already collected the student payment. The displayed cost is deducted once upon confirmation. Share the student login address. The separate email invitation and batch-transfer actions do not charge the plan.
- ₹5,000 minus a ₹400 Pro activation leaves ₹4,600 even if the client charges the student ₹995. A subsequent ₹150 activation leaves ₹4,450. Retail pricing and the cost per activation are stored separately. Free plans cost ₹0. Confirmed student payments appear in **Payments** with a batch assignment action for unassigned students. Moving a student never triggers a second plan charge.
- The first 60 active student accounts have no platform fee. Paid plan costs still apply. Active means a student account with `active=true`, including free and unassigned accounts. It does not mean a login within the last week. Student 61 triggers ₹2,500, then another fee is due a calendar month later if the count is still over 60. The dashboard shows fee reminders. The fee can make the balance negative. Until it is cleared, new accounts, new invitations and manual activations are blocked. Existing students keep their current access. Owners may also pause admissions manually. Recharging does not override a manual pause.
- Set a strong random `CRON_SECRET`. The included Vercel cron runs `GET /api/cron/billing` daily at 02:00 UTC. On another host, schedule the same request with `Authorization: Bearer <CRON_SECRET>`. Billing also runs during dashboard loads and admissions. Inspect the journal and monitor failed runs. A missed run is collected once when the workspace is checked again. `/api/llm-test` also requires the server secret.

## Payment accounts

Use private server variables only. Do not put these values in Vite variables, source code or chat. Client payment credentials require server configuration for each new merchant.

| Sales channel | Merchant configuration | Webhook path |
|---|---|---|
| Job Ready wallet recharge | `PLATFORM_RAZORPAY_KEY_ID`, `PLATFORM_RAZORPAY_KEY_SECRET`, `PLATFORM_RAZORPAY_WEBHOOK_SECRET` | `/api/razorpay/webhook?kind=wallet` |
| Main workspace student sales | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | `/api/razorpay/webhook?campus=main` |
| Other student sales | One entry per workspace in `CLIENT_RAZORPAY_JSON` | `/api/razorpay/webhook?campus=<slug>` |

Use this server-side format with the actual slug and that client's own merchant values.

```dotenv
CLIENT_RAZORPAY_JSON='{"college_name":{"keyId":"replace","secret":"replace","webhook":"replace"}}'
```

Enable captured payments and subscribe each endpoint to `payment.captured` using a different webhook secret for each merchant. Verify that the settlement bank account belongs to the intended recipient. Only client recharges should settle to Job Ready. Accounts without valid credentials cannot take online payments. Configure webhooks so a closed browser can still receive payment confirmation. The server validates the payment signature, order, INR amount and capture status. Student checkout reserves its wallet cost for 20 minutes. An identical retry within the hold reuses the same order. A late captured payment can still debit the original cost. Review late settlements, refunds and disputes with the merchant before adjusting balances. Automated refunds and dispute reversal are outside this release.

## Release checks

- Verify the owner choice, a second client's isolation and the client-only pricing controls with separate browser profiles. Test sign-out, mobile navigation and reduced motion.
- Test both Razorpay accounts in test mode, including cancel, successful payment, browser close, duplicate webhook and insufficient credit. Verify the credit and the student's expiry change just once. Check the actual recipient account before live use.
- Confirm students see the uploaded logo, client price and only their own batch's jobs. Test a manual activation and a student-paid activation separately. Assign the paid student a batch.
- Check the daily job on staging. Review access logs, rate limits at the hosting edge, database permissions and recovery backups. The in-process login rate limiter is per server instance.
- Isolated database and HTTP tests use simulated providers. The frontend was transpiled and checked with server rendering. A production Vite build and interactive browser testing remain required on a machine with the correct native dependencies. No live database, Google account, AI service or payment account was connected during these checks.

## Configure email

Set `BASE_URL` to the public HTTPS origin of this deployment. Use a separate development origin only for local testing. Set the following variables in the server environment, without the Vite prefix. Only the selected mail provider needs to be configured. The dashboard still supports direct batch transfers without email.

### Job Ready sender

1. Verify the sending domain in Resend. Set `MAIL_FROM` to a plain mailbox on this domain and `RESEND_API_KEY` to a sending key. Use the provider's DNS records for SPF and DKIM and configure a suitable DMARC policy.
2. In Profile, save your details and select Job Ready. Select Email credits next to Total credit to open onboarding. The workspace has a one-time balance of 100 emails shared by its admins. This is an app allowance. The provider's own charges and limits still apply.
3. Test with a mailbox you control. One credit is spent when the provider accepts an invitation. Rejected requests preserve the previous link and balance. Repeated submissions with the same successful request ID are counted once. Sent means accepted by the provider. Check its logs for bounces. Inbox placement cannot be guaranteed.
4. Once the balance is exhausted, use a connected Gmail account. There is no automatic paid top-up.

### Admin Gmail

1. Enable Gmail API for your Google Cloud project. Configure the existing web OAuth client and add a second authorized redirect URI using the same public origin followed by `/api/admin/gmail/callback`. Keep the existing sign-in redirect. Allow the `openid`, `email` and `https://www.googleapis.com/auth/gmail.send` scopes on the consent screen. Complete Google's consent and verification requirements for your deployment.
2. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. Generate a random secret once with `openssl rand -base64 32` and store it as `MAIL_TOKEN_KEY` in the deployment secret manager. Use the same key across server instances and restarts. Losing it requires reconnecting Gmail.
3. Save the admin details in Profile first. Choose Connect Gmail and grant permission using the desired mailbox. The verified Google account is the sender. Editing the profile contact address never changes the login or grants mailbox access.
4. Own-Gmail invitations leave the shared balance unchanged. Disconnect Gmail removes the stored connection from Job Ready. Google account access can also be revoked in the Google account's third-party connections.
5. Use Profile → Sign out to end the admin session. Each admin manages their own sender connection.

Provider references include [Resend email sending](https://resend.com/docs/api-reference/emails/send-email), [Gmail sending](https://developers.google.com/workspace/gmail/api/guides/sending), [Google OAuth web server flow](https://developers.google.com/identity/protocols/oauth2/web-server) and [Gmail sender guidelines](https://support.google.com/mail/answer/81126).

