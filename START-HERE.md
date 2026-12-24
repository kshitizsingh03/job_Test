# Job Ready · Practice analysis

This package updates Job-Ready-Post-Likes.zip, including its revised student pricing and campus post reactions. If you have already applied migration 011, this update needs no additional migration. Merge any more recent local changes first. Keep your existing secrets and deployment settings. Start with a development database and an address that you control.

This is the updated project source from the uploaded Job Ready folder. Use this ZIP as the handoff to a coding tool. The local Mac project, GitHub repository and live database were left untouched.

## Run on a Mac

1. Extract the ZIP to a separate folder. Keep the current project as a backup and compare any changes made since the original upload.
2. In the folder containing `package.json`, put a private copy of the existing `.env`. In Finder, use Command + Shift + . to show hidden files. Keep credentials on the Mac. The blank `ENV.template` lists the variable names.
3. Use Node.js 24 and npm. Open Terminal in that folder. Install dependencies for the current computer. Use a development database first.
4. Run these commands in order.

```sh
npm ci
npm test
npm run build
npm run db:migrate
npm run dev
```

Open the Local URL printed by Vite, usually `http://localhost:5173`. Student sign-in is at `/` and admin sign-in is at `/admin/login`. The Vite development server also handles the API. A second server is unnecessary.

Configure the Google OAuth redirect URI for the actual origin plus `/api/auth/google/callback`. Keep `BASE_URL` consistent with that origin. A link created on localhost works only on the same computer. Create real invitations on the hosted domain.

## Database and access

Back up the target database before deploying. Migration `009_placement.sql` runs after 001–008. It preserves the original two job audiences by mapping the old batch labels to the corresponding batch IDs. New student accounts wait in Unassigned until an invite is claimed or an administrator assigns them. It adds an invitation table with row-level security and a join timestamp. Avoid running an old backend against the new job audience format. Run the migrations with the existing server-side database connection.

Migration `010_practice.sql` stores scored attempts for each student. It also retires the two original example cohorts only if they still have their seed IDs and names and no students, invitations or admin jobs. This is a data-preserving upgrade. Use a fresh development database if you want every table to start empty. Existing users and real transactions should stay in the original database.

The app keeps the original single workspace and one current batch per student. A transfer changes the student's current feed. It does not duplicate their account. Membership continues to list locked services. The Products menu uses server-provided purchases.

Migration `011_campus.sql` adds the admin profile, invitation fields and sent records, shared email balance, post likes and cached AI feedback. Run the normal database command before using this build. Applying the migrations again preserves the balance. No student import or database reset is required.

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

## Student pricing and analysis

The institutional platform fee in the accompanying pricing PDF is a quote. This code update leaves automatic billing unchanged.

The shared catalog in `data/plans.js` controls both the student screens and server quotas. Open Plans & payments from the sidebar or Profile → Plan and usage.

| Monthly plan | Resume generations | Access |
| --- | ---: | --- |
| Resume Starter · ₹150 | 3 | ATS feedback, role gaps and resume guidance |
| Career Builder · ₹300 | 10 | Targeted practice, weekly progress and batch hiring trends. Job Ready posts and applications are disabled on this plan. |
| JobReady Pro · ₹400 | 20 | 25 applications, 25 AI mock interviews, AI coaching, test reports, study and program guidance |

Existing free and Starter batch permissions are preserved. The existing monthly counters carry across plan changes during a calendar month. Test checkout using a Razorpay test account before going live.

## Mock practice → Analysis

Choose View track analysis after submitting a test, or open Analysis before History in Mock practice. When you have results for multiple tests, the selector switches between them. Each group uses the same track and, where recorded, the same target role.

- The score and answer speed graphs use the eight most recent comparable attempts. Select a point to inspect its date and change from the preceding measured result. The speed comparison pairs pace with accuracy and answer counts.
- Time per answer includes revisits to an answered question. The review screen and hidden tabs add no question time. The exam countdown still runs. In company tests, only MCQs count toward average answer speed. Use the topic controls to review aptitude, CS and coding separately.
- The topic chart covers the five most recent comparable attempts. It shows correct, incorrect and skipped counts. Accuracy uses answered questions only. Skips still receive zero in the test score. A coding problem counts as correct when all cases pass, while the test score still grants partial credit.
- The AI coach receives the recorded scores, times and topic outcomes. The graphs use the saved results directly, so they work even when the AI service is offline. The coach is tested with simulated responses. Real coaching requires the existing AI credentials.
- Older tests keep their saved scores and any recorded duration or topic data. Individual speeds first appear after a timed answer with this version. Take two tests in the same track to see a comparison. Timing is self-reported by the browser and intended for practice.
- To verify on a development account, finish an aptitude test with one question left blank. Revisit one answered question. Check its combined time, the skipped count and the topic chart. Complete a second attempt, switch tracks, reload and select a point on each graph.

