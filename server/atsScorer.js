/**
 * Deterministic ATS Resume Analyzer
 * Evaluates a structured GeneratedResumeJSON against the student's intake data
 * and target role / job description across 5 weighted dimensions (total /100).
 */

const ACTION_VERBS = new Set([
  'accelerated', 'achieved', 'architected', 'automated', 'built', 'configured',
  'consolidated', 'created', 'cut', 'decreased', 'delivered', 'deployed',
  'designed', 'developed', 'devised', 'diagnosed', 'doubled', 'engineered',
  'enhanced', 'established', 'executed', 'expanded', 'expedited', 'facilitated',
  'formulated', 'generated', 'implemented', 'improved', 'increased', 'indexed',
  'initiated', 'integrated', 'launched', 'led', 'maintained', 'migrated',
  'modeled', 'modernized', 'monitored', 'optimized', 'orchestrated', 'organized',
  'outperformed', 'parsed', 'pioneered', 'planned', 'produced', 'programmed',
  'published', 'rebuilt', 'redesigned', 'reduced', 'refactored', 'resolved',
  'restructured', 'revamped', 'scaled', 'secured', 'shipped', 'simplified',
  'solved', 'spearheaded', 'standardized', 'streamlined', 'strengthened',
  'structured', 'supervised', 'tested', 'tracked', 'trained', 'transformed',
  'trimmed', 'unified', 'upgraded', 'validated', 'wrote',
]);

const WEAK_OPENERS = [
  /^worked on\b/i,
  /^responsible for\b/i,
  /^helped (with|in|to)\b/i,
  /^assisted (with|in)\b/i,
  /^did\b/i,
  /^made\b/i,
  /^tasked with\b/i,
  /^participated in\b/i,
];

const STANDARD_HEADINGS = new Set([
  'summary',
  'education',
  'skills',
  'projects',
  'experience',
  'certifications',
]);

const ROLE_KEYWORDS = {
  software: ['javascript', 'typescript', 'python', 'java', 'c++', 'sql', 'git', 'rest api', 'data structures', 'algorithms', 'testing', 'debugging', 'system design', 'agile'],
  frontend: ['react', 'javascript', 'typescript', 'html', 'css', 'tailwind', 'responsive', 'accessibility', 'state management', 'rest api', 'git', 'performance'],
  backend: ['node.js', 'python', 'java', 'sql', 'postgresql', 'mongodb', 'rest api', 'microservices', 'redis', 'docker', 'authentication', 'caching', 'git'],
  fullstack: ['react', 'node.js', 'javascript', 'typescript', 'sql', 'postgresql', 'rest api', 'git', 'docker', 'tailwind', 'authentication', 'testing'],
  data: ['python', 'sql', 'excel', 'tableau', 'power bi', 'pandas', 'numpy', 'statistics', 'visualization', 'etl', 'data cleaning', 'reporting'],
  ml: ['python', 'machine learning', 'scikit-learn', 'pytorch', 'tensorflow', 'pandas', 'numpy', 'sql', 'evaluation', 'deep learning', 'nlp'],
  qa: ['testing', 'automation', 'playwright', 'cypress', 'selenium', 'javascript', 'python', 'rest api', 'regression', 'bug tracking', 'ci/cd'],
  devops: ['docker', 'kubernetes', 'linux', 'ci/cd', 'github actions', 'aws', 'terraform', 'monitoring', 'bash', 'networking'],
};

