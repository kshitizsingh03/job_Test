export const STUDENT = {
  name: 'Rahul Verma',
  initials: 'RV',
  headline: '3rd year B.Tech CSE',
  college: 'Graphic Era University, Dehradun',
  location: 'Dehradun, Uttarakhand',
  targetRole: 'Software Developer',
  email: 'rahul.verma@student.geu.ac.in',
  phone: '+91 98765 43210',
  github: 'https://github.com/rahulverma-dev',
  linkedin: 'https://linkedin.com/in/rahulverma-cse',
  portfolio: 'https://rahulverma.dev',
  cgpa: '8.4 / 10.0',
  programDay: 18,
  programTotalDays: 30,
  readinessScore: 68,
  readinessBreakdown: {
    coding: 72,
    aptitude: 64,
    interview: 61,
    plan: 75,
  },
  skills: [
    'JavaScript',
    'React',
    'Node.js',
    'Python',
    'C++',
    'SQL',
    'Git',
    'REST APIs',
    'Tailwind CSS',
    'Data Structures',
  ],
  todayTasks: [
    { id: 't1', title: 'Solve 2 sliding window problems in Practice', done: true, duration: '35 min' },
    { id: 't2', title: 'Update project metrics in Resume LaTeX', done: false, duration: '20 min' },
    { id: 't3', title: 'Apply to 2 Software Developer internships', done: false, duration: '15 min' },
    { id: 't4', title: 'Review STAR answers for behavioral round', done: true, duration: '20 min' },
  ],
  planItems: [
    { id: 'p1', day: 'Day 18', title: 'Complete Arrays & Two Pointers timed set', done: true },
    { id: 'p2', day: 'Day 19', title: 'Quantify all 3 resume project bullets', done: false },
    { id: 'p3', day: 'Day 20', title: 'Take 45-min Software Developer mock test', done: false },
  ],
  suggestedForYou: [
    {
      id: 's1',
      title: 'Anvaya Technologies - Software Developer Intern',
      meta: '80% skill match - Bengaluru (Hybrid)',
      route: '/jobs',
      jobId: 'job-1',
    },
    {
      id: 's2',
      title: 'Improve project bullets from ATS 64 to 88',
      meta: 'Resume builder - Takes 2 minutes',
      route: '/resume',
    },
    {
      id: 's3',
      title: 'Complete a 30-min coding + HR mock round',
      meta: 'Practice - Boosts interview score',
      route: '/practice',
    },
  ],
};

export const STORIES = [
  {
    id: 'story-1',
    label: 'SkillFlow',
    initials: 'SF',
    ringColor: 'from-[#0A66C2] to-[#00A0DC]',
    slides: [
      {
        tag: 'Week 3 Check-in',
        headline: 'Day 18 of 30: You are ahead of 74% of your cohort',
        body: 'Your coding accuracy rose by 11% this week. Focus on quantifying project impact and completing 2 timed mock interviews before Day 24.',
        accent: '#0A66C2',
        ctaLabel: 'Open 30-day plan',
        ctaRoute: '/profile',
      },
      {
        tag: 'Weekend Sprint',
        headline: 'Live resume teardown this Saturday at 6:00 PM IST',
        body: 'Bring your compiled LaTeX PDF. Mentors will review 12 student resumes live and share exact phrasing fixes.',
        accent: '#057642',
        ctaLabel: 'Edit my resume',
        ctaRoute: '/resume',
      },
    ],
  },
  {
    id: 'story-2',
    label: 'Job Alerts',
    initials: 'JA',
    ringColor: 'from-[#057642] to-[#0A66C2]',
    slides: [
      {
        tag: 'New Openings',
        headline: '4 new fresher roles added in Bengaluru and Pune',
        body: 'Anvaya Technologies, Kestrel Labs, and Lattice Cloud opened summer internships and 2026 grad roles with Easy Apply enabled.',
        accent: '#057642',
        ctaLabel: 'Browse Jobs',
        ctaRoute: '/jobs',
      },
    ],
  },
  {
    id: 'story-3',
    label: 'Resume Tips',
    initials: 'RT',
    ringColor: 'from-[#B24020] to-[#D97706]',
    slides: [
      {
        tag: 'ATS Optimization',
        headline: 'Replace "Worked on" with measurable outcomes',
        body: 'Recruiters scan a resume in 7 seconds. "Built a chat app" scores 64. "Built a WebSocket chat app supporting 400 concurrent users at 42ms latency" scores 88.',
        accent: '#B24020',
        ctaLabel: 'Try Improve with AI',
        ctaRoute: '/resume',
      },
    ],
  },
  {
    id: 'story-4',
    label: 'Interview Tips',
    initials: 'IT',
    ringColor: 'from-[#6D28D9] to-[#0A66C2]',
    slides: [
      {
        tag: 'Technical Round',
        headline: 'Talk through brute force before optimizing',
        body: 'In 30-minute coding rounds, stating time and space complexity of a naive approach first shows structured thinking even before you write code.',
        accent: '#4F46E5',
        ctaLabel: 'Start Practice round',
        ctaRoute: '/practice',
      },
    ],
  },
  {
    id: 'story-5',
    label: 'Hiring News',
    initials: 'HN',
    ringColor: 'from-[#0F766E] to-[#0A66C2]',
    slides: [
      {
        tag: 'India Tech Hiring',
        headline: 'Mid-size SaaS firms increased campus intern stipends by 18%',
        body: 'Product startups in Bengaluru, Hyderabad, and Pune are prioritizing candidates with deployed GitHub projects and SQL proficiency.',
        accent: '#0F766E',
        ctaLabel: 'See matching roles',
        ctaRoute: '/jobs',
      },
    ],
  },
];