Weekly summaries use the last seven days. Skill and role counts use the last 30 days of batch openings. They do not include employer details or application links.

## Check the main flows

- Open Products → Job Ready. Choose View students, Onboarding link or Post a job. The job form, edit and delete controls stay inside the current dashboard. The old job and poster URLs now open the matching tool here. Paid onboarding opens the payment link form, QR preview and payment records inside this same admin dashboard. Access and audit history also use this navigation.
- Create a batch. In Onboarding link, choose the batch and enter the student's name, email, phone, college and stream. Send to email creates and sends the invitation. The student joins after opening the link and signing in with the same email. For a registered student, use Assign to batch and confirm inside the dashboard. Claimed details appear in the student record and admin CSV export.
- Invite links expire in seven days, work once and require the invited email. Issuing a new link for the same email invalidates the old one. Only the hash is stored. Create another link if the original is lost. Manual reassignment cancels outstanding links.
- Post a job with a company application URL. Sign in as students in two different batches. Only the target batch should see the role. Apply now opens the employer form. Mark as applied updates the tracker after the student submits that form. The Jobs page only shows batch openings.
- Go to Post a job → Post an update. Set the headline, text and colour, then publish. On Student Home → Campus updates, choose Like post and reload to confirm the reaction was saved. Select Liked to remove your reaction. In the admin dashboard, choose Refresh likes under Published updates to see each post’s current total.
- Under Settings, a super admin can add an admin by Google email and confirm Make super admin for an active admin. The promoted user must sign in again with Google. The new super admin is protected from removal by the existing UI.
- For a new student, upload a PDF up to 2 MB and 3 pages. Check the estimated ATS score, select two or three roles, then visit Home and Overview. The first role drives the skills review. A manual details form is also available.
- ATS score shows the structured resume rebuilt from parsed data. The original PDF layout is not retained. Regeneration uses the existing plan quota and the configured AI provider. Use Resume editor to supply missing phone, city, education, target role or project data. Check generated content before exporting. The previous version shortcut lasts until you leave that screen. Use Refresh skills review after changing a resume.
- In Mock practice, a new account has zero attempts and blank score fields. Start an aptitude test, answer a question, open another page and use Back. Answers stay in memory while signed in. The timer continues while away. A full page reload or signing out ends an unfinished practice session. Completed results come from the database.
- Browser Back and Forward follow student and admin pages, job editors, payment records, practice questions and review. Check the original AI face in Advanced Analytics, at login and during upload. Enable reduced motion to check the still version.
- The coding runner currently evaluates JavaScript in a disposable browser worker. Interview notes inside the coding track are for self-review. Fullscreen company tests are for practice only. Scores rely on client-reported test output and are unsuitable for hiring decisions. Pro AI interviews require a working evaluation provider.
- Student plans and payment history live under Plans & payments. Razorpay hosts checkout. Missing keys leave checkout unavailable. Verify the callback with test credentials before going live. No purchase is simulated when keys are missing.
- Profile edits the name, GitHub and LinkedIn links. The student navigation omits the standalone assistant.
- The current app requires its LLM, Google, database and administrator configuration at startup. The basic skills fallback handles an unavailable review provider after onboarding data is collected. PDF extraction with AI and generation still require a working provider. Payment tools retain their existing Razorpay requirements.

## Verification

All 33 automated tests passed in isolated databases and test harnesses, including email credit accounting, mock Google consent, invitation redemption, likes, role checks, paid plan limits, job eligibility, AI feedback and navigation. The source check transformed 77 frontend modules and parsed the CSS. A separate local React server-render check passed 61 screen checks. Production build and interactive browser checks remain pending because this host lacks the Linux Rollup binary and a browser runtime. No live OAuth, email, AI or payment requests were made during testing.

The interface uses the existing Lucide package, the project's animated orb, bundled fonts and original vector artwork. No paid icon assets or credentials are bundled.
