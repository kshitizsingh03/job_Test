import { loadServerEnv } from '../server/env.js';
import { callLlm, validateLlmEnv } from '../server/lib/llm.js';
import { generateAndOptimizeResume } from '../server/resumeService.js';
import { scoreResume } from '../server/atsScorer.js';

loadServerEnv();
validateLlmEnv();

const SAMPLE_CASES = [
  {
    id: 'strong',
    label: '1. Strong SWE Resume',
    intake: {
      personal: { name: 'Aarav Sharma', email: 'aarav@example.com', phone: '9876543210', city: 'Bengaluru', github: 'https://github.com/aarav', linkedin: 'https://linkedin.com/in/aarav' },
      target: { role: 'Full Stack Developer', jobDescription: 'React Node.js TypeScript PostgreSQL Docker REST APIs Git' },
      education: [{ degree: 'B.Tech Computer Science', college: 'NIT Surathkal', year: '2025', cgpa: '8.9' }],
      skills: { technical: ['JavaScript', 'TypeScript', 'React', 'Node.js', 'PostgreSQL', 'Docker', 'Git'], soft: ['Teamwork'] },
      projects: [
        { title: 'JobReady ATS', techStack: 'React, Node.js, PostgreSQL', description: 'Built resume builder serving 1200 users and cut API latency by 35%.' },
        { title: 'StreamChat', techStack: 'TypeScript, WebSocket, Docker', description: 'Handled 500 concurrent connections with 99.9% uptime.' },
      ],
      experience: [{ company: 'CloudScale Labs', role: 'SDE Intern', duration: 'May 2024 - Jul 2024', description: 'Optimized SQL queries reducing latency by 40%.' }],
      extras: { certifications: ['AWS Cloud Practitioner'], achievements: ['SIH Finalist'], extracurricular: [] },
    },
  },
  {
    id: 'weak',
    label: '2. Weak Generic Resume',
    intake: {
      personal: { name: 'Rohan Das', email: 'rohan@example.com', phone: '9876543211', city: 'Kolkata' },
      target: { role: 'Software Engineer', jobDescription: '' },
      education: [{ degree: 'B.Tech IT', college: 'Heritage Institute', year: '2025', cgpa: '7.1' }],
      skills: { technical: ['Java', 'HTML'], soft: [] },
      projects: [{ title: 'Website', techStack: 'HTML, CSS', description: 'Made a simple college website.' }],
      experience: [],
      extras: { certifications: [], achievements: [], extracurricular: [] },
    },
  },
  {
    id: 'no_projects',
    label: '3. No Projects (Fallback)',
    intake: {
      personal: { name: 'Neha Verma', email: 'neha@example.com', phone: '9876543212', city: 'Jaipur' },
      target: { role: 'Junior Analyst', jobDescription: 'Excel SQL Python Data Analysis' },
      education: [{ degree: 'B.Sc Computer Applications', college: 'Rajasthan University', year: '2025', cgpa: '7.8' }],
      skills: { technical: ['SQL', 'Excel', 'Python'], soft: ['Communication'] },
      projects: [],
      experience: [],
      extras: { certifications: [], achievements: [], extracurricular: [] },
    },
  },
  {
    id: 'ece_student',
    label: '4. ECE Student',
    intake: {
      personal: { name: 'Karthik Reddy', email: 'karthik@example.com', phone: '9876543213', city: 'Hyderabad' },
      target: { role: 'Embedded Systems Engineer', jobDescription: 'Embedded C C++ RTOS UART SPI I2C Microcontroller' },
      education: [{ degree: 'B.Tech Electronics and Communication', college: 'JNTU Hyderabad', year: '2025', cgpa: '8.3' }],
      skills: { technical: ['Embedded C', 'C++', 'Verilog', 'UART', 'SPI', 'ARM Cortex-M'], soft: [] },
      projects: [
        { title: 'Smart Energy Meter', techStack: 'STM32, Embedded C, UART', description: 'Measured AC power load within 2% accuracy using ADC sampling.' },
        { title: 'RISC-V ALU Design', techStack: 'Verilog, ModelSim', description: 'Simulated 32-bit pipelined ALU with 4ns clock period.' },
      ],
      experience: [],
      extras: { certifications: ['NPTEL Embedded Systems'], achievements: [], extracurricular: [] },
    },
  },
  {
    id: 'mechanical_student',
    label: '5. Mechanical Student',
    intake: {
      personal: { name: 'Vikram Singh', email: 'vikram@example.com', phone: '9876543214', city: 'Pune' },
      target: { role: 'Mechanical Design Engineer', jobDescription: 'SolidWorks AutoCAD ANSYS GD&T FEA' },
      education: [{ degree: 'B.E. Mechanical Engineering', college: 'MIT Pune', year: '2025', cgpa: '8.1' }],
      skills: { technical: ['SolidWorks', 'AutoCAD', 'ANSYS', 'MATLAB', 'GD&T'], soft: ['Problem Solving'] },
      projects: [
        { title: 'Formula Student Chassis FEA', techStack: 'SolidWorks, ANSYS', description: 'Reduced tubular chassis weight by 14% while passing 4G impact factor.' },
      ],
      experience: [{ company: 'Bharat Forge', role: 'Manufacturing Intern', duration: 'Jun 2024 - Jul 2024', description: 'Audited CNC tolerance charts across 3 assembly lines.' }],
      extras: { certifications: ['CSWA SolidWorks'], achievements: [], extracurricular: [] },
    },
  },
  {
    id: 'very_short',
    label: '6. Very Short Sparse Input',
    intake: {
      personal: { name: 'Ananya Roy', email: 'ananya@example.com', phone: '9876543215', city: 'Delhi' },
      target: { role: 'Developer', jobDescription: '' },
      education: [{ degree: 'BCA', college: 'GGSIPU', year: '2026', cgpa: '' }],
      skills: { technical: ['Python'], soft: [] },
      projects: [{ title: 'Calculator', techStack: 'Python', description: 'Basic CLI calculator.' }],
      experience: [],
      extras: { certifications: [], achievements: [], extracurricular: [] },
    },
  },
  {
    id: 'messy_formatting',
    label: '7. Messy Formatting',
    intake: {
      personal: { name: '  SIDDHARTH   MEHTA ', email: 'sid@example.com', phone: '9876543216', city: 'Mumbai' },
      target: { role: 'backend   developer', jobDescription: 'NODEJS   MONGODB  EXPRESS   REDIS' },
      education: [{ degree: 'btech   cs', college: 'VJTI mumbai', year: '2025', cgpa: '8.2' }],
      skills: { technical: ['nodejs', 'express', 'mongodb', 'redis', 'git'], soft: [] },
      projects: [{ title: 'URL SHORTENER --- API', techStack: 'Node.js / Redis / MongoDB', description: 'built url shortener;;; handles 200 req/sec... caching in redis!!' }],
      experience: [],
      extras: { certifications: [], achievements: [], extracurricular: [] },
    },
  },
  {
    id: 'experienced',
    label: '8. Experienced Engineer (3+ yrs)',
    intake: {
      personal: { name: 'Meera Krishnan', email: 'meera@example.com', phone: '9876543217', city: 'Chennai', linkedin: 'https://linkedin.com/in/meera' },
      target: { role: 'Backend Engineer', jobDescription: 'Go Java Kafka PostgreSQL Kubernetes Microservices AWS' },
      education: [{ degree: 'B.E. CSE', college: 'Anna University', year: '2022', cgpa: '8.8' }],
      skills: { technical: ['Go', 'Java', 'Kafka', 'PostgreSQL', 'Kubernetes', 'AWS', 'Docker'], soft: ['Mentorship'] },
      projects: [{ title: 'Distributed Rate Limiter', techStack: 'Go, Redis', description: 'Token bucket limiter sustaining 15000 RPS across 6 nodes.' }],
      experience: [
        { company: 'PayFlow Systems', role: 'Software Engineer II', duration: '2023 - Present', description: 'Migrated billing pipeline to Kafka reducing settlement failures by 65%.' },
        { company: 'ZetaCore', role: 'Software Engineer I', duration: '2022 - 2023', description: 'Built Go microservices handling 4M daily webhooks at 99.95% SLA.' },
      ],
      extras: { certifications: ['CKA'], achievements: [], extracurricular: [] },
    },
  },
];