export const INITIAL_POSTS = [
  {
    id: 'post-1',
    author: 'SkillFlow Career Desk',
    authorRole: 'Placement Research Team',
    avatarInitials: 'SF',
    avatarBg: '#0A66C2',
    badge: 'Posted by SkillFlow team',
    category: 'Hiring',
    timeAgo: '2h ago',
    visual: {
      tag: 'HIRING TRENDS 2026',
      headline: 'Fresher hiring shifts toward proof-of-work over CGPA cutoffs',
      subhead: '68% of mid-size Indian SaaS companies now shortlist candidates with live project URLs and clean GitHub commit histories.',
      stat: '68% weight on deployed projects',
      bgFrom: '#0A66C2',
      bgTo: '#064584',
    },
    caption:
      'Across 140+ partner hiring drives this quarter, recruiters spent twice as long clicking live demo links in LaTeX resumes compared to reading coursework lists. Make sure every project in your resume has a working URL and clear latency or user metrics.',
    likes: 142,
    liked: false,
    saved: false,
    comments: [
      { id: 'c1', author: 'Ananya Joshi', time: '1h ago', text: 'Adding live Vercel links to my top 2 projects got me 3 callbacks this week.' },
      { id: 'c2', author: 'Vikram Nair', time: '42m ago', text: 'Does a 7.5+ CGPA still matter for initial filtering?' },
    ],
  },
  {
    id: 'post-2',
    author: 'Meera Kulkarni',
    authorRole: 'Lead Resume Mentor, SkillFlow',
    avatarInitials: 'MK',
    avatarBg: '#057642',
    badge: 'Posted by SkillFlow team',
    category: 'Resume',
    timeAgo: '4h ago',
    visual: {
      tag: 'RESUME STRUCTURE',
      headline: 'How to write a project section that passes ATS and human review',
      subhead: 'Use the XYZ formula: Accomplished [X] as measured by [Y], by doing [Z]. Keep each bullet under two lines.',
      stat: '3 bullets max per project',
      bgFrom: '#191919',
      bgTo: '#2D3136',
    },
    caption:
      'Avoid vague openers like "Responsible for building frontend" or "Worked on backend APIs". Start with strong action verbs: Engineered, Reduced, Automated, Indexed. Include the exact stack and one concrete number in every bullet.',
    likes: 219,
    liked: true,
    saved: true,
    comments: [
      { id: 'c3', author: 'Rahul Verma', time: '3h ago', text: 'Tested this in the Overleaf editor and saw my ATS score jump from 64 to 88.' },
    ],
  },
  {
    id: 'post-3',
    author: 'SkillFlow AI Coach',
    authorRole: 'Automated Curriculum Guide',
    avatarInitials: 'AI',
    avatarBg: '#4F46E5',
    badge: 'AI generated',
    category: 'Skills',
    timeAgo: '6h ago',
    visual: {
      tag: 'DSA PLAYBOOK',
      headline: 'Five DSA patterns that cover 70% of fresher coding rounds',
      subhead: '1. Sliding Window  2. Two Pointers  3. Hash Map Frequency  4. BFS / DFS Trees  5. Binary Search on Answer.',
      stat: 'Master 25 problems across 5 patterns',
      bgFrom: '#312E81',
      bgTo: '#1E1B4B',
    },
    caption:
      'Instead of solving 300 random questions, solve 5 medium problems per pattern until you can recognize the constraint signature in under 90 seconds. Open the Practice tab to run a timed 3-question set.',
    likes: 314,
    liked: false,
    saved: false,
    comments: [
      { id: 'c4', author: 'Siddharth Rao', time: '5h ago', text: 'Binary search on answer came up in my Lattice Cloud OA yesterday.' },
    ],
  },
  {
    id: 'post-4',
    author: 'SkillFlow AI Coach',
    authorRole: 'ATS Diagnostics Engine',
    avatarInitials: 'AI',
    avatarBg: '#B24020',
    badge: 'AI generated',
    category: 'Resume',
    timeAgo: '9h ago',
    visual: {
      tag: 'ATS DIAGNOSTIC',
      headline: 'Why single-column LaTeX resumes parse 34% cleaner than Canva templates',
      subhead: 'Multi-column tables and skill progress bars often scramble text extraction in Greenhouse and Lever.',
      stat: '99.2% text parse accuracy',
      bgFrom: '#7C2D12',
      bgTo: '#431407',
    },
    caption:
      'Keep your resume single-column, black text on white paper, standard section headings (Education, Skills, Projects, Experience), and real selectable hyperlinks using \\href{url}{label}.',
    likes: 187,
    liked: false,
    saved: false,
    comments: [],
  },
  {
    id: 'post-5',
    author: 'Rohan Deshmukh',
    authorRole: 'Program Coordinator, SkillFlow',
    avatarInitials: 'RD',
    avatarBg: '#0F766E',
    badge: 'Posted by SkillFlow team',
    category: 'Interview',
    timeAgo: '12h ago',
    visual: {
      tag: 'MOCK INTERVIEW SLOTS',
      headline: '1-on-1 mock interview slots open for Week 3',
      subhead: '45-minute live technical + HR simulation with engineers from Bengaluru product teams. 18 slots remaining.',
      stat: 'Book before Friday 8:00 PM IST',
      bgFrom: '#0F766E',
      bgTo: '#115E59',
    },
    caption:
      'Before booking a live mentor slot, complete at least one timed Software Developer mock round in the Practice tab so your mentor can review your radar breakdown and weak topics.',
    likes: 96,
    liked: false,
    saved: false,
    comments: [
      { id: 'c5', author: 'Priya Menon', time: '10h ago', text: 'Booked Thursday 7 PM. Thank you for adding evening slots.' },
    ],
  },
  {
    id: 'post-6',
    author: 'SkillFlow Placement Cell',
    authorRole: 'Verified Employer Partner',
    avatarInitials: 'PC',
    avatarBg: '#0A66C2',
    badge: 'Posted by SkillFlow team',
    category: 'Hiring',
    timeAgo: '1d ago',
    jobId: 'job-1',
    visual: {
      tag: 'NEW JOB OPENING',
      headline: 'Anvaya Technologies is hiring Software Developer Interns (2026)',
      subhead: 'Bengaluru (Hybrid) - Stipend INR 35,000/month - PPO conversion based on 6-month performance.',
      stat: 'Easy Apply open - 80% skill match',
      bgFrom: '#0A66C2',
      bgTo: '#1D4ED8',
    },
    caption:
      'Anvaya Technologies is looking for 3rd-year B.Tech CSE/IT students comfortable with React, Node.js, REST APIs, and Data Structures. Direct Easy Apply is active on the Jobs page.',
    likes: 264,
    liked: false,
    saved: true,
    comments: [
      { id: 'c6', author: 'Karan Malhotra', time: '20h ago', text: 'Applied with my updated LaTeX PDF. Process took under 2 minutes.' },
    ],
  },
  {
    id: 'post-7',
    author: 'SkillFlow AI Coach',
    authorRole: 'Compensation & Offer Guide',
    avatarInitials: 'AI',
    avatarBg: '#374151',
    badge: 'AI generated',
    category: 'Interview',
    timeAgo: '1d ago',
    visual: {
      tag: 'OFFER & HR BASICS',
      headline: 'Salary negotiation basics for your first software offer',
      subhead: 'Ask for the full CTC breakdown (base, variable, ESOPs, joining bonus) before reacting to a headline number.',
      stat: 'Focus on fixed base pay',
      bgFrom: '#1F2937',
      bgTo: '#111827',
    },
    caption:
      'When asked "What are your salary expectations?" in an entry-level HR round, anchor to the role band: "I am focused on finding the right engineering team, and based on the role scope I am open to your standard fresher band."',
    likes: 175,
    liked: false,
    saved: false,
    comments: [],
  },
  {
    id: 'post-8',
    author: 'Aditya Sen',
    authorRole: 'Engineering Mentor, SkillFlow',
    avatarInitials: 'AS',
    avatarBg: '#0369A1',
    badge: 'Posted by SkillFlow team',
    category: 'Skills',
    timeAgo: '2d ago',
    visual: {
      tag: 'OPEN SOURCE GUIDE',
      headline: 'How to land your first meaningful open-source PR in 7 days',
      subhead: 'Pick active TypeScript or Python tools, read CONTRIBUTING.md, reproduce a failing test, and submit a focused fix.',
      stat: '1 merged PR beats 5 tutorial clones',
      bgFrom: '#0369A1',
      bgTo: '#0C4A6E',
    },
    caption:
      'Hiring managers love seeing how you read someone else\'s codebase. Start with documentation fixes or unit test coverage in medium-sized repositories, then move to good-first-issue bugs.',
    likes: 158,
    liked: false,
    saved: false,
    comments: [
      { id: 'c7', author: 'Neha Verma', time: '1d ago', text: 'Got my first PR merged in an Express middleware repo following this.' },
    ],
  },
];

