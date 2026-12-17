/**
 * Canonical subscription plans & entitlements for JobReady (INR 150 / 300 / 400 per month).
 */

export const PLAN_CATALOG = {
  free: {
    id: 'free',
    name: 'Free Starter',
    priceInr: 0,
    periodLabel: 'free',
    tagline: 'Try resume builder, ATS score check & career preview',
    badge: 'Free',
    bestValue: false,
    resumeMonthlyLimit: 2,
    jobApplyMonthlyLimit: 2,
    features: [
      '2 free ATS resume generations',
      'Basic ATS score detection',
      'Dream-role preview & 10-MCQ quick test',
    ],
    entitlements: {
      atsScoreDetection: true,
      resumeGuide: true,
      dreamRoleWeakPoints: true,
      weakPointPractice: false,
      weeklyReport: false,
      newDemandsAndRoles: false,
      testBasedWeeklyReport: false,
      studyGuide: false,
      bestProgramSuggestion: false,
      aiAssistant: false,
    },
  },
  starter_150: {
    id: 'starter_150',
    name: 'Starter Plan',
    priceInr: 150,
    periodLabel: 'month',
    tagline: 'ATS resumes, resume making guide & dream-role weak points',
    badge: 'Starter',
    bestValue: false,
    resumeMonthlyLimit: 10,
    jobApplyMonthlyLimit: 5,
    features: [
      '10 resumes per month with AI optimization',
      'Good ATS score detection & 100-point breakdown',
      'Step-by-step How to Make a Resume guide',
      'Dream-role weak point analysis for your target job',
    ],
    entitlements: {
      atsScoreDetection: true,
      resumeGuide: true,
      dreamRoleWeakPoints: true,
      weakPointPractice: false,
      weeklyReport: false,
      newDemandsAndRoles: false,
      testBasedWeeklyReport: false,
      studyGuide: false,
      bestProgramSuggestion: false,
      aiAssistant: false,
    },
  },
  growth_300: {
    id: 'growth_300',
    name: 'Growth Plan',
    priceInr: 300,
    periodLabel: 'month',
    tagline: 'Practice weak points, weekly reports & new job role demand updates',
    badge: 'Popular',
    bestValue: false,
    resumeMonthlyLimit: 30,
    jobApplyMonthlyLimit: 10,
    features: [
      '30 resumes per month with ATS optimization',
      'All ₹150 features (ATS detection, guide & weak points)',
      'Targeted practice drills for your weak points',
      'Weekly progress report & 4-week goal tracker',
      'Platform access: new industry demands & regular job role updates',
    ],
    entitlements: {
      atsScoreDetection: true,
      resumeGuide: true,
      dreamRoleWeakPoints: true,
      weakPointPractice: true,
      weeklyReport: true,
      newDemandsAndRoles: true,
      testBasedWeeklyReport: false,
      studyGuide: false,
      bestProgramSuggestion: false,
      aiAssistant: false,
    },
  },
  pro_400: {
    id: 'pro_400',
    name: 'JobReady Pro',
    priceInr: 400,
    periodLabel: 'month',
    tagline: 'Unlimited resumes, test study guide, 25 jobs/internships & AI assistant',
    badge: 'Best Value',
    bestValue: true,
    resumeMonthlyLimit: null,
    jobApplyMonthlyLimit: 25,
    features: [
      'Unlimited resume making & JD-tailored versions',
      'Weekly report from your test + study guide on what to study',
      'Chance to apply to 25 jobs & internships per month',
      'Suggest best program tailored to your weak points & goals',
      'Personal AI Assistant to make you real job-ready',
      'New industry demands & regular job role updates',
    ],
    entitlements: {
      atsScoreDetection: true,
      resumeGuide: true,
      dreamRoleWeakPoints: true,
      weakPointPractice: true,
      weeklyReport: true,
      newDemandsAndRoles: true,
      testBasedWeeklyReport: true,
      studyGuide: true,
      bestProgramSuggestion: true,
      aiAssistant: true,
    },
  },
};

export const PAID_PLAN_LIST = [
  PLAN_CATALOG.starter_150,
  PLAN_CATALOG.growth_300,
  PLAN_CATALOG.pro_400,
];

export function resolveEffectivePlanId(user) {
  if (!user) return 'free';
  if (user.role === 'admin' || user.role === 'super_admin') return 'pro_400';

  const rawPlan = String(user.subscription_plan || '').trim();
  const status = String(user.subscription_status || '').trim();
  const expiresAt = user.subscription_expires_at ? new Date(user.subscription_expires_at).getTime() : null;
  const notExpired = !expiresAt || expiresAt > Date.now();

  if (PLAN_CATALOG[rawPlan] && rawPlan !== 'free' && status === 'active' && notExpired) {
    return rawPlan;
  }

  // Backward compatibility: students onboarded via paid admin program slot get full Pro entitlements
  if (user.linked_onboarding_id) {
    return 'pro_400';
  }

  return 'free';
}

export function getPlanForUser(user) {
  const planId = resolveEffectivePlanId(user);
  return PLAN_CATALOG[planId] || PLAN_CATALOG.free;
}

export const INDUSTRY_DEMAND_UPDATES = [
  {
    id: 'dem-ai-backend',
    role: 'Full Stack / AI Product Engineer',
    demandTag: 'High Demand • +38% openings',
    trendSummary: 'Startups & product teams now expect REST APIs + LLM tool integration + PostgreSQL indexing.',
    mustHaveSkills: ['TypeScript', 'React', 'Node.js', 'PostgreSQL', 'Prompt / LLM APIs'],
    avgFresherRange: 'INR 6.0 – 12.0 LPA',
    updatedLabel: 'Updated this week',
  },
  {
    id: 'dem-data-analytics',
    role: 'Data & Business Analyst',
    demandTag: 'Growing • Regular Hiring',
    trendSummary: 'SQL window functions, Python pandas automation, and Power BI / Tableau storytelling are top screening filters.',
    mustHaveSkills: ['SQL', 'Python', 'Excel', 'Power BI', 'Statistics'],
    avgFresherRange: 'INR 4.5 – 8.5 LPA',
    updatedLabel: 'Updated this week',
  },
  {
    id: 'dem-cloud-devops',
    role: 'Cloud & Backend Trainee',
    demandTag: 'Emerging Demand',
    trendSummary: 'Docker basics, CI/CD pipelines, Linux debugging, and cloud deployments differentiate fresher resumes.',
    mustHaveSkills: ['Linux', 'Docker', 'GitHub Actions', 'AWS / Cloud Basics', 'Python / Go'],
    avgFresherRange: 'INR 5.0 – 9.0 LPA',
    updatedLabel: 'Updated 3 days ago',
  },
  {
    id: 'dem-qa-automation',
    role: 'SDET / QA Automation Intern',
    demandTag: 'Regular Internships',
    trendSummary: 'Playwright/Selenium test suites, API testing with Postman, and clean bug reports open fast internship paths.',
    mustHaveSkills: ['JavaScript / Java', 'Playwright / Selenium', 'REST API Testing', 'SQL'],
    avgFresherRange: 'INR 18k – 35k / mo stipend',
    updatedLabel: 'Updated this week',
  },
];
