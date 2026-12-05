/**
 * Canonical data schemas, empty initializers, and preview mappers for the JobReady Resume Builder.
 */

export const FREE_RESUME_LIMIT = 2;

export const INTAKE_STEPS = [
  { id: 'personal', label: 'Personal', shortLabel: '1. Personal' },
  { id: 'target', label: 'Target Role & JD', shortLabel: '2. Role & JD' },
  { id: 'education', label: 'Education', shortLabel: '3. Education' },
  { id: 'skills', label: 'Skills', shortLabel: '4. Skills' },
  { id: 'projects', label: 'Projects', shortLabel: '5. Projects' },
  { id: 'experience', label: 'Experience', shortLabel: '6. Experience' },
  { id: 'extras', label: 'Extras', shortLabel: '7. Extras' },
];

export function createEmptyIntakeData() {
  return {
    personal: {
      name: '',
      email: '',
      phone: '',
      city: '',
      linkedin: '',
      github: '',
      portfolio: '',
    },
    target: {
      role: '',
      jobDescription: '',
    },
    education: [
      {
        id: 'edu-1',
        degree: '',
        college: '',
        year: '',
        cgpa: '',
      },
    ],
    skills: {
      technical: [],
      soft: [],
    },
    projects: [
      {
        id: 'proj-1',
        title: '',
        techStack: '',
        description: '',
        link: '',
      },
    ],
    experience: [],
    extras: {
      certifications: [],
      achievements: [],
      extracurricular: [],
    },
  };
}

/**
 * Converts user-entered IntakeFormData into a live draft GeneratedResumeJSON
 * strictly from real input (no fabricated defaults or placeholder strings).
 */
