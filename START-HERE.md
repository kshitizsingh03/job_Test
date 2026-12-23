# Job Ready · Admin and student workspaces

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

## Check the main flows

- Open Products → Job Ready. Choose View students, Onboarding link or Post a job. The job form, edit and delete controls stay inside the current dashboard. The old job and poster URLs now open the matching tool here. Paid onboarding opens the payment link form, QR preview and payment records inside this same admin dashboard. Access and audit history also use this navigation.
- Create a batch, then choose Learners → Add student or Users → Add student / invite. Select an existing student or enter an email. Choose Copy link or Open email draft and send the message in the email app. No automatic outbound email service is configured.
- Invite links expire in seven days, work once and require the invited email. Issuing a new link for the same email invalidates the old one. Only the hash is stored. Create another link if the original is lost. Manual reassignment cancels outstanding links.
- Post a job with a company application URL. Sign in as students in two different batches. Only the target batch should see the role. Apply now opens the employer form. Mark as applied updates the tracker after the student submits that form. The optional external jobs tab needs the existing Adzuna configuration.
- Choose Post an update. Set the headline, text and colour. Check both student home feeds after refresh. Student analytics and revenue reports remain in Analytics.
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

The three automated test files use isolated PGlite databases, a memory router and a JavaScript test harness. They cover migrations, invitations, transfers, jobs, notifications, role checks, profile edits, resume import, ATS scoring and regeneration. The HTTP test uses a synthetic PDF and simulated model responses. The working copy passed 16 tests, including empty data, payment handling, scoring and navigation. All 72 frontend source files transformed, all CSS parsed and 42 React server-render checks passed. Full Vite production build and interactive browser verification remain pending because the uploaded modules were built for macOS and the test host lacks the Linux Rollup package and browser runtime. Live OAuth, AI, payments and external job feeds were not exercised.

The interface uses the existing Lucide package, the project's animated orb, bundled fonts and original vector artwork. No paid icon assets or credentials are bundled.