export const INITIAL_JOBS = [
  {
    id: 'job-1',
    driveCode: 'JR-DRV-101',
    title: 'Software Developer Intern',
    company: 'Anvaya Technologies',
    companyInitials: 'AT',
    companyColor: '#0A66C2',
    location: 'Bengaluru, Karnataka',
    postedTime: '3 hours ago',
    postedDays: 0,
    deadline: 'Dec 15, 2026',
    experienceLevel: 'Internship',
    jobType: 'Internship',
    remote: 'Hybrid',
    easyApply: true,
    portalHosted: true,
    applicants: 47,
    salary: 'INR 35,000 / month',
    eligibility: 'B.Tech / B.E. (CSE, IT, ECE) • Min 7.0 CGPA • 2026 / 2027 Batch',
    minCgpa: 7.0,
    hiringStages: ['Applied', 'Shortlisted', 'Online Assessment', 'Technical Interview', 'Offer'],
    about:
      'Anvaya Technologies builds cloud workflow automation for mid-market logistics teams across India. As a Software Developer Intern, you will pair with senior engineers to ship customer-facing React modules and Node.js microservices.',
    responsibilities: [
      'Build reusable UI components in React and Tailwind CSS with unit test coverage.',
      'Design and maintain REST APIs in Node.js and PostgreSQL.',
      'Participate in daily standups, code reviews, and sprint retrospectives.',
      'Profile and reduce page load latency across core dashboard views.',
    ],
    requiredSkills: ['JavaScript', 'React', 'Node.js', 'REST APIs', 'SQL', 'Git', 'Data Structures', 'TypeScript'],
  },
  {
    id: 'job-2',
    driveCode: 'JR-DRV-102',
    title: 'Junior Frontend Engineer',
    company: 'Kestrel Labs',
    companyInitials: 'KL',
    companyColor: '#057642',
    location: 'Pune, Maharashtra',
    postedTime: '1 day ago',
    postedDays: 1,
    deadline: 'Dec 18, 2026',
    experienceLevel: 'Entry level',
    jobType: 'Full-time',
    remote: 'Remote',
    easyApply: true,
    portalHosted: true,
    applicants: 83,
    salary: 'INR 6.5 - 8.5 LPA',
    eligibility: 'B.Tech / MCA • No active backlogs • 2026 Batch',
    minCgpa: 6.5,
    hiringStages: ['Applied', 'Shortlisted', 'UI Assignment', 'Technical Interview', 'Offer'],
    about:
      'Kestrel Labs develops developer observability dashboards used by 300+ engineering teams. We are hiring a Junior Frontend Engineer who cares about clean state management, accessibility, and fast rendering.',
    responsibilities: [
      'Implement interactive data tables and real-time log viewers in React.',
      'Collaborate with product designers to maintain our design system tokens.',
      'Write end-to-end tests and fix cross-browser layout regressions.',
    ],
    requiredSkills: ['React', 'JavaScript', 'Tailwind CSS', 'Git', 'REST APIs', 'Testing'],
  },
  {
    id: 'job-3',
    driveCode: 'JR-DRV-103',
    title: 'Backend Developer Intern',
    company: 'Lattice Cloud',
    companyInitials: 'LC',
    companyColor: '#1E40AF',
    location: 'Hyderabad, Telangana',
    postedTime: '2 days ago',
    postedDays: 2,
    deadline: 'Dec 12, 2026',
    experienceLevel: 'Internship',
    jobType: 'Internship',
    remote: 'On-site',
    easyApply: true,
    portalHosted: true,
    applicants: 62,
    salary: 'INR 30,000 / month',
    eligibility: 'B.Tech CSE / IT • Min 7.5 CGPA • 2026 / 2027 Batch',
    minCgpa: 7.5,
    hiringStages: ['Applied', 'Shortlisted', 'Online Assessment', 'Technical Interview', 'Offer'],
    about:
      'Lattice Cloud provides managed PostgreSQL and Redis infrastructure for fintech startups. You will work on API gateways, billing webhooks, and automated health checks.',
    responsibilities: [
      'Develop reliable backend endpoints in Node.js or Python.',
      'Write optimized SQL queries and database migrations.',
      'Monitor service metrics and assist with incident debugging.',
    ],
    requiredSkills: ['Node.js', 'Python', 'SQL', 'REST APIs', 'Data Structures', 'Docker', 'Redis'],
  },
  {
    id: 'job-4',
    driveCode: 'JR-DRV-104',
    title: 'Associate Software Engineer',
    company: 'Paramount Softworks',
    companyInitials: 'PS',
    companyColor: '#B24020',
    location: 'Gurugram, Haryana',
    postedTime: '3 days ago',
    postedDays: 3,
    deadline: 'Dec 20, 2026',
    experienceLevel: 'Entry level',
    jobType: 'Full-time',
    remote: 'Hybrid',
    easyApply: true,
    portalHosted: true,
    applicants: 118,
    salary: 'INR 7.0 - 9.0 LPA',
    eligibility: 'B.Tech / B.E. All Circuit Branches • Min 7.0 CGPA • 2026 Batch',
    minCgpa: 7.0,
    hiringStages: ['Applied', 'Shortlisted', 'Coding Test', 'Technical Interview', 'Offer'],
    about:
      'Paramount Softworks delivers enterprise supply-chain software. Our Associate Software Engineer track includes a 6-week structured onboarding bootcamp before joining a product squad.',
    responsibilities: [
      'Write clean, maintainable backend services in C++ or Java/Python.',
      'Integrate third-party ERP webhooks and validate payloads.',
      'Document API contracts and contribute to integration test suites.',
    ],
    requiredSkills: ['C++', 'Python', 'SQL', 'Data Structures', 'Git', 'System Design'],
  },
  {
    id: 'job-5',
    driveCode: 'JR-DRV-105',
    title: 'Data Analyst Intern',
    company: 'Meridian Analytics',
    companyInitials: 'MA',
    companyColor: '#0F766E',
    location: 'Mumbai, Maharashtra',
    postedTime: '4 days ago',
    postedDays: 4,
    deadline: 'Dec 22, 2026',
    experienceLevel: 'Internship',
    jobType: 'Internship',
    remote: 'Hybrid',
    easyApply: true,
    portalHosted: true,
    applicants: 54,
    salary: 'INR 25,000 / month',
    eligibility: 'Any Engineering / Analytics Degree • Min 6.5 CGPA',
    minCgpa: 6.5,
    hiringStages: ['Applied', 'Shortlisted', 'SQL Case Study', 'Technical Interview', 'Offer'],
    about:
      'Meridian Analytics partners with retail and D2C brands to forecast demand and optimize inventory. You will clean datasets, build SQL cohorts, and automate weekly KPI reports.',
    responsibilities: [
      'Write complex SQL joins and window functions for funnel analysis.',
      'Build Python scripts for data cleaning and anomaly detection.',
      'Present weekly insights clearly to stakeholder teams.',
    ],
    requiredSkills: ['Python', 'SQL', 'Excel', 'Tableau', 'Statistics', 'Git'],
  },
  {
    id: 'job-6',
    driveCode: 'JR-DRV-106',
    title: 'Full Stack Developer Intern',
    company: 'Bluecart Commerce',
    companyInitials: 'BC',
    companyColor: '#1D4ED8',
    location: 'Noida, Uttar Pradesh',
    postedTime: '5 days ago',
    postedDays: 5,
    deadline: 'Dec 16, 2026',
    experienceLevel: 'Internship',
    jobType: 'Internship',
    remote: 'On-site',
    easyApply: true,
    portalHosted: true,
    applicants: 91,
    salary: 'INR 28,000 / month',
    eligibility: 'B.Tech / BCA / MCA • Min 6.5 CGPA • Immediate / Summer',
    minCgpa: 6.5,
    hiringStages: ['Applied', 'Shortlisted', 'Online Assessment', 'Technical Interview', 'Offer'],
    about:
      'Bluecart Commerce powers B2B wholesale storefronts across North India. You will build checkout flows, catalog search filters, and merchant analytics panels.',
    responsibilities: [
      'Ship full-stack features using React, Node.js, and SQL.',
      'Improve mobile responsiveness across merchant dashboards.',
      'Write clean API error handling and input validation.',
    ],
    requiredSkills: ['JavaScript', 'React', 'Node.js', 'SQL', 'Tailwind CSS', 'REST APIs', 'Git'],
  },
  {
    id: 'job-7',
    driveCode: 'JR-DRV-107',
    title: 'QA Automation Engineer Intern',
    company: 'Anvaya Technologies',
    companyInitials: 'AT',
    companyColor: '#0A66C2',
    location: 'Bengaluru, Karnataka',
    postedTime: '6 days ago',
    postedDays: 6,
    deadline: 'Dec 21, 2026',
    experienceLevel: 'Internship',
    jobType: 'Internship',
    remote: 'Remote',
    easyApply: true,
    portalHosted: true,
    applicants: 39,
    salary: 'INR 24,000 / month',
    eligibility: 'B.Tech / B.E. CSE, IT • Min 6.5 CGPA',
    minCgpa: 6.5,
    hiringStages: ['Applied', 'Shortlisted', 'QA Task', 'Technical Interview', 'Offer'],
    about:
      'Join Anvaya quality engineering to automate regression suites for our web and API platforms.',
    responsibilities: [
      'Write Playwright or Cypress end-to-end test scripts in JavaScript.',
      'Validate REST API responses and edge-case error codes.',
      'Report reproducible bug tickets with network logs.',
    ],
    requiredSkills: ['JavaScript', 'REST APIs', 'Git', 'Playwright', 'SQL'],
  },
  {
    id: 'job-8',
    driveCode: 'JR-DRV-108',
    title: 'Graduate Software Engineer',
    company: 'Kestrel Labs',
    companyInitials: 'KL',
    companyColor: '#057642',
    location: 'Chennai, Tamil Nadu',
    postedTime: '1 week ago',
    postedDays: 8,
    deadline: 'Dec 25, 2026',
    experienceLevel: 'Entry level',
    jobType: 'Full-time',
    remote: 'On-site',
    easyApply: true,
    portalHosted: true,
    applicants: 145,
    salary: 'INR 8.0 - 10.0 LPA',
    eligibility: 'B.Tech CSE / IT • Min 7.5 CGPA • 2026 Grad',
    minCgpa: 7.5,
    hiringStages: ['Applied', 'Shortlisted', 'Coding Assessment', 'Technical Interview', 'Offer'],
    about:
      'Build high-throughput ingestion pipelines and web consoles for telemetry processing.',
    responsibilities: [
      'Develop backend services in Python and C++.',
      'Collaborate on React admin interfaces.',
      'Optimize memory and CPU usage in worker queues.',
    ],
    requiredSkills: ['Python', 'C++', 'Data Structures', 'React', 'SQL', 'Linux'],
  },
  {
    id: 'job-9',
    driveCode: 'JR-DRV-109',
    title: 'Product Engineer Intern',
    company: 'Bluecart Commerce',
    companyInitials: 'BC',
    companyColor: '#1D4ED8',
    location: 'Dehradun, Uttarakhand',
    postedTime: '1 week ago',
    postedDays: 9,
    deadline: 'Dec 14, 2026',
    experienceLevel: 'Internship',
    jobType: 'Internship',
    remote: 'Remote',
    easyApply: true,
    portalHosted: true,
    applicants: 31,
    salary: 'INR 25,000 / month',
    eligibility: 'B.Tech / B.E. • Min 6.5 CGPA • Remote Friendly',
    minCgpa: 6.5,
    hiringStages: ['Applied', 'Shortlisted', 'Online Assessment', 'Technical Interview', 'Offer'],
    about:
      'Remote-first engineering internship focused on rapid prototyping of merchant onboarding tools and WhatsApp order integrations.',
    responsibilities: [
      'Build clean React forms and status dashboards.',
      'Connect Node.js webhooks to internal SQL tables.',
      'Iterate quickly based on merchant feedback.',
    ],
    requiredSkills: ['React', 'JavaScript', 'Node.js', 'Tailwind CSS', 'Git', 'REST APIs'],
  },
  {
    id: 'job-10',
    driveCode: 'JR-DRV-110',
    title: 'Junior Cloud & Backend Engineer',
    company: 'Lattice Cloud',
    companyInitials: 'LC',
    companyColor: '#1E40AF',
    location: 'Bengaluru, Karnataka',
    postedTime: '2 weeks ago',
    postedDays: 14,
    deadline: 'Dec 28, 2026',
    experienceLevel: 'Entry level',
    jobType: 'Full-time',
    remote: 'Hybrid',
    easyApply: true,
    portalHosted: true,
    applicants: 104,
    salary: 'INR 7.5 - 9.5 LPA',
    eligibility: 'B.Tech CSE / IT • Min 7.0 CGPA • 2026 Grad',
    minCgpa: 7.0,
    hiringStages: ['Applied', 'Shortlisted', 'Online Assessment', 'Technical Interview', 'Offer'],
    about:
      'Help scale our control plane APIs and customer provisioning workflows.',
    responsibilities: [
      'Maintain Python and Node.js orchestration microservices.',
      'Write automated unit and integration tests.',
      'Participate in on-call shadowing with senior engineers.',
    ],
    requiredSkills: ['Python', 'Node.js', 'SQL', 'Git', 'REST APIs', 'Docker', 'AWS'],
  },
];