const STOP_WORDS = new Set([
  'about', 'above', 'across', 'after', 'again', 'against', 'all', 'also', 'always',
  'among', 'and', 'any', 'are', 'around', 'as', 'at', 'be', 'because', 'been',
  'before', 'being', 'below', 'between', 'both', 'build', 'building', 'but', 'by',
  'can', 'candidate', 'candidates', 'company', 'could', 'day', 'degree', 'demonstrated',
  'description', 'develop', 'developing', 'development', 'does', 'during', 'each',
  'education', 'engineer', 'engineering', 'ensure', 'environment', 'equal', 'etc',
  'excellent', 'experience', 'experienced', 'fast', 'following', 'for', 'from',
  'full', 'good', 'great', 'hands', 'have', 'having', 'help', 'high', 'ideal',
  'in', 'include', 'including', 'into', 'is', 'it', 'its', 'job', 'join', 'just',
  'key', 'knowledge', 'level', 'like', 'looking', 'make', 'more', 'most', 'must',
  'need', 'new', 'not', 'of', 'on', 'one', 'only', 'open', 'opportunity', 'or',
  'other', 'our', 'out', 'over', 'part', 'passion', 'people', 'plus', 'position',
  'preferred', 'problem', 'product', 'projects', 'qualifications', 'real', 'related',
  'requirements', 'responsibilities', 'role', 'roles', 'seeking', 'should', 'skills',
  'software', 'solutions', 'some', 'strong', 'student', 'students', 'such', 'support',
  'team', 'teams', 'technical', 'technology', 'than', 'that', 'the', 'their', 'them',
  'then', 'there', 'these', 'they', 'this', 'those', 'through', 'time', 'to', 'tools',
  'understanding', 'until', 'up', 'use', 'used', 'using', 'various', 'very', 'want',
  'we', 'well', 'what', 'when', 'where', 'which', 'while', 'who', 'will', 'with',
  'within', 'work', 'working', 'world', 'would', 'year', 'years', 'you', 'your',
]);

function normalizeText(text) {
  return String(text || '').toLowerCase();
}

function collectResumeText(resume) {
  const parts = [
    resume.summary || '',
    ...(resume.skillsGrouped || []).flatMap((g) => [g.category, ...(g.items || [])]),
    ...(resume.education || []).flatMap((e) => [e.degree, e.college, e.year, e.cgpa]),
    ...(resume.projects || []).flatMap((p) => [p.title, p.techStack, ...(p.bullets || [])]),
    ...(resume.experience || []).flatMap((ex) => [ex.company, ex.role, ex.duration, ...(ex.bullets || [])]),
    ...(resume.certifications || []),
    ...(resume.achievements || []),
    ...(resume.extracurricular || []),
  ];
  return parts.filter(Boolean).join(' ');
}

