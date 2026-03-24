import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Search, MapPin, BriefcaseBusiness, Wallet, Laptop, Bookmark, BookmarkCheck, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { listResumes } from "@/lib/mongo-data";
import { listSavedJobs, saveJob, searchJobs, unsaveJob, type JobListing } from "@/lib/jobs";
import { useAuth } from "@/lib/auth";

const PAGE_SIZE = 9;

const JobsPage = () => {
  const { user } = useAuth();
  const [resumes, setResumes] = useState<{ id: string; file_name: string; extracted_text: string | null }[]>([]);
  const [selectedResumeId, setSelectedResumeId] = useState("");
  const [targetRole, setTargetRole] = useState("Frontend Developer");
  const [query, setQuery] = useState("");
  const [location, setLocation] = useState("");
  const [experience, setExperience] = useState("");
  const [salaryMin, setSalaryMin] = useState("");
  const [remoteOnly, setRemoteOnly] = useState(false);
  const [jobs, setJobs] = useState<JobListing[]>([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [extractedSkills, setExtractedSkills] = useState<string[]>([]);

  useEffect(() => {
    if (!user) return;

    const load = async () => {
      try {
        const [resumesData, savedData] = await Promise.all([listResumes(), listSavedJobs()]);
        setResumes(resumesData ?? []);
        if (resumesData?.[0]) setSelectedResumeId(resumesData[0].id);

        const savedIds = new Set(savedData.map((job) => job.jobCacheId));
        setJobs((prev) => prev.map((job) => ({ ...job, isSaved: savedIds.has(job.jobCacheId) })));
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Failed to load jobs data");
      }
    };

    void load();
  }, [user]);

  const runSearch = async (pageNumber: number) => {
    if (!selectedResumeId) {
      toast.error("Please select a resume first.");
      return;
    }

    const resume = resumes.find((item) => item.id === selectedResumeId);
    if (!resume?.extracted_text) {
      toast.error("Selected resume has no extracted text. Please upload again.");
      return;
    }

    setLoading(true);
    try {
      const data = await searchJobs({
        resumeText: resume.extracted_text,
        targetRole,
        query,
        location,
        experience,
        salaryMin: salaryMin ? Number(salaryMin) : undefined,
        remoteOnly,
        page: pageNumber,
        pageSize: PAGE_SIZE,
      });

      setJobs(data.jobs);
      setPage(data.page);
      setTotalPages(data.totalPages);
      setTotal(data.total);
      setExtractedSkills(data.extractedSkills);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Job search failed");
    } finally {
      setLoading(false);
    }
  };

  const pagination = useMemo(() => {
    const windowSize = 5;
    const half = Math.floor(windowSize / 2);
    let start = Math.max(1, page - half);
    let end = Math.min(totalPages, start + windowSize - 1);
    if (end - start < windowSize - 1) start = Math.max(1, end - windowSize + 1);
    return Array.from({ length: end - start + 1 }, (_, i) => start + i);
  }, [page, totalPages]);

  return (
    <div className="row g-3 animate-fade-in">
      <div className="col-12 col-xl-3">
        <div className="app-card p-3">
          <p className="text-muted text-uppercase small mb-2">AI Job Finder</p>
          <h1 className="h5 fw-black mb-3">Search Filters</h1>

          <div className="d-grid gap-2">
            <label className="small fw-semibold">Resume</label>
            <select
              className="h-10 w-full rounded-md border border-input bg-background/70 px-3 text-sm text-foreground"
              value={selectedResumeId}
              onChange={(e) => setSelectedResumeId(e.target.value)}
            >
              <option value="">Select resume</option>
              {resumes.map((resume) => (
                <option key={resume.id} value={resume.id}>
                  {resume.file_name}
                </option>
              ))}
            </select>

            <label className="small fw-semibold mt-1">Target role</label>
            <input
              className="h-10 w-full rounded-md border border-input bg-background/70 px-3 text-sm text-foreground"
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              placeholder="e.g. Data Analyst"
            />

            <label className="small fw-semibold mt-1">Search keywords</label>
            <input
              className="h-10 w-full rounded-md border border-input bg-background/70 px-3 text-sm text-foreground"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="React, SQL, Python..."
            />

            <label className="small fw-semibold mt-1">Location</label>
            <input
              className="h-10 w-full rounded-md border border-input bg-background/70 px-3 text-sm text-foreground"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Bangalore, Remote"
            />

            <label className="small fw-semibold mt-1">Experience</label>
            <select
              className="h-10 w-full rounded-md border border-input bg-background/70 px-3 text-sm text-foreground"
              value={experience}
              onChange={(e) => setExperience(e.target.value)}
            >
              <option value="">Any</option>
              <option value="0-1">0-1 years</option>
              <option value="1-3">1-3 years</option>
              <option value="3-5">3-5 years</option>
              <option value="5+">5+ years</option>
            </select>

            <label className="small fw-semibold mt-1">Minimum salary</label>
            <input
              className="h-10 w-full rounded-md border border-input bg-background/70 px-3 text-sm text-foreground"
              type="number"
              min={0}
              value={salaryMin}
              onChange={(e) => setSalaryMin(e.target.value)}
              placeholder="500000"
            />

            <label className="d-flex align-items-center gap-2 mt-1">
              <input
                type="checkbox"
                checked={remoteOnly}
                onChange={(e) => setRemoteOnly(e.target.checked)}
                className="form-check-input"
              />
              <span className="small fw-semibold">Remote jobs only</span>
            </label>

            <Button variant="hero" disabled={loading} onClick={() => void runSearch(1)}>
              {loading ? "Searching..." : "Find Jobs"}
            </Button>
          </div>
        </div>
      </div>

      <div className="col-12 col-xl-9">
        <div className="app-card p-3 mb-3 d-grid gap-2">
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
            <div>
              <h2 className="h5 mb-1 fw-bold">Matching Jobs</h2>
              <p className="mb-0 text-muted small">{total} jobs found • Page {page} of {totalPages}</p>
            </div>
            <div className="d-flex align-items-center gap-2 text-sm text-muted">
              <Search size={14} />
              Free API sources (Arbeitnow + Remotive)
            </div>
          </div>

          {extractedSkills.length > 0 && (
            <div className="d-flex flex-wrap gap-2">
              {extractedSkills.slice(0, 10).map((skill) => (
                <span key={skill} className="rounded-pill border border-border bg-secondary px-2 py-1 small">
                  {skill}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="row g-3">
          {jobs.map((job) => (
            <div key={job.id} className="col-12 col-lg-6">
              <div className="app-card p-3 h-100 d-flex flex-column gap-3">
                <div className="d-flex justify-content-between align-items-start gap-2">
                  <div className="d-flex gap-2 align-items-start">
                    {job.companyLogo ? (
                      <img
                        src={job.companyLogo}
                        alt={`${job.companyName} logo`}
                        className="rounded-3 border border-border"
                        width={44}
                        height={44}
                        loading="lazy"
                      />
                    ) : (
                      <div className="rounded-3 border border-border bg-secondary d-flex align-items-center justify-content-center" style={{ width: 44, height: 44 }}>
                        <BriefcaseBusiness size={18} />
                      </div>
                    )}
                    <div>
                      <h3 className="h6 mb-1 fw-bold">{job.jobTitle}</h3>
                      <p className="mb-0 text-muted small">{job.companyName}</p>
                    </div>
                  </div>
                  <span className="rounded-pill border border-primary/50 bg-primary/20 px-2 py-1 small fw-bold">
                    {job.matchPercentage}% match
                  </span>
                </div>

                <div className="d-grid gap-1 small text-muted">
                  <div className="d-flex align-items-center gap-2"><MapPin size={14} /> {job.location || "Not specified"}</div>
                  <div className="d-flex align-items-center gap-2"><Wallet size={14} /> {job.salary || "Not disclosed"}</div>
                  <div className="d-flex align-items-center gap-2"><BriefcaseBusiness size={14} /> {job.experience || "Any experience"}</div>
                  <div className="d-flex align-items-center gap-2"><Laptop size={14} /> {job.isRemote ? "Remote" : "On-site / Hybrid"}</div>
                </div>

                <p className="small text-muted mb-0">{job.matchReason}</p>

                <div className="d-flex flex-wrap gap-2">
                  {job.requiredSkills.slice(0, 6).map((skill) => (
                    <span key={`${job.id}-${skill}`} className="rounded-pill border border-border bg-background px-2 py-1 small">
                      {skill}
                    </span>
                  ))}
                </div>

                <div className="mt-auto d-flex gap-2 flex-wrap">
                  <Button asChild variant="hero" size="sm">
                    <a href={job.jobLink} target="_blank" rel="noreferrer">
                      Apply Now <ExternalLink size={14} />
                    </a>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={async () => {
                      try {
                        if (job.isSaved) {
                          await unsaveJob(job.jobCacheId);
                          setJobs((prev) => prev.map((item) => (item.jobCacheId === job.jobCacheId ? { ...item, isSaved: false } : item)));
                          toast.success("Removed from saved jobs");
                          return;
                        }

                        await saveJob(job.jobCacheId);
                        setJobs((prev) => prev.map((item) => (item.jobCacheId === job.jobCacheId ? { ...item, isSaved: true } : item)));
                        toast.success("Job saved");
                      } catch (error) {
                        toast.error(error instanceof Error ? error.message : "Failed to save job");
                      }
                    }}
                  >
                    {job.isSaved ? <BookmarkCheck size={14} /> : <Bookmark size={14} />}
                    {job.isSaved ? "Saved" : "Save Job"}
                  </Button>
                </div>
              </div>
            </div>
          ))}

          {!loading && jobs.length === 0 && (
            <div className="col-12">
              <div className="app-card p-4 text-center">
                <h3 className="h5 mb-2">No jobs found</h3>
                <p className="text-muted mb-0">Try another role, location, or keywords to broaden results.</p>
              </div>
            </div>
          )}
        </div>

        {totalPages > 1 && (
          <div className="app-card p-3 mt-3 d-flex justify-content-center align-items-center gap-2 flex-wrap">
            <Button variant="outline" size="sm" disabled={page <= 1 || loading} onClick={() => void runSearch(page - 1)}>
              Previous
            </Button>
            {pagination.map((pageNumber) => (
              <Button
                key={pageNumber}
                variant={pageNumber === page ? "hero" : "outline"}
                size="sm"
                disabled={loading}
                onClick={() => void runSearch(pageNumber)}
              >
                {pageNumber}
              </Button>
            ))}
            <Button variant="outline" size="sm" disabled={page >= totalPages || loading} onClick={() => void runSearch(page + 1)}>
              Next
            </Button>
          </div>
        )}
      </div>
    </div>
  );
};

export default JobsPage;