export const INITIAL_RESUME_FILES = {
  'main.tex': `\\documentclass[10pt,a4paper]{resume}
\\usepackage{hyperref}

\\begin{document}

\\header{Rahul Verma}{Dehradun, Uttarakhand}{+91 98765 43210}{rahul.verma@student.geu.ac.in}{\\href{https://github.com/rahulverma-dev}{github.com/rahulverma-dev} | \\href{https://linkedin.com/in/rahulverma-cse}{linkedin.com/in/rahulverma-cse} | \\href{https://rahulverma.dev}{rahulverma.dev}}

\\section{Summary}
\\summary{3rd year B.Tech Computer Science student targeting Software Developer roles. Experienced in building full-stack React and Node.js applications, REST APIs, and solving algorithmic problems in C++ and Python.}

\\section{Education}
\\edu{Graphic Era University, Dehradun}{2023 -- 2027}{B.Tech in Computer Science and Engineering}{CGPA: 8.4 / 10.0}

\\section{Technical Skills}
\\skills{Languages:}{JavaScript, C++, Python, SQL}
\\skills{Frameworks & Web:}{React, Node.js, Express, Tailwind CSS, REST APIs}
\\skills{Tools & Core:}{Git, GitHub, PostgreSQL, Data Structures, Algorithms}

\\section{Projects}
\\input{projects.tex}

\\section{Experience and Training}
\\exp{SkillFlow Learning -- JobReady Cohort}{2025 -- Present}{Software Developer Trainee}
\\item Completed 18 days of intensive full-stack, DSA, and mock interview training.
\\item Built and deployed 2 production-ready web apps with automated test suites.

\\section{Certifications}
\\cert{Meta Front-End Developer Certificate -- Coursera (2025)}
\\cert{Problem Solving (Intermediate) -- HackerRank (2025)}

\\end{document}`,

  'projects.tex': `\\project{CampusFlow -- Student Placement Tracker}{React, Node.js, PostgreSQL}{\\href{https://github.com/rahulverma-dev/campusflow}{GitHub} | \\href{https://campusflow.rahulverma.dev}{Live Demo}}
\\item Built a web portal for students to track coding practice and job applications.
\\item Implemented REST APIs for user login and job filtering using Node.js.
\\item Designed responsive UI screens in React and Tailwind CSS.

\\project{QuickQueue -- Real-Time Helpdesk Queue}{JavaScript, Express, WebSockets}{\\href{https://github.com/rahulverma-dev/quickqueue}{GitHub} | \\href{https://quickqueue.rahulverma.dev}{Live Demo}}
\\item Created a live ticket queue system for college lab assistants.
\\item Added real-time status updates so students can see wait times.
\\item Stored ticket history in SQL database for weekly reporting.`,

  'resume.cls': `% SkillFlow Clean ATS Resume Class
\\NeedsTeXFormat{LaTeX2e}
\\ProvidesClass{resume}[2026/01/15 v1.2 ATS-Friendly Single Column]
\\LoadClass[10pt,a4paper]{article}

% Margins: 14mm top/bottom, 16mm left/right
% Single-column layout for 99.2% ATS parse accuracy
% Fonts: Inter / Computer Modern Sans`,

  'links.bib': `@online{github,
  author = {Rahul Verma},
  title  = {GitHub Repositories},
  url    = {https://github.com/rahulverma-dev}
}

@online{linkedin,
  author = {Rahul Verma},
  title  = {LinkedIn Profile},
  url    = {https://linkedin.com/in/rahulverma-cse}
}

@online{portfolio,
  author = {Rahul Verma},
  title  = {Personal Portfolio},
  url    = {https://rahulverma.dev}
}`,
};

