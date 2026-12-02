import React, { useEffect, useState } from 'react';
import { ArrowLeft, ExternalLink, GitBranch, GraduationCap, Star } from 'lucide-react';

interface PublicPortfolioProps {
  slug: string;
  onBack?: () => void;
}

export function PublicPortfolioView({ slug, onBack }: PublicPortfolioProps) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    fetch(`/api/portfolio/${encodeURIComponent(slug)}`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Portfolio not found');
        setData(json);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [slug]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FFFFFF] dark:bg-[#0A0A0A] flex items-center justify-center p-8">
        <div className="w-full max-w-4xl space-y-4 animate-pulse">
          <div className="h-10 w-64 bg-[#F7F3EF] dark:bg-[#151515] rounded-lg" />
          <div className="h-32 w-full bg-[#F7F3EF] dark:bg-[#151515] rounded-xl" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#FFFFFF] dark:bg-[#0A0A0A] text-[#211A16] dark:text-white flex flex-col items-center justify-center p-8 text-center">
        <h1 className="font-display text-2xl font-bold mb-2">Portfolio unavailable</h1>
        <p className="text-sm text-[#82766E] dark:text-[#A0A0A0] mb-6">{error || 'Candidate not found.'}</p>
        {onBack && (
          <button
            onClick={onBack}
            className="px-4 py-2 rounded-lg bg-[#5C3825] dark:bg-[#FFD600] text-white dark:text-[#0A0A0A] text-sm font-medium"
          >
            Return to CareerOS
          </button>
        )}
      </div>
    );
  }

  const { candidate, skills, projects, certifications } = data;

  return (
    <div className="min-h-screen bg-[#FFFFFF] dark:bg-[#0A0A0A] text-[#211A16] dark:text-[#FFFFFF] py-10 px-4 sm:px-8">
      <div className="max-w-5xl mx-auto space-y-10">
        {onBack && (
          <button
            onClick={onBack}
            className="inline-flex items-center gap-2 text-xs font-medium text-[#82766E] dark:text-[#A0A0A0] hover:text-[#211A16] dark:hover:text-white"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to CareerOS Workspace
          </button>
        )}

        {/* Header */}
        <header className="flex flex-col sm:flex-row sm:items-center gap-6 pb-8 border-b border-[#E7DDD4] dark:border-[#292929]">
          <img
            src={candidate.avatarUrl || '/src/assets/images/careeros_default_avatar_1796206135338.jpg'}
            alt={candidate.name}
            referrerPolicy="no-referrer"
            className="w-20 h-20 rounded-xl object-cover border border-[#E7DDD4] dark:border-[#292929]"
          />
          <div className="space-y-1.5">
            <p className="text-xs font-mono text-[#5C3825] dark:text-[#FFD600]">
              {candidate.targetRole || 'Candidate Portfolio'}
            </p>
            <h1 className="font-display text-3xl font-bold tracking-tight">{candidate.name}</h1>
            {candidate.headline && (
              <p className="text-sm text-[#211A16] dark:text-white/90">{candidate.headline}</p>
            )}
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#82766E] dark:text-[#A0A0A0] pt-1">
              {candidate.university && (
                <span className="inline-flex items-center gap-1">
                  <GraduationCap className="w-3.5 h-3.5" /> {candidate.university}
                </span>
              )}
              {candidate.degree && (
                <>
                  <span>·</span>
                  <span>{candidate.degree} {candidate.branch}</span>
                </>
              )}
              {candidate.academicYear && (
                <>
                  <span>·</span>
                  <span>{candidate.academicYear}</span>
                </>
              )}
            </div>
          </div>
        </header>

        {candidate.bio && (
          <section>
            <h2 className="font-display text-sm font-semibold text-[#82766E] dark:text-[#A0A0A0] mb-2">
              About
            </h2>
            <p className="text-base leading-relaxed max-w-3xl">{candidate.bio}</p>
          </section>
        )}

        {/* Skills */}
        <section>
          <h2 className="font-display text-lg font-semibold mb-4">Verified Skills &amp; Stack</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {skills.map((s: any) => (
              <div
                key={s.id}
                className="p-3 rounded-lg border border-[#E7DDD4] dark:border-[#292929] bg-[#F7F3EF] dark:bg-[#151515]"
              >
                <p className="text-sm font-medium truncate">{s.name}</p>
                <p className="text-xs font-mono text-[#82766E] dark:text-[#A0A0A0] mt-1">
                  {s.category}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Featured Projects */}
        <section>
          <h2 className="font-display text-lg font-semibold mb-4">Featured Projects</h2>
          <div className="grid md:grid-cols-2 gap-4">
            {projects.map((p: any) => (
              <article
                key={p.id}
                className="p-5 rounded-xl border border-[#E7DDD4] dark:border-[#292929] bg-[#F7F3EF] dark:bg-[#151515] flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-[#82766E] dark:text-[#A0A0A0] mb-2">
                    <span>{p.category} · {p.status}</span>
                    {p.stars > 0 && (
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Star className="w-3 h-3 text-[#FFD600]" /> {p.stars}
                      </span>
                    )}
                  </div>
                  <h3 className="font-display text-base font-semibold mb-1.5">{p.title}</h3>
                  <p className="text-sm text-[#82766E] dark:text-[#A0A0A0] leading-relaxed mb-4">
                    {p.description}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-mono text-[#82766E] dark:text-[#A0A0A0] mb-3">
                    {(p.techStack || []).join(' · ')}
                  </p>
                  <div className="flex items-center gap-4 text-xs font-medium">
                    {p.repoUrl && (
                      <a
                        href={p.repoUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[#5C3825] dark:text-[#FFD600] hover:underline"
                      >
                        <GitBranch className="w-3.5 h-3.5" /> Source Repository
                      </a>
                    )}
                    {p.liveUrl && (
                      <a
                        href={p.liveUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 hover:underline"
                      >
                        <ExternalLink className="w-3.5 h-3.5" /> Live Demo
                      </a>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

        {certifications.length > 0 && (
          <section>
            <h2 className="font-display text-lg font-semibold mb-3">Completed Certifications</h2>
            <div className="divide-y divide-[#E7DDD4] dark:divide-[#292929] border border-[#E7DDD4] dark:border-[#292929] rounded-xl bg-[#F7F3EF] dark:bg-[#151515]">
              {certifications.map((c: any) => (
                <div key={c.id} className="p-4 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium">{c.title}</p>
                    <p className="text-xs text-[#82766E] dark:text-[#A0A0A0]">{c.platform}</p>
                  </div>
                  {(c.credentialUrl || c.url) && (
                    <a
                      href={c.credentialUrl || c.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-medium text-[#5C3825] dark:text-[#FFD600] hover:underline whitespace-nowrap"
                    >
                      Verify Credential
                    </a>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        <footer className="pt-8 border-t border-[#E7DDD4] dark:border-[#292929] text-xs text-[#82766E] dark:text-[#A0A0A0]">
          Built with CareerOS
        </footer>
      </div>
    </div>
  );
}