function checkFabricatedFacts(intake, resume) {
  const inputText = JSON.stringify(intake).toLowerCase();
  const outputText = JSON.stringify({
    summary: resume.summary,
    projects: resume.projects,
    experience: resume.experience,
    certifications: resume.certifications,
  });

  const inputNums = new Set((inputText.match(/\b\d+(?:\.\d+)?%?\b/g) || []).map((n) => n.toLowerCase()));
  const outputNums = outputText.match(/\b\d+(?:\.\d+)?%?\b/g) || [];
  const extraNums = outputNums.filter((n) => !inputNums.has(n.toLowerCase()) && !['1', '2', '3'].includes(n));

  const outputCompanies = (resume.experience || []).map((e) => String(e.company || '').trim()).filter(Boolean);
  const extraCompanies = outputCompanies.filter((c) => !inputText.includes(c.toLowerCase()));

  const flags = [];
  if (extraNums.length > 0) flags.push(`nums:[${extraNums.slice(0, 3).join(',')}]`);
  if (extraCompanies.length > 0) flags.push(`companies:[${extraCompanies.join(',')}]`);
  return flags.length === 0 ? 'CLEAN' : flags.join(' ');
}

async function inferRoleForEval(intake, resume) {
  const out = await callLlm({
    systemPrompt: `You infer a career role strictly from the resume facts. Never invent facts. If unclear, respond "not enough information". Return ONLY valid JSON: { "role": "..." }`,
    userPrompt: JSON.stringify({
      target: intake.target.role,
      degree: intake.education[0]?.degree,
      skills: intake.skills.technical,
      projects: resume.projects,
      experience: resume.experience,
    }),
    maxTokens: 120,
    temperature: 0.1,
    tier: 'smart',
  });
  let role = 'not enough information';
  try {
    const cleaned = out.text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    role = JSON.parse(cleaned).role || role;
  } catch {
    // keep fallback
  }
  return { role, tokens: out.usage?.totalTokens || 0 };
}