export const IMPROVED_PROJECTS_TEX = `\\project{CampusFlow -- Student Placement Tracker}{React, Node.js, PostgreSQL}{\\href{https://github.com/rahulverma-dev/campusflow}{GitHub} | \\href{https://campusflow.rahulverma.dev}{Live Demo}}
\\item Engineered a placement tracking portal adopted by 320+ CSE students, cutting application tracking time by 45%.
\\item Built 12 paginated REST API endpoints in Node.js with indexed PostgreSQL queries, holding p95 latency under 38ms.
\\item Implemented responsive React and Tailwind CSS views achieving a 97 Lighthouse accessibility score.

\\project{QuickQueue -- Real-Time Helpdesk Queue}{JavaScript, Express, WebSockets}{\\href{https://github.com/rahulverma-dev/quickqueue}{GitHub} | \\href{https://quickqueue.rahulverma.dev}{Live Demo}}
\\item Architected a WebSocket ticket queue handling 150+ concurrent lab requests with zero dropped events.
\\item Reduced average student lab wait time by 32% through live queue position broadcasts and automated SLA alerts.
\\item Modeled normalized SQL reporting tables to export weekly resolution metrics in under 200ms.`;

export const NEW_PROJECT_SNIPPET = `
\\project{DevPulse -- GitHub PR & CI Monitor}{React, Python, FastAPI, GitHub API}{\\href{https://github.com/rahulverma-dev/devpulse}{GitHub} | \\href{https://devpulse.rahulverma.dev}{Live Demo}}
\\item Built a real-time pull request dashboard aggregating webhook events across 15+ repositories.
\\item Reduced code-review turnaround time by 28% with automated stale-PR Slack and email digests.
\\item Implemented token-bucket rate limiting in FastAPI, sustaining 500 requests/min without throttling.`;

export const AI_ONBOARDING_SECTIONS = {
  header: {
    label: 'Header with links',
    description: 'Rahul Verma, Dehradun, GitHub, LinkedIn, Portfolio',
  },
  summary: {
    label: 'Summary',
    description: 'Tailored for Software Developer roles with React, Node.js, and DSA focus',
  },
  education: {
    label: 'Education',
    description: 'B.Tech CSE at Graphic Era University, Dehradun (CGPA 8.4)',
  },
  skills: {
    label: 'Skills',
    description: 'Grouped into Languages, Frameworks & Web, Tools & Core',
  },
  projects: {
    label: 'Projects',
    description: 'Inserts CampusFlow and QuickQueue with live demo and GitHub links',
  },
  experience: {
    label: 'Experience and Training',
    description: 'SkillFlow Learning JobReady Cohort (Day 18/30)',
  },
  certifications: {
    label: 'Certifications',
    description: 'Meta Front-End Developer & HackerRank Problem Solving',
  },
};

export const INITIAL_APPLIED_JOBS = {
  'job-3': {
    appliedAt: 'Dec 01, 2026 at 4:15 PM',
    note: 'Interested in Node.js and PostgreSQL backend internship.',
    status: 'Shortlisted',
    stageIndex: 1,
    resumeName: 'ATS_Resume.pdf',
    nextAction: 'Online Assessment slot opens Dec 08, 2026 (60 mins)',
    viewedByRecruiter: true,
    viewedAt: 'Dec 02, 2026 at 11:20 AM',
    timeline: [
      { stage: 'Applied', status: 'completed', date: 'Dec 01, 4:15 PM', detail: 'Application & ATS_Resume.pdf submitted' },
      { stage: 'Shortlisted', status: 'active', date: 'Dec 02, 11:20 AM', detail: 'Profile shortlisted by Lattice Cloud hiring panel' },
      { stage: 'Online Assessment', status: 'upcoming', date: 'Scheduled Dec 08', detail: 'Node.js & SQL timed coding round' },
      { stage: 'Technical Interview', status: 'upcoming', date: 'Pending', detail: '45-min live system & API discussion' },
      { stage: 'Offer', status: 'upcoming', date: 'Pending', detail: 'Final offer confirmation' },
    ],
  },
  'job-9': {
    appliedAt: 'Dec 02, 2026 at 6:40 PM',
    note: 'Available for remote product engineering internship.',
    status: 'Online Assessment',
    stageIndex: 2,
    resumeName: 'ATS_Resume.pdf',
    nextAction: 'Complete frontend take-home & OA link before Dec 09, 2026',
    viewedByRecruiter: true,
    viewedAt: 'Dec 03, 2026 at 9:45 AM',
    timeline: [
      { stage: 'Applied', status: 'completed', date: 'Dec 02, 6:40 PM', detail: 'Application & ATS_Resume.pdf submitted' },
      { stage: 'Shortlisted', status: 'completed', date: 'Dec 03, 9:45 AM', detail: 'Passed skill & resume screening' },
      { stage: 'Online Assessment', status: 'active', date: 'Dec 04, 10:00 AM', detail: 'Assessment active — submit before Dec 09' },
      { stage: 'Technical Interview', status: 'upcoming', date: 'Pending', detail: 'React & API architecture interview' },
      { stage: 'Offer', status: 'upcoming', date: 'Pending', detail: 'Final offer confirmation' },
    ],
  },
};

