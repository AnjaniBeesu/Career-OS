import { Type } from '@google/genai';
import { generateContentResilient } from './geminiClient.ts';

async function fetchJsonWithTimeout(url: string, headers: Record<string, string> = {}, timeoutMs = 6500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'CareerOS-Ecosystem/1.0',
        Accept: 'application/json',
        ...headers,
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} from ${url}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export interface ExternalRepo {
  id: string;
  name: string;
  description: string;
  url: string;
  homepage: string;
  language: string;
  stars: number;
  forks: number;
  topics: string[];
  updatedAt: string;
}

export async function fetchGitHubRepos(username: string, accessToken?: string): Promise<ExternalRepo[]> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
  };
  let url = `https://api.github.com/users/${encodeURIComponent(username.trim())}/repos?sort=updated&per_page=15&type=owner`;
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
    url = 'https://api.github.com/user/repos?sort=updated&per_page=20&visibility=all';
  }
  const data = await fetchJsonWithTimeout(url, headers);
  if (!Array.isArray(data)) return [];
  return data.map((repo: any) => ({
    id: String(repo.id),
    name: repo.name || '',
    description: repo.description || '',
    url: repo.html_url || '',
    homepage: repo.homepage || '',
    language: repo.language || 'Unknown',
    stars: Number(repo.stargazers_count || 0),
    forks: Number(repo.forks_count || 0),
    topics: Array.isArray(repo.topics) ? repo.topics : [],
    updatedAt: repo.updated_at || '',
  }));
}

export async function fetchGitHubOpenSourceOpportunities(topic = '') {
  const q = topic
    ? `${encodeURIComponent(topic)}+good-first-issues:>3+stars:>200`
    : 'good-first-issues:>5+stars:>1000';
  const url = `https://api.github.com/search/repositories?q=${q}&sort=updated&per_page=8`;
  try {
    const data = await fetchJsonWithTimeout(url, {
      Accept: 'application/vnd.github+json',
    });
    const items = Array.isArray(data?.items) ? data.items : [];
    return items.map((repo: any) => ({
      externalId: `gh_oss_${repo.id}`,
      title: `Contribute to ${repo.full_name}`,
      organizer: repo.owner?.login || 'Open Source',
      platform: 'GitHub',
      category: 'Open-Source Programs',
      location: 'Remote',
      isRemote: true,
      deadline: 'Rolling',
      difficulty: repo.stargazers_count > 10000 ? 'Advanced' : 'Intermediate',
      requiredSkills: [repo.language, ...(Array.isArray(repo.topics) ? repo.topics.slice(0, 3) : [])].filter(Boolean),
      eligibility: 'Open to all developers with Git & PR workflow knowledge',
      description: repo.description || 'Active open-source repository welcoming first-time contributors.',
      url: `${repo.html_url}/contribute`,
      sourceMode: 'live_api' as const,
    }));
  } catch (error) {
    console.warn('GitHub OSS search fallback:', error);
    return [];
  }
}

export interface ExternalJobListing {
  externalId: string;
  company: string;
  role: string;
  source: string;
  location: string;
  workMode: string;
  jobType: string;
  salary: string;
  url: string;
  description: string;
  requiredSkills: string[];
  publishedAt: string;
}