export function buildDraftResumeFromIntake(intake) {
  const tech = intake?.skills?.technical || [];
  const soft = intake?.skills?.soft || [];
  const skillsGrouped = [];
  if (tech.length > 0) skillsGrouped.push({ category: 'Technical Skills', items: tech });
  if (soft.length > 0) skillsGrouped.push({ category: 'Soft Skills', items: soft });

  const projects = (intake?.projects || [])
    .filter((p) => p.title?.trim() || p.description?.trim())
    .map((p) => ({
      title: p.title?.trim() || '',
      techStack: p.techStack?.trim() || '',
      link: p.link?.trim() || '',
      bullets: (p.description || '')
        .split(/\n+|(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 3),
    }));

  const experience = (intake?.experience || [])
    .filter((ex) => ex.company?.trim() || ex.role?.trim())
    .map((ex) => ({
      company: ex.company?.trim() || '',
      role: ex.role?.trim() || '',
      duration: ex.duration?.trim() || '',
      bullets: (ex.description || '')
        .split(/\n+|(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 3),
    }));

  const education = (intake?.education || []).filter(
    (ed) => ed.degree?.trim() || ed.college?.trim()
  );

  const certifications = intake?.extras?.certifications || [];
  const achievements = intake?.extras?.achievements || [];
  const extracurricular = intake?.extras?.extracurricular || [];

  const targetRole = intake?.target?.role?.trim() || '';
  const topTech = tech.slice(0, 4).join(', ');

  let summary = '';
  if (targetRole || education[0]?.degree || topTech) {
    if (education[0]?.degree && targetRole) {
      summary = `${education[0].degree} candidate targeting ${targetRole} roles${topTech ? ` with experience in ${topTech}` : ''}.`;
    } else if (targetRole) {
      summary = `Candidate targeting ${targetRole} roles${topTech ? ` with skills in ${topTech}` : ''}.`;
    } else if (education[0]?.degree) {
      summary = `${education[0].degree} candidate${topTech ? ` skilled in ${topTech}` : ''}.`;
    }
  }

  const sectionOrder = [];
  if (summary) sectionOrder.push('Summary');
  if (education.length > 0) sectionOrder.push('Education');
  if (skillsGrouped.length > 0) sectionOrder.push('Skills');
  if (projects.length > 0) sectionOrder.push('Projects');
  if (experience.length > 0) sectionOrder.push('Experience');
  if (certifications.length > 0 || achievements.length > 0 || extracurricular.length > 0) {
    sectionOrder.push('Certifications');
  }

  return {
    sectionOrder,
    summary,
    skillsGrouped,
    education,
    projects,
    experience,
    certifications,
    achievements,
    extracurricular,
  };
}

/**
 * Validates a specific step of the intake form and returns an error string or null.
 */
export function validateIntakeStep(stepId, intake) {
  if (stepId === 'personal') {
    if (!intake.personal.name?.trim()) return 'Please enter your full name.';
    if (!intake.personal.email?.trim() || !intake.personal.email.includes('@')) {
      return 'Please enter a valid email address.';
    }
    if (!intake.personal.phone?.trim()) return 'Please enter your phone number.';
    if (!intake.personal.city?.trim()) return 'Please enter your city.';
  }
  if (stepId === 'target') {
    if (!intake.target.role?.trim()) return 'Please enter your target job role.';
  }
  if (stepId === 'education') {
    const valid = intake.education.some(
      (e) => e.degree?.trim() && e.college?.trim() && e.year?.trim()
    );
    if (!valid) return 'Please fill Degree, College, and Year.';
  }
  if (stepId === 'skills') {
    if (intake.skills.technical.length === 0) {
      return 'Add at least one technical skill.';
    }
  }
  if (stepId === 'projects') {
    const hasProj = intake.projects.some(
      (p) => p.title?.trim() && p.techStack?.trim() && p.description?.trim()
    );
    if (!hasProj) {
      return 'Add at least one project with Title, Tech Stack, and Description.';
    }
  }
  return null;
}

/**
 * Returns a full list of missing required fields so the UI blocks generation
 * until all core details are completed.
 */
export function getMissingIntakeRequirements(intake) {
  const missing = [];

  if (!intake?.personal?.name?.trim()) {
    missing.push({ stepId: 'personal', label: 'Full Name' });
  }
  if (!intake?.personal?.email?.trim() || !intake.personal.email.includes('@')) {
    missing.push({ stepId: 'personal', label: 'Valid Email' });
  }
  if (!intake?.personal?.phone?.trim()) {
    missing.push({ stepId: 'personal', label: 'Phone Number' });
  }
  if (!intake?.personal?.city?.trim()) {
    missing.push({ stepId: 'personal', label: 'City' });
  }
  if (!intake?.target?.role?.trim()) {
    missing.push({ stepId: 'target', label: 'Target Role' });
  }
  if (
    !Array.isArray(intake?.education) ||
    !intake.education.some((e) => e.degree?.trim() && e.college?.trim() && e.year?.trim())
  ) {
    missing.push({ stepId: 'education', label: 'Education (Degree, College & Year)' });
  }
  if ((intake?.skills?.technical?.length || 0) === 0) {
    missing.push({ stepId: 'skills', label: 'At least 1 Technical Skill' });
  }
  if (
    !Array.isArray(intake?.projects) ||
    !intake.projects.some((p) => p.title?.trim() && p.techStack?.trim() && p.description?.trim())
  ) {
    missing.push({ stepId: 'projects', label: 'At least 1 Project (Title, Stack & Description)' });
  }

  return missing;
}

/**
 * Validates the full intake form before calling POST /api/resume/generate.
 */
export function validateFullIntake(intake) {
  const missing = getMissingIntakeRequirements(intake);
  if (missing.length > 0) {
    return {
      stepId: missing[0].stepId,
      message: `Complete all required details before generating (${missing.map((m) => m.label).join(', ')}).`,
    };
  }
  return null;
}

/**
 * Context-aware AI suggestions guiding the student on what to fill in each step.
 */
export function getAiStepSuggestions(stepId, intake) {
  const roleLower = (intake?.target?.role || '').toLowerCase();

  if (stepId === 'personal') {
    return {
      title: 'Profile Guidelines',
      tip: 'Use a clean professional email and include GitHub or LinkedIn so recruiters can verify your repositories and experience.',
      chips: [],
    };
  }

  if (stepId === 'target') {
    return {
      title: 'Target Role & Keywords',
      tip: 'Select a clear role title and paste the Job Description below to align keywords with ATS screening filters.',
      chips: [
        'Software Development Engineer',
        'Frontend Developer',
        'Backend Developer',
        'Full Stack Developer',
        'Data Analyst',
      ],
    };
  }

  if (stepId === 'education') {
    return {
      title: 'Education Formatting',
      tip: 'Include your full degree name (e.g. B.Tech in Computer Science), university, graduation span (2023 - 2027), and CGPA/percentage.',
      chips: [],
    };
  }

  if (stepId === 'skills') {
    let roleTech = ['JavaScript', 'React', 'Node.js', 'SQL', 'Git', 'REST APIs', 'Data Structures', 'Python'];
    if (roleLower.includes('front')) {
      roleTech = ['React', 'TypeScript', 'JavaScript', 'Tailwind CSS', 'HTML5', 'CSS3', 'REST APIs', 'Git'];
    } else if (roleLower.includes('back')) {
      roleTech = ['Node.js', 'Python', 'Java', 'PostgreSQL', 'SQL', 'REST APIs', 'Docker', 'Redis', 'Git'];
    } else if (roleLower.includes('data') || roleLower.includes('analy')) {
      roleTech = ['SQL', 'Python', 'Pandas', 'Excel', 'Power BI', 'Tableau', 'Statistics', 'Data Cleaning'];
    }
    return {
      title: 'Role-Aligned Skills',
      tip: `Add skills you can confidently explain in interviews${intake?.target?.role ? ` for ${intake.target.role}` : ''}. Click any tag below to add.`,
      chips: roleTech,
    };
  }

  if (stepId === 'projects') {
    return {
      title: 'Project Impact Formula',
      tip: 'Cover 3 things in 2–3 lines: (1) Problem solved, (2) Stack & APIs used, (3) Measurable outcome (users, latency, accuracy).',
      promptStarters: [
        'Built a full-stack web app with authentication, role-based access, and REST APIs backed by PostgreSQL.',
        'Designed an automated dashboard that reduced manual reporting effort and improved query response times.',
      ],
      chips: [],
    };
  }

  if (stepId === 'experience') {
    return {
      title: 'Experience Formatting',
      tip: 'Optional for freshers — add internships, part-time engineering roles, freelance builds, or technical cohorts.',
      chips: [],
    };
  }

  return {
    title: 'Certifications & Achievements',
    tip: 'Add verified certifications, hackathon rankings, competitive programming milestones, or open-source contributions.',
    chips: [
      'AWS Cloud Practitioner',
      'Solved 200+ DSA problems on LeetCode',
      'Smart India Hackathon Finalist',
    ],
  };
}