export const INITIAL_CONVERSATIONS = [
  {
    id: 'job-alerts',
    name: 'Job Alerts',
    subtitle: 'Matched openings for Software Developer',
    avatarInitials: 'JA',
    avatarBg: '#057642',
    unread: 2,
    lastTime: '9:30 AM',
    messages: [
      {
        id: 'm2',
        sender: 'them',
        type: 'text',
        text: '2 new openings match at least 75% of your resume skills today.',
        time: '9:28 AM',
      },
      {
        id: 'm3',
        sender: 'them',
        type: 'job_card',
        jobId: 'job-1',
        title: 'Software Developer Intern',
        company: 'Anvaya Technologies',
        companyInitials: 'AT',
        companyColor: '#0A66C2',
        location: 'Bengaluru (Hybrid)',
        matchPercent: 88,
        time: '9:30 AM',
      },
      {
        id: 'm4',
        sender: 'them',
        type: 'job_card',
        jobId: 'job-6',
        title: 'Full Stack Developer Intern',
        company: 'Bluecart Commerce',
        companyInitials: 'BC',
        companyColor: '#1D4ED8',
        location: 'Noida (On-site)',
        matchPercent: 100,
        time: '9:30 AM',
      },
    ],
  },
  {
    id: 'skillflow-support',
    name: 'SkillFlow Support',
    subtitle: 'Cohort Operations & Mentors',
    avatarInitials: 'SF',
    avatarBg: '#0A66C2',
    unread: 0,
    lastTime: 'Yesterday',
    messages: [
      {
        id: 'm5',
        sender: 'them',
        text: 'Welcome to Week 3, Rahul. Remember to submit your updated LaTeX resume before Saturday live teardown.',
        time: 'Yesterday',
      },
      {
        id: 'm6',
        sender: 'me',
        text: 'Got it, I will recompile and upload my updated project metrics tonight.',
        time: 'Yesterday',
      },
    ],
  },
];

export const INITIAL_NOTIFICATIONS = [
  {
    id: 'n1',
    title: 'Anvaya Technologies matched your profile (88%)',
    detail: 'Software Developer Intern - Bengaluru (Hybrid)',
    time: '2h ago',
    unread: true,
    route: '/jobs',
    jobId: 'job-1',
  },
  {
    id: 'n2',
    title: 'Day 18 task reminder',
    detail: 'Quantify your 2 resume project bullets to boost ATS score.',
    time: '5h ago',
    unread: true,
    route: '/resume',
  },
  {
    id: 'n3',
    title: 'Mock interview slots opened',
    detail: '18 evening slots available for Week 3.',
    time: '1d ago',
    unread: false,
    route: '/practice',
  },
];

export const PRACTICE_ROLES = [
  {
    id: 'software-developer',
    title: 'Software Developer',
    subtitle: 'DSA, full-stack fundamentals, problem solving',
    topics: ['Arrays & Strings', 'Hash Maps', 'Trees & Graphs', 'System Basics', 'Behavioral'],
  },
  {
    id: 'web-developer',
    title: 'Web Developer',
    subtitle: 'DOM, React state, async JS, CSS architecture',
    topics: ['JavaScript Async', 'React Rendering', 'Web APIs', 'Performance', 'Behavioral'],
  },
  {
    id: 'data-analyst',
    title: 'Data Analyst',
    subtitle: 'SQL joins, aggregations, Python pandas, metrics',
    topics: ['SQL Queries', 'Data Cleaning', 'Statistics', 'KPI Design', 'Behavioral'],
  },
  {
    id: 'qa-engineer',
    title: 'QA Engineer',
    subtitle: 'Test cases, edge cases, API validation, automation',
    topics: ['Test Design', 'API Testing', 'Bug Triage', 'Automation', 'Behavioral'],
  },
  {
    id: 'backend-developer',
    title: 'Backend Developer',
    subtitle: 'APIs, caching, SQL indexing, concurrency',
    topics: ['REST & Auth', 'Database Indexing', 'Caching', 'Algorithms', 'Behavioral'],
  },
  {
    id: 'business-analyst',
    title: 'Business Analyst',
    subtitle: 'Requirements, SQL basics, stakeholder metrics',
    topics: ['Root Cause', 'SQL Basics', 'User Stories', 'Prioritization', 'Behavioral'],
  },
];