async function main() {
  const rows = [];
  for (const sample of SAMPLE_CASES) {
    try {
      let resume;
      let atsReport;
      let genTokens = 0;
      let model = process.env.LLM_MODEL;

      if (sample.intake.projects.length > 0) {
        const res = await generateAndOptimizeResume(
          sample.intake,
          `eval-${sample.id}-${Date.now()}`,
          { bypassCache: true }
        );
        resume = res.resume;
        atsReport = res.atsReport;
        genTokens = res.meta?.tokenLog?.generateTokens || 0;
        model = res.meta?.model || model;
      } else {
        // Minimal draft when 0 projects exist (validateIntakePayload requires >=1 project)
        resume = {
          sectionOrder: ['Summary', 'Education', 'Skills'],
          summary: `${sample.intake.education[0]?.degree || 'Graduate'} targeting ${sample.intake.target.role}.`,
          skillsGrouped: [{ category: 'Skills', items: sample.intake.skills.technical }],
          education: sample.intake.education,
          projects: [],
          experience: [],
          certifications: [],
        };
        atsReport = scoreResume(resume, sample.intake);
      }

      const aim = await inferRoleForEval(sample.intake, resume);
      const fabricated = checkFabricatedFacts(sample.intake, resume);

      rows.push({
        case: sample.label,
        atsScore: atsReport.score,
        inferredRole: aim.role,
        fabricatedCheck: fabricated,
        tokens: genTokens + aim.tokens,
        model,
      });
    } catch (err) {
      rows.push({
        case: sample.label,
        atsScore: 'ERR',
        inferredRole: err?.message?.slice(0, 40) || 'Failed',
        fabricatedCheck: '-',
        tokens: 0,
        model: '-',
      });
    }
  }

  console.table(rows);
}

main().catch((err) => {
  console.error('[eval:ai] Failed:', err?.message || err);
  process.exit(1);
});