function stripHtml(html: string): string {
  return (html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function fetchExternalJobs(query = '', jobTypeFilter = ''): Promise<{
  jobs: ExternalJobListing[];
  sourcesStatus: { source: string; status: 'live' | 'unavailable'; count: number }[];
}> {
  const qLower = query.trim().toLowerCase();
  const sourcesStatus: { source: string; status: 'live' | 'unavailable'; count: number }[] = [];
  const allJobs: ExternalJobListing[] = [];

  const remotiveUrl = qLower
    ? `https://remotive.com/api/remote-jobs?search=${encodeURIComponent(query)}&limit=20`
    : 'https://remotive.com/api/remote-jobs?limit=25';

  const [remotiveRes, arbeitnowRes, museRes] = await Promise.allSettled([
    fetchJsonWithTimeout(remotiveUrl),
    fetchJsonWithTimeout('https://www.arbeitnow.com/api/job-board-api'),
    fetchJsonWithTimeout('https://www.themuse.com/api/public/jobs?page=1'),
  ]);

  if (remotiveRes.status === 'fulfilled' && Array.isArray(remotiveRes.value?.jobs)) {
    const items = remotiveRes.value.jobs.map((j: any) => ({
      externalId: `remotive_${j.id}`,
      company: j.company_name || 'Company',
      role: j.title || 'Software Role',
      source: 'Remotive',
      location: j.candidate_required_location || 'Worldwide Remote',
      workMode: 'Remote',
      jobType: /intern/i.test(j.title || '') || /intern/i.test(j.job_type || '') ? 'Internship' : 'Full-Time',
      salary: j.salary || 'Not disclosed',
      url: j.url || 'https://remotive.com',
      description: stripHtml(j.description || '').slice(0, 600),
      requiredSkills: Array.isArray(j.tags) ? j.tags.slice(0, 6) : [],
      publishedAt: (j.publication_date || '').slice(0, 10),
    }));
    allJobs.push(...items);
    sourcesStatus.push({ source: 'Remotive Public API', status: 'live', count: items.length });
  } else {
    sourcesStatus.push({ source: 'Remotive Public API', status: 'unavailable', count: 0 });
  }

  if (arbeitnowRes.status === 'fulfilled' && Array.isArray(arbeitnowRes.value?.data)) {
    const items = arbeitnowRes.value.data.slice(0, 25).map((j: any) => ({
      externalId: `arbeitnow_${j.slug}`,
      company: j.company_name || 'Company',
      role: j.title || 'Role',
      source: 'Arbeitnow',
      location: j.location || 'Remote / Europe',
      workMode: j.remote ? 'Remote' : 'On-site',
      jobType:
        /intern|working student|werkstudent/i.test(j.title || '') ||
        (Array.isArray(j.job_types) && j.job_types.some((t: string) => /intern/i.test(t)))
          ? 'Internship'
          : 'Full-Time',
      salary: 'Not disclosed',
      url: j.url || 'https://www.arbeitnow.com',
      description: stripHtml(j.description || '').slice(0, 600),
      requiredSkills: Array.isArray(j.tags) ? j.tags.slice(0, 6) : [],
      publishedAt: j.created_at ? new Date(j.created_at * 1000).toISOString().slice(0, 10) : '',
    }));
    allJobs.push(...items);
    sourcesStatus.push({ source: 'Arbeitnow Job API', status: 'live', count: items.length });
  } else {
    sourcesStatus.push({ source: 'Arbeitnow Job API', status: 'unavailable', count: 0 });
  }

  if (museRes.status === 'fulfilled' && Array.isArray(museRes.value?.results)) {
    const items = museRes.value.results.slice(0, 20).map((j: any) => ({
      externalId: `themuse_${j.id}`,
      company: j.company?.name || 'Company',
      role: j.name || 'Role',
      source: 'The Muse',
      location: j.locations?.[0]?.name || 'Flexible',
      workMode: /remote/i.test(j.locations?.[0]?.name || '') ? 'Remote' : 'Hybrid / On-site',
      jobType:
        j.levels?.some((l: any) => /intern/i.test(l.name || '')) || /intern/i.test(j.name || '')
          ? 'Internship'
          : 'Full-Time',
      salary: 'Not disclosed',
      url: j.refs?.landing_page || 'https://www.themuse.com/jobs',
      description: stripHtml(j.contents || '').slice(0, 600),
      requiredSkills: Array.isArray(j.categories) ? j.categories.map((c: any) => c.name).slice(0, 5) : [],
      publishedAt: (j.publication_date || '').slice(0, 10),
    }));
    allJobs.push(...items);
    sourcesStatus.push({ source: 'The Muse Public API', status: 'live', count: items.length });
  } else {
    sourcesStatus.push({ source: 'The Muse Public API', status: 'unavailable', count: 0 });
  }

  let filtered = allJobs;
  if (qLower) {
    const tokens = qLower.split(/\s+/).filter(Boolean);
    const matching = filtered.filter((j) => {
      const haystack = `${j.role} ${j.company} ${j.description} ${j.requiredSkills.join(' ')}`.toLowerCase();
      return tokens.some((t) => haystack.includes(t));
    });
    if (matching.length > 0) filtered = matching;
  }

  if (jobTypeFilter && jobTypeFilter !== 'All') {
    filtered = filtered.filter((j) => j.jobType.toLowerCase() === jobTypeFilter.toLowerCase());
  }

  return { jobs: filtered.slice(0, 40), sourcesStatus };
}

export async function fetchMicrosoftLearnResources(query = 'azure developer') {
  try {
    const data = await fetchJsonWithTimeout(
      'https://learn.microsoft.com/api/catalog/?locale=en-us&type=learningPaths',
      {},
      7000
    );
    const paths = Array.isArray(data?.learningPaths) ? data.learningPaths : [];
    const qLower = query.toLowerCase();
    const tokens = qLower.split(/\s+/).filter(Boolean);
    const matched = paths
      .filter((lp: any) => {
        if (!tokens.length) return true;
        const text = `${lp.title || ''} ${lp.summary || ''} ${(lp.products || []).join(' ')} ${(lp.roles || []).join(' ')}`.toLowerCase();
        return tokens.some((t) => text.includes(t));
      })
      .slice(0, 8);

    return matched.map((lp: any) => ({
      title: lp.title || 'Microsoft Learn Path',
      platform: 'Microsoft Learn',
      url: lp.url || 'https://learn.microsoft.com/en-us/training/',
      category: 'course',
      targetSkill: lp.roles?.[0] || lp.products?.[0] || 'Cloud & Engineering',
      totalHours: Math.max(1, Math.round((lp.duration_in_minutes || 120) / 60)),
      summary: lp.summary || 'Official Microsoft Learn training path.',
      sourceMode: 'official_api' as const,
    }));
  } catch (error) {
    console.warn('Microsoft Learn catalog fallback:', error);
    return [];
  }
}

export function getVerifiedLearningCatalog(query = '', platformFilter = 'All') {
  const verifiedPlatforms = [
    {
      title: 'Responsive Web Design & JavaScript Algorithms',
      platform: 'freeCodeCamp',
      url: 'https://www.freecodecamp.org/learn/',
      category: 'certification',
      targetSkill: 'JavaScript',
      totalHours: 300,
      summary: 'Interactive full-stack web engineering curriculum with verified certificates.',
      sourceMode: 'verified_directory' as const,
    },
    {
      title: 'Machine Learning, Pandas & Intro to Deep Learning',
      platform: 'Kaggle Learn',
      url: 'https://www.kaggle.com/learn',
      category: 'course',
      targetSkill: 'Machine Learning',
      totalHours: 24,
      summary: 'Hands-on Python, SQL, Data Visualization, and ML micro-courses.',
      sourceMode: 'verified_directory' as const,
    },
    {
      title: 'Google Cloud Computing Foundations & GenAI Paths',
      platform: 'Google Cloud Skills Boost',
      url: 'https://www.cloudskillsboost.google/catalog',
      category: 'certification',
      targetSkill: 'Cloud Engineering',
      totalHours: 40,
      summary: 'Official Google Cloud labs, Kubernetes, and Vertex AI skill badges.',
      sourceMode: 'verified_directory' as const,
    },
    {
      title: 'AWS Cloud Practitioner & Solutions Architect Essentials',
      platform: 'AWS Skill Builder',
      url: 'https://explore.skillbuilder.aws/learn',
      category: 'certification',
      targetSkill: 'AWS',
      totalHours: 35,
      summary: 'Official AWS digital training and hands-on cloud architecture labs.',
      sourceMode: 'verified_directory' as const,
    },
    {
      title: 'Introduction to Cybersecurity & Networking Essentials',
      platform: 'Cisco Networking Academy',
      url: 'https://www.netacad.com/catalogs/learn',
      category: 'certification',
      targetSkill: 'Cybersecurity',
      totalHours: 30,
      summary: 'Industry-recognized networking, Linux, and security fundamentals.',
      sourceMode: 'verified_directory' as const,
    },
    {
      title: 'CS50 & Computer Science Specializations',
      platform: 'edX',
      url: `https://www.edx.org/search?q=${encodeURIComponent(query || 'computer science')}`,
      category: 'course',
      targetSkill: 'Computer Science',
      totalHours: 60,
      summary: 'University-grade courses from Harvard, MIT, and Stanford on edX.',
      sourceMode: 'verified_directory' as const,
    },
    {
      title: `Search "${query || 'Software & AI'}" Specializations`,
      platform: 'Coursera',
      url: `https://www.coursera.org/search?query=${encodeURIComponent(query || 'software engineering')}`,
      category: 'course',
      targetSkill: query || 'Software Engineering',
      totalHours: 32,
      summary: 'Direct discovery on Coursera for university & industry certificates.',
      sourceMode: 'verified_directory' as const,
    },
    {
      title: `Explore "${query || 'Full-Stack & System Design'}" Courses`,
      platform: 'Udemy',
      url: `https://www.udemy.com/courses/search/?q=${encodeURIComponent(query || 'system design')}`,
      category: 'course',
      targetSkill: query || 'Full-Stack',
      totalHours: 20,
      summary: 'Project-based practitioner courses on Udemy.',
      sourceMode: 'verified_directory' as const,
    },
    {
      title: 'Interactive Coding & Data Paths',
      platform: 'Codecademy',
      url: `https://www.codecademy.com/search?query=${encodeURIComponent(query || 'python')}`,
      category: 'course',
      targetSkill: query || 'Python',
      totalHours: 25,
      summary: 'Browser-based interactive coding exercises and career paths.',
      sourceMode: 'verified_directory' as const,
    },
    {
      title: 'Open Technical Lectures & System Design Playlists',
      platform: 'YouTube',
      url: `https://www.youtube.com/results?search_query=${encodeURIComponent((query || 'system design') + ' full course')}`,
      category: 'tutorial',
      targetSkill: query || 'Engineering',
      totalHours: 12,
      summary: 'Curated free video lectures and engineering walkthroughs.',
      sourceMode: 'verified_directory' as const,
    },
  ];

  if (platformFilter && platformFilter !== 'All') {
    return verifiedPlatforms.filter((c) => c.platform.toLowerCase() === platformFilter.toLowerCase());
  }
  return verifiedPlatforms;
}

export async function discoverLiveOpportunities(category = '', query = '') {
  const [githubOss, grounded] = await Promise.all([
    fetchGitHubOpenSourceOpportunities(query),
    searchGroundedOpportunities(category, query),
  ]);
  return [...githubOss, ...grounded];
}

async function searchGroundedOpportunities(category = '', query = '') {
  if (!process.env.GEMINI_API_KEY) return [];
  try {
    const prompt = `Find 6 currently active or upcoming real-world student developer opportunities (hackathons, open-source programs, fellowships, scholarships, or coding competitions)${
      category && category !== 'All' ? ` specifically in category "${category}"` : ''
    }${query ? ` related to "${query}"` : ''} from official platforms like Devpost, MLH, Unstop, Kaggle, Devfolio, Google Developer Groups, or major open-source organizations. Only include real programs with accurate official URLs.`;

    const response = await generateContentResilient(
      {
        contents: prompt,
        config: {
          tools: [{ googleSearch: {} }],
        },
      },
      18000
    );

    const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    const groundedUrls = chunks
      .map((c: any) => ({
        uri: c.web?.uri || '',
        title: c.web?.title || '',
      }))
      .filter((c: any) => c.uri.startsWith('http'));

    if (!groundedUrls.length) return [];

    // Structure the grounded findings cleanly using a fast JSON extraction pass over the grounded text + URLs
    const structured = await generateContentResilient(
      {
        contents: `Convert the following search summary and verified URLs into structured opportunity items. Use ONLY the provided verified URLs and facts; if a deadline is not stated, write "Check official page".\n\nSummary:\n${response.text || ''}\n\nVerified URLs:\n${JSON.stringify(groundedUrls.slice(0, 10))}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                organizer: { type: Type.STRING },
                platform: { type: Type.STRING },
                category: { type: Type.STRING },
                location: { type: Type.STRING },
                isRemote: { type: Type.BOOLEAN },
                deadline: { type: Type.STRING },
                difficulty: { type: Type.STRING },
                requiredSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
                eligibility: { type: Type.STRING },
                description: { type: Type.STRING },
                url: { type: Type.STRING },
              },
              required: ['title', 'platform', 'category', 'url'],
            },
          },
        },
      },
      18000
    );

    const parsed = JSON.parse(structured.text || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item: any) => typeof item.url === 'string' && item.url.startsWith('http'))
      .map((item: any, idx: number) => ({
        externalId: `search_opp_${Date.now()}_${idx}`,
        title: item.title,
        organizer: item.organizer || item.platform,
        platform: item.platform || 'Web',
        category: item.category || 'Hackathons',
        location: item.location || 'Remote',
        isRemote: item.isRemote ?? true,
        deadline: item.deadline || 'Check official page',
        difficulty: item.difficulty || 'Intermediate',
        requiredSkills: Array.isArray(item.requiredSkills) ? item.requiredSkills : [],
        eligibility: item.eligibility || 'See official listing',
        description: item.description || '',
        url: item.url,
        sourceMode: 'web_grounded' as const,
      }));
  } catch (error) {
    console.warn('Grounded opportunities search failed gracefully:', error);
    return [];
  }
}

export function getOpportunityEcosystemLaunchers(query = '') {
  const q = encodeURIComponent(query || 'software ai');
  return [
    { platform: 'Devpost', category: 'Hackathons', url: `https://devpost.com/hackathons?search=${q}`, note: 'Global student & AI hackathons' },
    { platform: 'MLH', category: 'Hackathons', url: 'https://mlh.io/seasons/2026/events', note: 'Major League Hacking official season' },
    { platform: 'Unstop', category: 'Competitions', url: `https://unstop.com/hackathons?search=${q}`, note: 'Campus competitions & hiring challenges' },
    { platform: 'Devfolio', category: 'Hackathons', url: 'https://devfolio.co/hackathons', note: 'Developer & Web3/AI hackathons' },
    { platform: 'HackerEarth', category: 'Coding Competitions', url: 'https://www.hackerearth.com/challenges/', note: 'Algorithmic & hiring challenges' },
    { platform: 'Kaggle', category: 'Competitions', url: 'https://www.kaggle.com/competitions', note: 'Data science & ML competitions' },
    { platform: 'Google Developer Groups', category: 'Technical Events', url: 'https://gdg.community.dev/events/', note: 'Local developer chapters & workshops' },
    { platform: 'Wellfound', category: 'Internships', url: 'https://wellfound.com/jobs', note: 'Early-stage startup roles & internships' },
  ];
}

export function getJobEcosystemLaunchers(role = '', location = '') {
  const q = encodeURIComponent(role || 'software engineer intern');
  const loc = encodeURIComponent(location || 'Remote');
  return [
    { platform: 'LinkedIn Jobs', url: `https://www.linkedin.com/jobs/search/?keywords=${q}&location=${loc}` },
    { platform: 'Indeed', url: `https://www.indeed.com/jobs?q=${q}&l=${loc}` },
    { platform: 'Wellfound', url: `https://wellfound.com/role/l/${q}` },
    { platform: 'Y Combinator Jobs', url: `https://www.workatastartup.com/jobs?query=${q}` },
    { platform: 'Internshala', url: `https://internshala.com/internships/keywords-${q}/` },
    { platform: 'Naukri', url: `https://www.naukri.com/${q.replace(/%20/g, '-')}-jobs` },
    { platform: 'Foundit', url: `https://www.foundit.in/srp/results?query=${q}` },
    { platform: 'Glassdoor', url: `https://www.glassdoor.com/Job/jobs.htm?sc.keyword=${q}` },
  ];
}