export const CODING_QUESTIONS_BY_ROLE = {
  'software-developer': [
    {
      id: 'q1',
      title: '1. Longest Substring Without Repeating Characters',
      difficulty: 'Medium',
      statement:
        'Given a string s, find the length of the longest substring without repeating characters.',
      examples: [
        { input: 's = "abcabcbb"', output: '3', explanation: 'The answer is "abc", with the length of 3.' },
        { input: 's = "bbbbb"', output: '1', explanation: 'The answer is "b", with the length of 1.' },
      ],
      constraints: ['0 <= s.length <= 5 * 10^4', 's consists of English letters, digits, symbols and spaces.'],
      starterCode: {
        JavaScript: `function lengthOfLongestSubstring(s) {\n  const seen = new Map();\n  let left = 0, best = 0;\n  for (let right = 0; right < s.length; right++) {\n    if (seen.has(s[right]) && seen.get(s[right]) >= left) {\n      left = seen.get(s[right]) + 1;\n    }\n    seen.set(s[right], right);\n    best = Math.max(best, right - left + 1);\n  }\n  return best;\n}`,
        Python: `def length_of_longest_substring(s: str) -> int:\n    seen = {}\n    left = best = 0\n    for right, ch in enumerate(s):\n        if ch in seen and seen[ch] >= left:\n            left = seen[ch] + 1\n        seen[ch] = right\n        best = max(best, right - left + 1)\n    return best`,
        'C++': `int lengthOfLongestSubstring(string s) {\n    vector<int> last(256, -1);\n    int left = 0, best = 0;\n    for (int right = 0; right < s.size(); right++) {\n        if (last[s[right]] >= left) left = last[s[right]] + 1;\n        last[s[right]] = right;\n        best = max(best, right - left + 1);\n    }\n    return best;\n}`,
        Java: `public int lengthOfLongestSubstring(String s) {\n    int[] last = new int[256];\n    Arrays.fill(last, -1);\n    int left = 0, best = 0;\n    for (int r = 0; r < s.length(); r++) {\n        if (last[s.charAt(r)] >= left) left = last[s.charAt(r)] + 1;\n        last[s.charAt(r)] = r;\n        best = Math.max(best, r - left + 1);\n    }\n    return best;\n}`,
      },
      testCases: [
        { name: 'Case 1: "abcabcbb"', expected: '3', actual: '3', passed: true, runtime: '4 ms' },
        { name: 'Case 2: "bbbbb"', expected: '1', actual: '1', passed: true, runtime: '3 ms' },
        { name: 'Case 3: "pwwkew"', expected: '3', actual: '3', passed: true, runtime: '5 ms' },
      ],
    },
    {
      id: 'q2',
      title: '2. Two Sum',
      difficulty: 'Easy',
      statement:
        'Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target. You may assume that each input has exactly one solution.',
      examples: [
        { input: 'nums = [2, 7, 11, 15], target = 9', output: '[0, 1]', explanation: 'nums[0] + nums[1] == 9.' },
        { input: 'nums = [3, 2, 4], target = 6', output: '[1, 2]', explanation: 'nums[1] + nums[2] == 6.' },
      ],
      constraints: ['2 <= nums.length <= 10^4', '-10^9 <= nums[i] <= 10^9'],
      starterCode: {
        JavaScript: `function twoSum(nums, target) {\n  const map = new Map();\n  for (let i = 0; i < nums.length; i++) {\n    const diff = target - nums[i];\n    if (map.has(diff)) return [map.get(diff), i];\n    map.set(nums[i], i);\n  }\n  return [];\n}`,
        Python: `def two_sum(nums, target):\n    seen = {}\n    for i, num in enumerate(nums):\n        if target - num in seen:\n            return [seen[target - num], i]\n        seen[num] = i\n    return []`,
        'C++': `vector<int> twoSum(vector<int>& nums, int target) {\n    unordered_map<int, int> seen;\n    for (int i = 0; i < nums.size(); i++) {\n        int diff = target - nums[i];\n        if (seen.count(diff)) return {seen[diff], i};\n        seen[nums[i]] = i;\n    }\n    return {};\n}`,
        Java: `public int[] twoSum(int[] nums, int target) {\n    Map<Integer, Integer> map = new HashMap<>();\n    for (int i = 0; i < nums.length; i++) {\n        int diff = target - nums[i];\n        if (map.containsKey(diff)) return new int[]{map.get(diff), i};\n        map.put(nums[i], i);\n    }\n    return new int[]{};\n}`,
      },
      testCases: [
        { name: 'Case 1: [2,7,11,15], 9', expected: '[0, 1]', actual: '[0, 1]', passed: true, runtime: '2 ms' },
        { name: 'Case 2: [3,2,4], 6', expected: '[1, 2]', actual: '[1, 2]', passed: true, runtime: '2 ms' },
        { name: 'Case 3: [3,3], 6', expected: '[0, 1]', actual: '[0, 1]', passed: true, runtime: '2 ms' },
      ],
    },
    {
      id: 'q3',
      title: '3. Merge Intervals',
      difficulty: 'Medium',
      statement:
        'Given an array of intervals where intervals[i] = [start_i, end_i], merge all overlapping intervals and return an array of the non-overlapping intervals.',
      examples: [
        { input: 'intervals = [[1,3],[2,6],[8,10],[15,18]]', output: '[[1,6],[8,10],[15,18]]', explanation: 'Intervals [1,3] and [2,6] overlap and merge into [1,6].' },
      ],
      constraints: ['1 <= intervals.length <= 10^4', 'intervals[i].length == 2'],
      starterCode: {
        JavaScript: `function merge(intervals) {\n  intervals.sort((a, b) => a[0] - b[0]);\n  const res = [intervals[0]];\n  for (let i = 1; i < intervals.length; i++) {\n    const last = res[res.length - 1];\n    if (intervals[i][0] <= last[1]) {\n      last[1] = Math.max(last[1], intervals[i][1]);\n    } else {\n      res.push(intervals[i]);\n    }\n  }\n  return res;\n}`,
        Python: `def merge(intervals):\n    intervals.sort(key=lambda x: x[0])\n    res = [intervals[0]]\n    for start, end in intervals[1:]:\n        if start <= res[-1][1]:\n            res[-1][1] = max(res[-1][1], end)\n        else:\n            res.append([start, end])\n    return res`,
        'C++': `vector<vector<int>> merge(vector<vector<int>>& intervals) {\n    sort(intervals.begin(), intervals.end());\n    vector<vector<int>> res = {intervals[0]};\n    for (int i = 1; i < intervals.size(); i++) {\n        if (intervals[i][0] <= res.back()[1]) res.back()[1] = max(res.back()[1], intervals[i][1]);\n        else res.push_back(intervals[i]);\n    }\n    return res;\n}`,
        Java: `public int[][] merge(int[][] intervals) {\n    Arrays.sort(intervals, (a, b) -> a[0] - b[0]);\n    List<int[]> res = new ArrayList<>();\n    res.add(intervals[0]);\n    for (int i = 1; i < intervals.length; i++) {\n        int[] last = res.get(res.size() - 1);\n        if (intervals[i][0] <= last[1]) last[1] = Math.max(last[1], intervals[i][1]);\n        else res.add(intervals[i]);\n    }\n    return res.toArray(new int[res.size()][]);\n}`,
      },
      testCases: [
        { name: 'Case 1: [[1,3],[2,6],[8,10],[15,18]]', expected: '[[1,6],[8,10],[15,18]]', actual: '[[1,6],[8,10],[15,18]]', passed: true, runtime: '6 ms' },
        { name: 'Case 2: [[1,4],[4,5]]', expected: '[[1,5]]', actual: '[[1,5]]', passed: true, runtime: '4 ms' },
        { name: 'Case 3: [[1,4],[0,4]]', expected: '[[0,4]]', actual: '[[0,4]]', passed: false, runtime: '5 ms' },
      ],
    },
  ],
};

export const INTERVIEW_QUESTIONS_BY_ROLE = {
  'software-developer': [
    {
      id: 'iq1',
      type: 'Technical',
      question: 'Walk me through your CampusFlow project. What was the hardest technical bottleneck and how did you measure the fix?',
      hint: 'Mention architecture, specific bottleneck (e.g., query latency or state re-renders), and the before/after metric.',
    },
    {
      id: 'iq2',
      type: 'Technical',
      question: 'Explain the difference between a HashMap and a Balanced BST. When would you choose one over the other?',
      hint: 'Compare O(1) average lookup vs O(log n) ordered traversal and range queries.',
    },
    {
      id: 'iq3',
      type: 'Technical',
      question: 'What happens when you type a URL in the browser and hit Enter? Cover DNS, TCP/TLS, and HTTP.',
      hint: 'Keep it structured in 4-5 clear steps from DNS lookup to DOM rendering.',
    },
    {
      id: 'iq4',
      type: 'HR',
      question: 'Tell me about a time you received critical feedback on your code or project. How did you respond?',
      hint: 'Use the STAR format: Situation, Task, Action, Result.',
    },
    {
      id: 'iq5',
      type: 'HR',
      question: 'Why do you want to start your career as a Software Developer in a fast-paced product team?',
      hint: 'Connect your 3rd-year projects and ownership mindset to shipping real user features.',
    },
  ],
};

