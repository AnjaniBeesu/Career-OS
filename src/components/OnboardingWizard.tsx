import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, FileUp, Loader2, Plus, Sparkles, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';

const SUGGESTED_TECH = [
  'Python', 'TypeScript', 'React', 'Node.js', 'SQL', 'PostgreSQL', 'Machine Learning',
  'Docker', 'AWS', 'Git', 'C++', 'Java', 'Figma', 'TensorFlow', 'Linux',
];

const SUGGESTED_NON_TECH = [
  'Problem Solving', 'Technical Writing', 'System Thinking', 'Public Speaking',
  'Team Leadership', 'Product Strategy', 'Agile Collaboration', 'Data Storytelling',
];

const SUGGESTED_INTERESTS = [
  'Artificial Intelligence', 'Full-Stack Engineering', 'Data Science', 'Cloud & DevOps',
  'Cybersecurity', 'Product Management', 'UI/UX Design', 'FinTech', 'Developer Tools', 'Startups',
];

interface OnboardingWizardProps {
  onCompleted: () => void;
}

export function OnboardingWizard({ onCompleted }: OnboardingWizardProps) {
  const { user, apiFetch, refreshSession } = useAuth();
  const { showToast } = useToast();

  const [step, setStep] = useState(1);
  const [parsingResume, setParsingResume] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // All 15 onboarding dimensions
  const [name, setName] = useState(user?.name || '');
  const [university, setUniversity] = useState('');
  const [degree, setDegree] = useState('B.Tech / B.S.');
  const [academicYear, setAcademicYear] = useState('3rd Year');
  const [branch, setBranch] = useState('Computer Science');
  const [experienceLevel, setExperienceLevel] = useState('Intermediate Student');

  const [technicalSkills, setTechnicalSkills] = useState<string[]>(['Python', 'Git']);
  const [nonTechnicalSkills, setNonTechnicalSkills] = useState<string[]>(['Problem Solving']);
  const [interests, setInterests] = useState<string[]>(['Full-Stack Engineering']);
  const [customTech, setCustomTech] = useState('');
  const [customNonTech, setCustomNonTech] = useState('');
  const [customInterest, setCustomInterest] = useState('');

  const [targetRole, setTargetRole] = useState('Software Engineer');
  const [preferredIndustries, setPreferredIndustries] = useState<string[]>(['Technology', 'AI & Software']);
  const [targetCompanies, setTargetCompanies] = useState<string[]>([]);
  const [preferredLocations, setPreferredLocations] = useState<string[]>(['Remote']);
  const [companyInput, setCompanyInput] = useState('');
  const [locationInput, setLocationInput] = useState('');
  const [industryInput, setIndustryInput] = useState('');
  const [workStyle, setWorkStyle] = useState('Remote or Hybrid');
  const [companyStage, setCompanyStage] = useState('Growth / Product Startups & Big Tech');

  const [existingProjects, setExistingProjects] = useState<
    { title: string; description: string; techStack: string[] }[]
  >([]);
  const [projTitle, setProjTitle] = useState('');
  const [projDesc, setProjDesc] = useState('');
  const [projStack, setProjStack] = useState('');
  const [existingCertificationsText, setExistingCertificationsText] = useState('');
  const [careerGoals, setCareerGoals] = useState('');

  const handleResumeUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParsingResume(true);
    try {
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || '');
          const base64 = result.includes(',') ? result.split(',')[1] : result;
          resolve(base64);
        };
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsDataURL(file);
      });

      const parsed = await apiFetch<any>('/api/onboarding/parse-resume', {
        method: 'POST',
        body: JSON.stringify({
          base64Data,
          mimeType: file.type || 'application/pdf',
        }),
      });

      if (parsed.name) setName(parsed.name);
      if (parsed.university) setUniversity(parsed.university);
      if (parsed.degree) setDegree(parsed.degree);
      if (parsed.academicYear) setAcademicYear(parsed.academicYear);
      if (parsed.branch) setBranch(parsed.branch);
      if (parsed.experienceLevel) setExperienceLevel(parsed.experienceLevel);
      if (parsed.targetRole) setTargetRole(parsed.targetRole);
      if (Array.isArray(parsed.technicalSkills) && parsed.technicalSkills.length) {
        setTechnicalSkills(parsed.technicalSkills);
      }
      if (Array.isArray(parsed.nonTechnicalSkills) && parsed.nonTechnicalSkills.length) {
        setNonTechnicalSkills(parsed.nonTechnicalSkills);
      }
      if (Array.isArray(parsed.interests) && parsed.interests.length) {
        setInterests(parsed.interests);
      }
      if (Array.isArray(parsed.existingProjects) && parsed.existingProjects.length) {
        setExistingProjects(parsed.existingProjects);
      }
      if (parsed.certifications) setExistingCertificationsText(parsed.certifications);
      if (parsed.careerGoals) setCareerGoals(parsed.careerGoals);

      showToast({
        title: 'Resume imported via AI',
        description: 'Review the pre-filled details across the steps.',
        variant: 'success',
      });
    } catch (err: any) {
      showToast({
        title: 'Resume import failed',
        description: err?.message || 'Try a PDF or plain text resume file.',
        variant: 'error',
      });
    } finally {
      setParsingResume(false);
    }
  };

  const toggleItem = (list: string[], setList: (v: string[]) => void, item: string) => {
    setList(list.includes(item) ? list.filter((i) => i !== item) : [...list, item]);
  };

  const addCustom = (value: string, setValue: (v: string) => void, list: string[], setList: (v: string[]) => void) => {
    const clean = value.trim();
    if (!clean) return;
    if (!list.includes(clean)) setList([...list, clean]);
    setValue('');
  };

  const handleAddProject = () => {
    if (!projTitle.trim()) return;
    setExistingProjects([
      ...existingProjects,
      {
        title: projTitle.trim(),
        description: projDesc.trim(),
        techStack: projStack
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      },
    ]);
    setProjTitle('');
    setProjDesc('');
    setProjStack('');
  };

  const handleComplete = async () => {
    setSubmitting(true);
    try {
      await apiFetch('/api/onboarding/complete', {
        method: 'POST',
        body: JSON.stringify({
          name,
          university,
          degree,
          academicYear,
          branch,
          experienceLevel,
          technicalSkills,
          nonTechnicalSkills,
          interests,
          careerPreferences: { workStyle, companyStage },
          preferredIndustries,
          targetCompanies,
          preferredLocations,
          targetRole,
          existingProjects,
          existingCertificationsText,
          careerGoals,
        }),
      });
      await refreshSession();
      showToast({
        title: 'CareerOS blueprint generated',
        description: 'Your personalized career paths, roadmap, and profile are ready.',
        variant: 'success',
      });
      onCompleted();
    } catch (err: any) {
      showToast({
        title: 'Onboarding failed',
        description: err?.message || 'Please try again.',
        variant: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const steps = ['Academics', 'Skills & Interests', 'Career Targets', 'Projects & Goals'];

  return (
    <div className="min-h-screen bg-[#FFFFFF] dark:bg-[#0A0A0A] text-[#211A16] dark:text-[#FFFFFF] flex flex-col items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-3xl">
        {/* Top Brand + Resume Quick Import */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] flex items-center justify-center font-display font-bold">
              C
            </div>
            <div>
              <h1 className="font-display font-bold text-xl tracking-tight">CareerOS Calibration</h1>
              <p className="text-xs text-[#82766E] dark:text-[#A0A0A0]">
                Step {step} of 4 · {steps[step - 1]}
              </p>
            </div>
          </div>

          <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#E7DDD4] dark:border-[#292929] bg-[#F7F3EF] dark:bg-[#151515] hover:border-[#5C3825] dark:hover:border-[#FFD600] text-xs font-medium transition-colors whitespace-nowrap">
            {parsingResume ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FileUp className="w-3.5 h-3.5 text-[#5C3825] dark:text-[#FFD600]" />
            )}
            <span>{parsingResume ? 'Analyzing resume...' : 'Import PDF / TXT resume'}</span>
            <input
              type="file"
              accept=".pdf,.txt,.md"
              onChange={handleResumeUpload}
              disabled={parsingResume}
              className="hidden"
            />
          </label>
        </div>

        {/* Step Progress Indicator */}
        <div role="group" aria-label="Onboarding progress" className="grid grid-cols-4 gap-2 mb-8">
          {steps.map((label, idx) => {
            const active = idx + 1 <= step;
            return (
              <button
                key={label}
                type="button"
                onClick={() => setStep(idx + 1)}
                aria-current={idx + 1 === step ? 'step' : undefined}
                aria-label={`Step ${idx + 1}: ${label}`}
                className="text-left group"
              >
                <div
                  className={`h-1.5 rounded-full mb-2 transition-colors ${
                    active ? 'bg-[#5C3825] dark:bg-[#FFD600]' : 'bg-[#E7DDD4] dark:bg-[#292929]'
                  }`}
                />
                <span
                  className={`text-xs font-medium ${
                    idx + 1 === step
                      ? 'text-[#211A16] dark:text-white'
                      : 'text-[#82766E] dark:text-[#A0A0A0]'
                  }`}
                >
                  0{idx + 1}. {label}
                </span>
              </button>
            );
          })}
        </div>

        {/* Form Surface */}
        <div className="rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#F7F3EF] dark:bg-[#151515] p-6 sm:p-8">
          {step === 1 && (
            <div className="space-y-5">
              <div>
                <h2 className="font-display text-lg font-semibold">Education &amp; Background</h2>
                <p className="text-xs text-[#82766E] dark:text-[#A0A0A0] mt-1">
                  Tell CareerOS where you are in your academic and technical journey.
                </p>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#82766E] dark:text-[#A0A0A0] mb-1.5">
                    Full Name
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#82766E] dark:text-[#A0A0A0] mb-1.5">
                    University / Institution
                  </label>
                  <input
                    type="text"
                    value={university}
                    onChange={(e) => setUniversity(e.target.value)}
                    placeholder="e.g., National University of Singapore"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#82766E] dark:text-[#A0A0A0] mb-1.5">
                    Degree Program
                  </label>
                  <input
                    type="text"
                    value={degree}
                    onChange={(e) => setDegree(e.target.value)}
                    placeholder="e.g., B.Tech, B.S., M.S."
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#82766E] dark:text-[#A0A0A0] mb-1.5">
                    Current Academic Year
                  </label>
                  <select
                    value={academicYear}
                    onChange={(e) => setAcademicYear(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm"
                  >
                    <option>1st Year</option>
                    <option>2nd Year</option>
                    <option>3rd Year</option>
                    <option>4th Year / Final Year</option>
                    <option>Master&apos;s / Graduate</option>
                    <option>Recent Graduate</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#82766E] dark:text-[#A0A0A0] mb-1.5">
                    Branch or Specialization
                  </label>
                  <input
                    type="text"
                    value={branch}
                    onChange={(e) => setBranch(e.target.value)}
                    placeholder="e.g., Computer Science, Data Analytics"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#82766E] dark:text-[#A0A0A0] mb-1.5">
                    Current Experience Level
                  </label>
                  <select
                    value={experienceLevel}
                    onChange={(e) => setExperienceLevel(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm"
                  >
                    <option>Beginner (Exploring foundations)</option>
                    <option>Intermediate Student (Built coursework/projects)</option>
                    <option>Internship-Ready (Completed personal projects)</option>
                    <option>Experienced Intern / New Grad</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-lg font-semibold">Technical, Soft Skills &amp; Interests</h2>
                <p className="text-xs text-[#82766E] dark:text-[#A0A0A0] mt-1">
                  Select everything you currently know—this powers your skill-gap matrix.
                </p>
              </div>

              {/* Technical skills */}
              <div>
                <label className="block text-xs font-medium text-[#82766E] dark:text-[#A0A0A0] mb-2">
                  Technical Skills ({technicalSkills.length} selected)
                </label>
                <div className="flex flex-wrap gap-2 mb-2.5">
                  {Array.from(new Set([...SUGGESTED_TECH, ...technicalSkills])).map((skill) => {
                    const active = technicalSkills.includes(skill);
                    return (
                      <button
                        key={skill}
                        type="button"
                        onClick={() => toggleItem(technicalSkills, setTechnicalSkills, skill)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] border-transparent'
                            : 'bg-[#FFFFFF] dark:bg-[#0A0A0A] border-[#E7DDD4] dark:border-[#292929] text-[#211A16] dark:text-white'
                        }`}
                      >
                        {skill}
                      </button>
                    );
                  })}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={customTech}
                    onChange={(e) => setCustomTech(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addCustom(customTech, setCustomTech, technicalSkills, setTechnicalSkills))}
                    placeholder="Add another technical skill (e.g., Kubernetes)"
                    className="flex-1 px-3 py-2 rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => addCustom(customTech, setCustomTech, technicalSkills, setTechnicalSkills)}
                    className="px-3 py-2 rounded-lg border border-[#E7DDD4] dark:border-[#292929] bg-[#FFFFFF] dark:bg-[#0A0A0A] text-xs font-medium"
                  >
                    Add
                  </button>
                </div>
              </div>

              {/* Non-technical skills */}
              <div>
                <label className="block text-xs font-medium text-[#82766E] dark:text-[#A0A0A0] mb-2">
                  Non-Technical &amp; Leadership Skills
                </label>
                <div className="flex flex-wrap gap-2 mb-2.5">
                  {Array.from(new Set([...SUGGESTED_NON_TECH, ...nonTechnicalSkills])).map((skill) => {
                    const active = nonTechnicalSkills.includes(skill);
                    return (
                      <button
                        key={skill}
                        type="button"
                        onClick={() => toggleItem(nonTechnicalSkills, setNonTechnicalSkills, skill)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] border-transparent'
                            : 'bg-[#FFFFFF] dark:bg-[#0A0A0A] border-[#E7DDD4] dark:border-[#292929] text-[#211A16] dark:text-white'
                        }`}
                      >
                        {skill}
                      </button>
                    );
                  })}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={customNonTech}
                    onChange={(e) => setCustomNonTech(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addCustom(customNonTech, setCustomNonTech, nonTechnicalSkills, setNonTechnicalSkills))}
                    placeholder="Add custom soft skill"
                    className="flex-1 px-3 py-2 rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => addCustom(customNonTech, setCustomNonTech, nonTechnicalSkills, setNonTechnicalSkills)}
                    className="px-3 py-2 rounded-lg border border-[#E7DDD4] dark:border-[#292929] bg-[#FFFFFF] dark:bg-[#0A0A0A] text-xs font-medium"
                  >
                    Add
                  </button>
                </div>
              </div>

              {/* Interests */}
              <div>
                <label className="block text-xs font-medium text-[#82766E] dark:text-[#A0A0A0] mb-2">
                  Domains &amp; Interests
                </label>
                <div className="flex flex-wrap gap-2 mb-2.5">
                  {Array.from(new Set([...SUGGESTED_INTERESTS, ...interests])).map((item) => {
                    const active = interests.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => toggleItem(interests, setInterests, item)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] border-transparent'
                            : 'bg-[#FFFFFF] dark:bg-[#0A0A0A] border-[#E7DDD4] dark:border-[#292929] text-[#211A16] dark:text-white'
                        }`}
                      >
                        {item}
                      </button>
                    );
                  })}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={customInterest}
                    onChange={(e) => setCustomInterest(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addCustom(customInterest, setCustomInterest, interests, setInterests))}
                    placeholder="Add interest (e.g., Robotics, Climate Tech)"
                    className="flex-1 px-3 py-2 rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => addCustom(customInterest, setCustomInterest, interests, setInterests)}
                    className="px-3 py-2 rounded-lg border border-[#E7DDD4] dark:border-[#292929] bg-[#FFFFFF] dark:bg-[#0A0A0A] text-xs font-medium"
                  >
                    Add
                  </button>
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div>
                <h2 className="font-display text-lg font-semibold">Career Preferences &amp; Targets</h2>
                <p className="text-xs text-[#82766E] dark:text-[#A0A0A0] mt-1">
                  Define where you want to work and what kind of roles inspire you.
                </p>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#82766E] dark:text-[#A0A0A0] mb-1.5">
                    Primary Target Role
                  </label>
                  <input
                    type="text"
                    value={targetRole}
                    onChange={(e) => setTargetRole(e.target.value)}
                    placeholder="e.g., Software Engineer, Data Scientist, Product Manager"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#82766E] dark:text-[#A0A0A0] mb-1.5">
                    Work Mode Preference
                  </label>
                  <select
                    value={workStyle}
                    onChange={(e) => setWorkStyle(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm"
                  >
                    <option>Remote or Hybrid</option>
                    <option>Remote Only</option>
                    <option>On-site / Campus Relocation</option>
                    <option>Flexible</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#82766E] dark:text-[#A0A0A0] mb-1.5">
                    Preferred Environment
                  </label>
                  <select
                    value={companyStage}
                    onChange={(e) => setCompanyStage(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm"
                  >
                    <option>Growth / Product Startups &amp; Big Tech</option>
                    <option>Early-stage Startups</option>
                    <option>Enterprise &amp; Research Labs</option>
                    <option>Open to All</option>
                  </select>
                </div>
              </div>

              {/* Preferred Industries */}
              <div>
                <label className="block text-xs font-medium text-[#82766E] dark:text-[#A0A0A0] mb-1.5">
                  Preferred Industries
                </label>
                <div className="flex flex-wrap gap-2 mb-2">
                  {preferredIndustries.map((ind) => (
                    <span key={ind} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-xs">
                      {ind}
                      <button type="button" onClick={() => setPreferredIndustries(preferredIndustries.filter((x) => x !== ind))}>
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={industryInput}
                    onChange={(e) => setIndustryInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addCustom(industryInput, setIndustryInput, preferredIndustries, setPreferredIndustries))}
                    placeholder="Add industry (e.g., FinTech, HealthTech, AI Infrastructure)"
                    className="flex-1 px-3 py-2 rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => addCustom(industryInput, setIndustryInput, preferredIndustries, setPreferredIndustries)}
                    className="px-3 py-2 rounded-lg border border-[#E7DDD4] dark:border-[#292929] bg-[#FFFFFF] dark:bg-[#0A0A0A] text-xs font-medium"
                  >
                    Add
                  </button>
                </div>
              </div>

              {/* Target Companies & Preferred Locations */}
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#82766E] dark:text-[#A0A0A0] mb-1.5">
                    Target Companies
                  </label>
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {targetCompanies.map((c) => (
                      <span key={c} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-xs">
                        {c}
                        <button type="button" onClick={() => setTargetCompanies(targetCompanies.filter((x) => x !== c))}>
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={companyInput}
                      onChange={(e) => setCompanyInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addCustom(companyInput, setCompanyInput, targetCompanies, setTargetCompanies))}
                      placeholder="e.g., Google, Stripe, Linear"
                      className="flex-1 px-3 py-2 rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => addCustom(companyInput, setCompanyInput, targetCompanies, setTargetCompanies)}
                      className="px-3 py-2 rounded-lg border border-[#E7DDD4] dark:border-[#292929] bg-[#FFFFFF] dark:bg-[#0A0A0A] text-xs font-medium"
                    >
                      Add
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#82766E] dark:text-[#A0A0A0] mb-1.5">
                    Preferred Job Locations
                  </label>
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {preferredLocations.map((loc) => (
                      <span key={loc} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-xs">
                        {loc}
                        <button type="button" onClick={() => setPreferredLocations(preferredLocations.filter((x) => x !== loc))}>
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={locationInput}
                      onChange={(e) => setLocationInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addCustom(locationInput, setLocationInput, preferredLocations, setPreferredLocations))}
                      placeholder="e.g., Singapore, Bengaluru, San Francisco"
                      className="flex-1 px-3 py-2 rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => addCustom(locationInput, setLocationInput, preferredLocations, setPreferredLocations)}
                      className="px-3 py-2 rounded-lg border border-[#E7DDD4] dark:border-[#292929] bg-[#FFFFFF] dark:bg-[#0A0A0A] text-xs font-medium"
                    >
                      Add
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-5">
              <div>
                <h2 className="font-display text-lg font-semibold">Existing Work &amp; Long-Term Goals</h2>
                <p className="text-xs text-[#82766E] dark:text-[#A0A0A0] mt-1">
                  Add projects or certifications you already have, plus what success looks like in 12 months.
                </p>
              </div>

              {/* Existing Projects */}
              <div className="space-y-3">
                <label className="block text-xs font-medium text-[#82766E] dark:text-[#A0A0A0]">
                  Existing Projects ({existingProjects.length})
                </label>
                {existingProjects.map((p, idx) => (
                  <div
                    key={idx}
                    className="flex items-start justify-between gap-3 p-3 rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929]"
                  >
                    <div>
                      <p className="text-sm font-medium">{p.title}</p>
                      <p className="text-xs text-[#82766E] dark:text-[#A0A0A0] mt-0.5">
                        {p.description || 'No description'} {p.techStack.length ? `· ${p.techStack.join(', ')}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setExistingProjects(existingProjects.filter((_, i) => i !== idx))}
                      className="text-xs text-[#82766E] hover:text-rose-500"
                    >
                      Remove
                    </button>
                  </div>
                ))}

                <div className="grid sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={projTitle}
                    onChange={(e) => setProjTitle(e.target.value)}
                    placeholder="Project name"
                    className="px-3 py-2 rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-xs"
                  />
                  <input
                    type="text"
                    value={projStack}
                    onChange={(e) => setProjStack(e.target.value)}
                    placeholder="Tech stack (comma-separated)"
                    className="px-3 py-2 rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddProject}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#E7DDD4] dark:border-[#292929] bg-[#FFFFFF] dark:bg-[#0A0A0A] text-xs font-medium hover:border-[#5C3825] dark:hover:border-[#FFD600]"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Project
                  </button>
                </div>
                <input
                  type="text"
                  value={projDesc}
                  onChange={(e) => setProjDesc(e.target.value)}
                  placeholder="Brief 1-line summary of what it does (optional)"
                  className="w-full px-3 py-2 rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#82766E] dark:text-[#A0A0A0] mb-1.5">
                  Existing Certifications
                </label>
                <input
                  type="text"
                  value={existingCertificationsText}
                  onChange={(e) => setExistingCertificationsText(e.target.value)}
                  placeholder="e.g., AWS Cloud Practitioner, Google Data Analytics, Meta Front-End"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#82766E] dark:text-[#A0A0A0] mb-1.5">
                  Career Goals (Next 6–18 months)
                </label>
                <textarea
                  rows={3}
                  value={careerGoals}
                  onChange={(e) => setCareerGoals(e.target.value)}
                  placeholder="e.g., Land a summer 2027 software engineering internship, ship 2 production-grade full-stack projects, and master system design."
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E7DDD4] dark:border-[#292929] text-sm"
                />
              </div>
            </div>
          )}

          {/* Footer Navigation */}
          <div className="flex items-center justify-between pt-6 mt-6 border-t border-[#E7DDD4] dark:border-[#292929]">
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(1, s - 1))}
              disabled={step === 1 || submitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#E7DDD4] dark:border-[#292929] text-sm font-medium disabled:opacity-40"
            >
              <ArrowLeft className="w-4 h-4" /> Back
            </button>

            {step < 4 ? (
              <button
                type="button"
                onClick={() => setStep((s) => s + 1)}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] text-sm font-medium hover:opacity-90"
              >
                Continue <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={handleComplete}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] text-sm font-semibold hover:opacity-90 disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Building CareerOS Blueprint...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Generate My CareerOS</span>
                    <Check className="w-4 h-4" />
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}