function extractTargetKeywords(targetRole = '', jobDescription = '', userSkills = []) {
  const roleLower = normalizeText(targetRole);
  const jdLower = normalizeText(jobDescription);
  const keywords = new Map(); // lower -> display label

  const addKw = (raw) => {
    const clean = String(raw || '').trim();
    if (clean.length < 2) return;
    const key = clean.toLowerCase();
    if (!keywords.has(key)) keywords.set(key, clean);
  };

  // 1. User's technical skills are baseline target keywords
  for (const skill of userSkills) {
    addKw(skill);
  }

  // 2. Role dictionary keywords (only add broad role terms if no detailed JD was pasted)
  const hasDetailedJd = jdLower.trim().length >= 30;
  if (!hasDetailedJd) {
    if (roleLower.includes('front')) ROLE_KEYWORDS.frontend.slice(0, 8).forEach(addKw);
    else if (roleLower.includes('back')) ROLE_KEYWORDS.backend.slice(0, 8).forEach(addKw);
    else if (roleLower.includes('full')) ROLE_KEYWORDS.fullstack.slice(0, 8).forEach(addKw);
    else if (roleLower.includes('data') || roleLower.includes('analy')) ROLE_KEYWORDS.data.slice(0, 8).forEach(addKw);
    else if (roleLower.includes('ml') || roleLower.includes('machine') || roleLower.includes('ai')) ROLE_KEYWORDS.ml.slice(0, 8).forEach(addKw);
    else if (roleLower.includes('qa') || roleLower.includes('test')) ROLE_KEYWORDS.qa.slice(0, 8).forEach(addKw);
    else if (roleLower.includes('devops') || roleLower.includes('cloud')) ROLE_KEYWORDS.devops.slice(0, 8).forEach(addKw);
    else ROLE_KEYWORDS.software.slice(0, 7).forEach(addKw);
  }

  // 3. Extract meaningful tech/domain tokens from Job Description if provided
  if (jdLower.trim()) {
    const knownPatterns = [
      'javascript', 'typescript', 'python', 'java', 'c++', 'c#', 'go', 'rust',
      'react', 'next.js', 'vue', 'angular', 'node.js', 'express', 'fastapi', 'django', 'spring boot',
      'sql', 'postgresql', 'mysql', 'mongodb', 'redis', 'graphql', 'rest api', 'rest apis',
      'docker', 'kubernetes', 'aws', 'azure', 'gcp', 'git', 'github', 'ci/cd', 'linux',
      'tailwind css', 'html', 'css', 'data structures', 'algorithms', 'system design',
      'unit testing', 'playwright', 'cypress', 'jest', 'agile', 'scrum', 'machine learning',
      'pandas', 'numpy', 'scikit-learn', 'tableau', 'power bi', 'excel', 'microservices',
    ];
    for (const pat of knownPatterns) {
      if (jdLower.includes(pat)) addKw(pat);
    }

    // Also pull capitalized/technical single tokens from JD if needed
    const rawWords = String(jobDescription).match(/\b[A-Za-z][A-Za-z0-9.+#/-]{2,}\b/g) || [];
    for (const w of rawWords) {
      const lw = w.toLowerCase();
      if (STOP_WORDS.has(lw)) continue;
      if (/^[A-Z]/.test(w) || /[+#.]/.test(w)) {
        addKw(w);
      }
      if (keywords.size >= 22) break;
    }
  }

  return Array.from(keywords.values()).slice(0, 20);
}

/**
 * Scores the resume and returns detailed breakdown + missing keywords + tips.
 */
export function scoreResume(resume, intake) {
  const resumeText = collectResumeText(resume);
  const resumeLower = normalizeText(resumeText);

  const personal = intake?.personal || {};
  const targetRole = intake?.target?.role || '';
  const jobDescription = intake?.target?.jobDescription || '';
  const userSkills = [
    ...(intake?.skills?.technical || []),
    ...(intake?.skills?.soft || []),
  ];

  // 1. Keyword Match (30 points)
  const targetKeywords = extractTargetKeywords(targetRole, jobDescription, userSkills);
  const matchedKeywords = [];
  const missingKeywords = [];

  for (const kw of targetKeywords) {
    const kwLower = kw.toLowerCase();
    // Handle common variations like "rest api" matching "rest apis" / "restful"
    const stem = kwLower.replace(/s$/, '');
    if (resumeLower.includes(kwLower) || (stem.length >= 4 && resumeLower.includes(stem))) {
      matchedKeywords.push(kw);
    } else {
      missingKeywords.push(kw);
    }
  }

  const matchRatio = targetKeywords.length > 0 ? matchedKeywords.length / targetKeywords.length : 0.85;
  const keywordScore = Math.min(30, Math.round(matchRatio * 34));

  // 2. Section Completeness (20 points)
  let completeness = 0;
  const hasContact = Boolean(personal.name && personal.email && personal.phone);
  if (hasContact) completeness += 4;
  if (personal.linkedin || personal.github || personal.portfolio) completeness += 2;
  else completeness += 1; // Don't heavily penalize freshers without all 3 links
  if ((resume.summary || '').trim().length >= 35) completeness += 4;
  if ((resume.education || []).length > 0) completeness += 3;
  if ((resume.skillsGrouped || []).some((g) => (g.items || []).length > 0)) completeness += 3;
  if ((resume.projects || []).length > 0) completeness += 3;
  if ((resume.experience || []).length > 0 || (resume.certifications || []).length > 0 || (resume.achievements || []).length > 0) {
    completeness += 1;
  }
  completeness = Math.min(20, completeness);

  // 3. Bullet Quality: Action Verbs + Metrics (25 points)
  const allBullets = [
    ...(resume.projects || []).flatMap((p) => p.bullets || []),
    ...(resume.experience || []).flatMap((e) => e.bullets || []),
  ].filter((b) => String(b).trim().length > 0);

  let bulletScore = 0;
  let strongVerbCount = 0;
  let metricCount = 0;
  let weakOpenerCount = 0;

  for (const bullet of allBullets) {
    const trimmed = bullet.trim();
    const firstWord = trimmed.split(/\s+/)[0]?.toLowerCase().replace(/[^a-z]/g, '') || '';
    if (ACTION_VERBS.has(firstWord)) strongVerbCount += 1;
    if (WEAK_OPENERS.some((rx) => rx.test(trimmed))) weakOpenerCount += 1;
    if (/\d+%|\d+\+|\b\d+\s*(ms|s|sec|users|students|requests|apis|endpoints|repos|hours|days|x)\b/i.test(trimmed) || /\b\d{2,}\b/.test(trimmed)) {
      metricCount += 1;
    }
  }

  if (allBullets.length > 0) {
    const verbRatio = strongVerbCount / allBullets.length;
    const metricRatio = Math.min(1, metricCount / Math.max(2, Math.ceil(allBullets.length * 0.45)));
    const penalty = weakOpenerCount * 2;
    bulletScore = Math.max(
      4,
      Math.min(25, Math.round(verbRatio * 15 + metricRatio * 10) - penalty)
    );
  }

  // 4. Formatting & Readability (15 points)
  let formattingScore = 15;
  const headings = (resume.sectionOrder || []).map((s) => String(s).toLowerCase().trim());
  const nonStandardHeadings = headings.filter((h) => !STANDARD_HEADINGS.has(h));
  if (nonStandardHeadings.length > 0) formattingScore -= Math.min(4, nonStandardHeadings.length * 2);
  if (/<table|<img|<svg|│|\|/i.test(resume.summary || '')) formattingScore -= 4;
  const overlyLongBullets = allBullets.filter((b) => b.split(/\s+/).length > 34).length;
  if (overlyLongBullets > 0) formattingScore -= Math.min(4, overlyLongBullets);
  formattingScore = Math.max(5, formattingScore);

  // 5. Length (10 points) - Ideal 1-page fresher/student resume is ~150-520 words
  const wordCount = resumeText.trim().split(/\s+/).filter(Boolean).length;
  let lengthScore = 10;
  if (wordCount < 85) lengthScore = 5;
  else if (wordCount < 140) lengthScore = 8;
  else if (wordCount > 680) lengthScore = 6;
  else if (wordCount > 560) lengthScore = 8;

  const totalScore = Math.min(
    100,
    Math.max(0, keywordScore + completeness + bulletScore + formattingScore + lengthScore)
  );

  // Build 3-5 specific, actionable tips + structured Fix This checklist
  const tips = [];
  const issues = [];

  if (allBullets.length > 0 && (weakOpenerCount > 0 || strongVerbCount < allBullets.length)) {
    issues.push({
      id: 'weak_bullets',
      kind: 'wording',
      title: 'Project or experience bullets need stronger action verbs',
      detail: `${weakOpenerCount > 0 ? `${weakOpenerCount} bullet(s) start passively. ` : ''}Rewrite bullets with strong verbs (Engineered, Implemented, Optimized) using your existing facts.`,
      targetSection: 'projects',
      fixableWithAI: true,
      requiresUserMetric: false,
    });
  }

  if (allBullets.length > 0 && metricCount < Math.max(1, Math.ceil(allBullets.length * 0.4))) {
    issues.push({
      id: 'no_metrics',
      kind: 'metric',
      title: 'No measurable results in project bullets',
      detail: 'Add real numbers you achieved (e.g. users served, API latency ms, % speedup, test count) — AI will never invent numbers.',
      targetSection: 'projects',
      fixableWithAI: true,
      requiresUserMetric: true,
      metricPlaceholder: 'e.g. 250+ users, 40ms latency, 30% faster',
    });
  }

  if (missingKeywords.length > 0) {
    issues.push({
      id: 'missing_keywords',
      kind: 'wording',
      title: `Missing keywords for ${targetRole || 'target role'}: ${missingKeywords.slice(0, 3).join(', ')}`,
      detail: 'Weave matching terms from your real background and JD into your summary and bullets.',
      targetSection: 'summary',
      fixableWithAI: true,
      requiresUserMetric: false,
      missingKeywords: missingKeywords.slice(0, 5),
    });
  }

  const summaryText = (resume.summary || '').trim();
  const roleWords = normalizeText(targetRole).split(/\s+/).filter((w) => w.length >= 3);
  const summaryMentionsRole = roleWords.length === 0 || roleWords.some((w) => normalizeText(summaryText).includes(w));
  if (summaryText.length < 110 || !summaryMentionsRole) {
    issues.push({
      id: 'generic_summary',
      kind: 'wording',
      title: 'Summary too generic or brief',
      detail: 'Tailor the summary paragraph directly to your target role and core technical stack.',
      targetSection: 'summary',
      fixableWithAI: true,
      requiresUserMetric: false,
    });
  }

  const totalSkillCount = (resume.skillsGrouped || []).reduce((acc, g) => acc + (g.items?.length || 0), 0);
  if ((resume.skillsGrouped || []).length <= 1 && totalSkillCount >= 5) {
    issues.push({
      id: 'skills_ungrouped',
      kind: 'deterministic',
      title: 'Skills not grouped by category',
      detail: 'Group skills into Languages, Frameworks & Libraries, and Tools for cleaner ATS scanning.',
      targetSection: 'skillsGrouped',
      fixableWithAI: true,
      requiresUserMetric: false,
    });
  }

  if (wordCount > 520) {
    issues.push({
      id: 'too_long',
      kind: 'wording',
      title: 'Resume longer than 1 page',
      detail: `Currently ${wordCount} words. Tighten bullets so everything fits cleanly on one A4 page.`,
      targetSection: 'all',
      fixableWithAI: true,
      requiresUserMetric: false,
    });
  }

  if ((resume.projects || []).length < 2) {
    issues.push({
      id: 'missing_project',
      kind: 'content',
      title: (resume.projects || []).length === 0 ? 'No projects listed' : 'Only 1 project listed (2+ recommended)',
      detail: 'Add another real project you built — stronger proof-of-work boosts fresher shortlists.',
      targetSection: 'projects',
      contentType: 'project',
      fixableWithAI: false,
    });
  }

  if ((resume.certifications || []).length === 0) {
    issues.push({
      id: 'missing_certificate',
      kind: 'content',
      title: 'No certifications listed',
      detail: 'Add a real course certificate or technical credential if you have completed one.',
      targetSection: 'certifications',
      contentType: 'certificate',
      fixableWithAI: false,
    });
  }

  if (missingKeywords.length > 0) {
    tips.push(
      `Add missing role keywords if you have experience with them: ${missingKeywords.slice(0, 4).join(', ')}.`
    );
  }
  if (weakOpenerCount > 0) {
    tips.push(
      `Replace passive bullet openers ("Worked on", "Responsible for") with strong action verbs like Engineered, Built, or Optimized.`
    );
  }
  if (metricCount < Math.ceil(allBullets.length * 0.4)) {
    tips.push(
      'Quantify impact in more project or experience bullets where you have real numbers (users served, latency ms, % speedup, or test coverage).'
    );
  }
  if (!personal.linkedin && !personal.github) {
    tips.push('Include clickable GitHub and LinkedIn URLs in your header so recruiters can verify your code.');
  }
  if (wordCount < 200) {
    tips.push('Expand project descriptions into 2–3 concise technical bullets detailing stack, architecture, and outcome.');
  } else if (wordCount > 560) {
    tips.push('Trim verbose bullets so your resume fits comfortably on a single A4 page with clean whitespace.');
  }
  if (tips.length < 3) {
    tips.push('Keep section headings standard (Summary, Education, Skills, Projects, Experience, Certifications) for clean ATS parsing.');
  }
  if (tips.length < 3) {
    tips.push('Tailor your Summary headline and top skills row directly to the target job description before submitting.');
  }

  return {
    score: totalScore,
    wordCount,
    breakdown: {
      keywordMatch: {
        score: keywordScore,
        max: 30,
        label: 'Keyword Match (Role / JD)',
      },
      sectionCompleteness: {
        score: completeness,
        max: 20,
        label: 'Section Completeness',
      },
      bulletQuality: {
        score: bulletScore,
        max: 25,
        label: 'Bullet Quality (Verbs & Metrics)',
      },
      formattingReadability: {
        score: formattingScore,
        max: 15,
        label: 'Formatting & Readability',
      },
      length: {
        score: lengthScore,
        max: 10,
        label: 'One-Page Length',
      },
    },
    matchedKeywords: matchedKeywords.slice(0, 12),
    missingKeywords: missingKeywords.slice(0, 6),
    tips: tips.slice(0, 5),
    issues: issues.slice(0, 5),
  };
}