export const PRACTICE_TRACKS = [
  {
    id: 'coding',
    title: 'Coding & Technical Interview',
    subtitle: 'DSA patterns, sliding window, intervals, plus structured follow-up round',
    aiRecommended: true,
    aiReason: 'High priority for Software Developer & Full Stack placement drives',
    questionCount: '3 coding + 5 interview prompts',
  },
  {
    id: 'aptitude',
    title: 'Quantitative Aptitude',
    subtitle: 'Quantitative reasoning, probability, time & work, logical series',
    aiRecommended: true,
    aiReason: 'Core screening round for campus & partner company OAs',
    questionCount: '5 timed MCQs',
  },
  {
    id: 'cs',
    title: 'CS Fundamentals',
    subtitle: 'Operating Systems, DBMS & SQL indexing, Computer Networks, OOP',
    aiRecommended: false,
    aiReason: 'Essential theory concepts tested in technical interviews',
    questionCount: '5 timed MCQs',
  },
];

export const APTITUDE_QUESTIONS = [
  {
    id: 'apt-1',
    topic: 'Time & Work',
    aiReason: 'Frequently tested in campus OA screening',
    question: 'A and B can complete a backend module in 12 days and 18 days respectively. If they work together for 4 days, what fraction of the module remains?',
    options: ['4/9', '5/9', '1/3', '2/5'],
    correctIndex: 0,
    explanation: 'Combined 1-day work = 1/12 + 1/18 = 5/36. In 4 days they finish 20/36 = 5/9, so 4/9 remains.',
  },
  {
    id: 'apt-2',
    topic: 'Probability',
    aiReason: 'Core quantitative reasoning problem',
    question: 'Two fair dice are thrown simultaneously. What is the probability that the sum of the numbers is a prime number?',
    options: ['5/12', '7/12', '1/2', '13/36'],
    correctIndex: 0,
    explanation: 'Prime sums (2,3,5,7,11) occur in 1 + 2 + 4 + 6 + 2 = 15 out of 36 outcomes = 15/36 = 5/12.',
  },
  {
    id: 'apt-3',
    topic: 'Percentages & Profit',
    aiReason: 'Analytical screening problem',
    question: 'A SaaS subscription price is increased by 25% and later discounted by 20%. What is the net percentage change?',
    options: ['0% change', '5% increase', '5% decrease', '2% decrease'],
    correctIndex: 0,
    explanation: '100 * 1.25 = 125; 125 * 0.80 = 100. Net change is 0%.',
  },
  {
    id: 'apt-4',
    topic: 'Speed & Distance',
    aiReason: 'Timed calculation benchmark',
    question: 'A train 180 meters long passes a pole in 9 seconds. What is its speed in km/hr?',
    options: ['64 km/hr', '72 km/hr', '80 km/hr', '54 km/hr'],
    correctIndex: 1,
    explanation: 'Speed = 180 / 9 = 20 m/s. In km/hr: 20 * (18/5) = 72 km/hr.',
  },
  {
    id: 'apt-5',
    topic: 'Logical Series',
    aiReason: 'Pattern recognition speed',
    question: 'Find the next number in the series: 3, 8, 18, 38, 78, ?',
    options: ['148', '156', '158', '160'],
    correctIndex: 2,
    explanation: 'Each term is (previous * 2) + 2: 78 * 2 + 2 = 158.',
  },
];

export const CS_FUNDAMENTAL_QUESTIONS = [
  {
    id: 'cs-1',
    topic: 'DBMS & Indexing',
    aiReason: 'Core SQL & database internals topic',
    question: 'Which data structure is most commonly used by PostgreSQL and MySQL (InnoDB) for default B-Tree indexes?',
    options: ['Hash Table', 'B+ Tree', 'Red-Black Tree', 'Trie'],
    correctIndex: 1,
    explanation: 'B+ Trees store all values in leaf nodes linked sequentially, making both exact lookups and range queries fast.',
  },
  {
    id: 'cs-2',
    topic: 'Operating Systems',
    aiReason: 'Standard SDE technical round question',
    question: 'Which of the following is NOT one of the four Coffman conditions required for a deadlock to occur?',
    options: ['Mutual Exclusion', 'Hold and Wait', 'Preemption', 'Circular Wait'],
    correctIndex: 2,
    explanation: 'Deadlock requires No Preemption (resources cannot be forcibly taken away), not Preemption.',
  },
  {
    id: 'cs-3',
    topic: 'Computer Networks',
    aiReason: 'Backend & REST API fundamentals',
    question: 'Which HTTP status code indicates that a request succeeded and a new resource was created on the server?',
    options: ['200 OK', '201 Created', '204 No Content', '304 Not Modified'],
    correctIndex: 1,
    explanation: '201 Created is returned when a POST or PUT request creates a new resource.',
  },
  {
    id: 'cs-4',
    topic: 'OOP & Design',
    aiReason: 'Fresher technical interview staple',
    question: 'What is the main difference between method overloading and method overriding?',
    options: [
      'Overloading is runtime polymorphism; overriding is compile-time',
      'Overloading uses same name with different parameters; overriding redefines a parent method in a subclass',
      'Overriding can only be done with static methods',
      'There is no difference in Java or C++',
    ],
    correctIndex: 1,
    explanation: 'Overloading is compile-time (different signatures in same scope); overriding is runtime (subclass redefines parent method).',
  },
  {
    id: 'cs-5',
    topic: 'Data Structures',
    aiReason: 'Complexity analysis check',
    question: 'What is the worst-case time complexity of searching for an element in a balanced Binary Search Tree (such as an AVL tree)?',
    options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
    correctIndex: 1,
    explanation: 'A balanced BST maintains height O(log n), so search takes O(log n) even in the worst case.',
  },
];

export const INITIAL_PRACTICE_HISTORY = [
  {
    id: 'att-1',
    date: 'Nov 20, 2026',
    role: 'Software Developer',
    duration: 30,
    difficulty: 'Easy',
    score: 56,
    codingScore: 60,
    interviewScore: 52,
    radar: [
      { topic: 'Arrays & Strings', score: 68 },
      { topic: 'Hash Maps', score: 62 },
      { topic: 'Trees & Graphs', score: 42 },
      { topic: 'System Basics', score: 50 },
      { topic: 'Behavioral', score: 58 },
    ],
  },
  {
    id: 'att-2',
    date: 'Nov 27, 2026',
    role: 'Software Developer',
    duration: 45,
    difficulty: 'Medium',
    score: 64,
    codingScore: 68,
    interviewScore: 60,
    radar: [
      { topic: 'Arrays & Strings', score: 74 },
      { topic: 'Hash Maps', score: 70 },
      { topic: 'Trees & Graphs', score: 52 },
      { topic: 'System Basics', score: 58 },
      { topic: 'Behavioral', score: 66 },
    ],
  },
  {
    id: 'att-3',
    date: 'Dec 01, 2026',
    role: 'Web Developer',
    duration: 30,
    difficulty: 'Medium',
    score: 71,
    codingScore: 76,
    interviewScore: 66,
    radar: [
      { topic: 'Arrays & Strings', score: 78 },
      { topic: 'Hash Maps', score: 75 },
      { topic: 'Trees & Graphs', score: 58 },
      { topic: 'System Basics', score: 68 },
      { topic: 'Behavioral', score: 74 },
    ],
  },
];
