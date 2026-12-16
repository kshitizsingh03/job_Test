import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Heart,
  MessageCircle,
  Bookmark,
  Share2,
  Target,
  FileEdit,
  CheckSquare,
  Square,
  ChevronLeft,
  ChevronRight,
  X,
  Pause,
  Play,
  ArrowUpRight,
  Send,
  PlusCircle,
} from 'lucide-react';
import { STORIES } from '../../data/mock.js';
import { useApp } from '../context/AppContext.jsx';
import GapReportCard from '../components/student/GapReportCard.jsx';
import WeeklyProgressCard from '../components/student/WeeklyProgressCard.jsx';

const FEED_CATEGORIES = ['All', 'Hiring', 'Resume', 'Interview', 'Skills'];

export default function HomePage() {
  const {
    student,
    studentDashboard,
    refreshStudentData,
    toggleTask,
    posts,
    togglePostLike,
    togglePostSave,
    addPostComment,
    publishPresenterPost,
    presenterMode,
    setSelectedJobId,
    addToast,
  } = useApp();

  const navigate = useNavigate();
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [openComments, setOpenComments] = useState({});
  const [commentInputs, setCommentInputs] = useState({});

  // Story Viewer state
  const [activeStoryIndex, setActiveStoryIndex] = useState(null);
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [storyProgress, setStoryProgress] = useState(0);
  const [storyPaused, setStoryPaused] = useState(false);

  // Presenter Mode Create Post state
  const [createTab, setCreateTab] = useState('manual');
  const [manualHeadline, setManualHeadline] = useState('');
  const [manualCaption, setManualCaption] = useState('');
  const [manualCategory, setManualCategory] = useState('Hiring');
  const [manualJobLink, setManualJobLink] = useState('');
  const [manualCompany, setManualCompany] = useState('Veda Systems');
  const [manualLocation, setManualLocation] = useState('Bengaluru, Karnataka');

  const [aiPrompt, setAiPrompt] = useState('');
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiDraft, setAiDraft] = useState(null);

  // Story auto-advance timer
  useEffect(() => {
    if (activeStoryIndex === null || storyPaused) return;
    const interval = setInterval(() => {
      setStoryProgress((prev) => {
        if (prev >= 100) {
          const currentStory = STORIES[activeStoryIndex];
          if (activeSlideIndex < currentStory.slides.length - 1) {
            setActiveSlideIndex((s) => s + 1);
            return 0;
          } else if (activeStoryIndex < STORIES.length - 1) {
            setActiveStoryIndex((i) => i + 1);
            setActiveSlideIndex(0);
            return 0;
          } else {
            setActiveStoryIndex(null);
            return 0;
          }
        }
        return prev + 2;
      });
    }, 100);
    return () => clearInterval(interval);
  }, [activeStoryIndex, activeSlideIndex, storyPaused]);

  const openStory = (idx) => {
    setActiveStoryIndex(idx);
    setActiveSlideIndex(0);
    setStoryProgress(0);
    setStoryPaused(false);
  };

  const nextStorySlide = () => {
    if (activeStoryIndex === null) return;
    const currentStory = STORIES[activeStoryIndex];
    if (activeSlideIndex < currentStory.slides.length - 1) {
      setActiveSlideIndex((s) => s + 1);
      setStoryProgress(0);
    } else if (activeStoryIndex < STORIES.length - 1) {
      setActiveStoryIndex((i) => i + 1);
      setActiveSlideIndex(0);
      setStoryProgress(0);
    } else {
      setActiveStoryIndex(null);
    }
  };

  const prevStorySlide = () => {
    if (activeStoryIndex === null) return;
    if (activeSlideIndex > 0) {
      setActiveSlideIndex((s) => s - 1);
      setStoryProgress(0);
    } else if (activeStoryIndex > 0) {
      const prevIdx = activeStoryIndex - 1;
      setActiveStoryIndex(prevIdx);
      setActiveSlideIndex(STORIES[prevIdx].slides.length - 1);
      setStoryProgress(0);
    }
  };

  const filteredPosts =
    selectedCategory === 'All'
      ? posts
      : posts.filter((p) => p.category === selectedCategory);

  const handleManualPublish = (e) => {
    e.preventDefault();
    if (!manualHeadline.trim() || !manualCaption.trim()) return;
    publishPresenterPost({
      headline: manualHeadline,
      caption: manualCaption,
      category: manualCategory,
      jobLink: manualJobLink,
      company: manualCompany,
      location: manualLocation,
      isAI: false,
    });
    setManualHeadline('');
    setManualCaption('');
    setManualJobLink('');
  };

  const handleGenerateAI = () => {
    if (!aiPrompt.trim()) return;
    setAiGenerating(true);
    setTimeout(() => {
      const lower = aiPrompt.toLowerCase();
      const isJob =
        lower.includes('hire') ||
        lower.includes('hiring') ||
        lower.includes('intern') ||
        lower.includes('developer') ||
        lower.includes('engineer') ||
        lower.includes('job') ||
        lower.includes('lpa');

      setAiDraft({
        headline: isJob
          ? 'Software Engineer Intern opening at Nakshatra AI (Bengaluru)'
          : `Key takeaway: ${aiPrompt.trim().slice(0, 68)}`,
        caption: isJob
          ? `Nakshatra AI is hiring Software Engineer Interns (2026 batch) in Bengaluru with a stipend of INR 32,000/month. Required stack: React, Node.js, SQL, and Data Structures. Easy Apply is open now.`
          : `Actionable breakdown for 3rd-year B.Tech students: focus on measurable project outcomes, clean GitHub documentation, and timed DSA practice to raise your readiness score above 75/100.`,
        category: isJob ? 'Hiring' : 'Skills',
        company: 'Nakshatra AI',
        location: 'Bengaluru, Karnataka',
        jobLink: isJob ? 'https://nakshatra.ai/careers/sde-intern' : '',
      });
      setAiGenerating(false);
    }, 650);
  };

  const handlePublishAIDraft = () => {
    if (!aiDraft) return;
    publishPresenterPost({
      ...aiDraft,
      isAI: true,
    });
    setAiDraft(null);
    setAiPrompt('');
  };

  const completedPlanCount = student.planItems.filter((p) => p.done).length;
  const planPercent = Math.round(
    (student.programDay / student.programTotalDays) * 100
  );

  const trackerSteps = studentDashboard?.tracker || [
    { key: 'profile', label: 'Profile', done: false, isSample: true, value: 'Sample: Complete profile', route: '/resume' },
    { key: 'resume', label: 'Resume', done: false, isSample: true, value: 'Sample: Build or import PDF', route: '/resume' },
    { key: 'ats', label: 'ATS Score', done: false, isSample: true, value: 'Sample: 74/100', route: '/resume' },
    { key: 'aim', label: 'Career Aim', done: false, isSample: true, value: 'Sample: Software Developer', route: '/practice' },
    { key: 'quickTest', label: 'Quick Test', done: false, isSample: true, value: 'Sample: 80% (10 MCQs)', route: '/practice' },
    { key: 'jobsApplied', label: 'Jobs Applied', done: false, isSample: true, value: 'Sample: 1 demo application', route: '/jobs' },
  ];
  const batchNotices = studentDashboard?.batchNotices || [
    { id: 'notice-batch1', batch: 'batch1', title: 'Batch 1 - Nov Job Drives Open', detail: 'Check Batch 1 tab in Jobs for drives and live search.', active: true },
    { id: 'notice-batch2', batch: 'batch2', title: 'Batch 2 - Dec Placement Wave', detail: 'Jobs will be posted in Dec.', active: false },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 lg:px-6 py-5 space-y-5">
      {/* STUDENT TRACKER + BATCH NOTICES */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold tracking-tight text-[#191919] dark:text-[#E9ECEF]">
                STUDENT TRACKER
              </h2>
              <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
                Your live placement readiness progress across all 6 milestones
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/resume')}
              className="px-3 py-1.5 rounded-[6px] bg-[#0A66C2] text-white text-xs font-semibold hover:bg-[#004182] cursor-pointer"
            >
              Update Resume &amp; Aim
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {trackerSteps.map((step) => (
              <button
                key={step.key}
                type="button"
                onClick={() => navigate(step.route || '/')}
                className={`text-left p-3 rounded-[8px] border transition-colors cursor-pointer ${
                  step.done
                    ? 'border-[#057642]/30 bg-[#057642]/[0.05]'
                    : 'border-[#E2E8F0] dark:border-[#2D3238] hover:border-[#0A66C2]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-semibold text-[#191919] dark:text-[#E9ECEF]">
                    {step.label}
                  </span>
                  {step.isSample ? (
                    <span className="px-1.5 py-0.5 rounded bg-[#F3F5F8] dark:bg-[#252A30] text-[9px] font-medium text-[#65676B] dark:text-[#9AA0A6]">
                      sample
                    </span>
                  ) : (
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-semibold ${
                        step.done
                          ? 'bg-[#057642]/15 text-[#057642]'
                          : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {step.done ? 'Done' : 'Pending'}
                    </span>
                  )}
                </div>
                <div className="mt-1.5 text-[11px] text-[#65676B] dark:text-[#9AA0A6] truncate">
                  {step.value}
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-4 bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] p-4 space-y-2.5">
          <div className="text-sm font-bold text-[#191919] dark:text-[#E9ECEF]">
            Placement Batch Notices
          </div>
          {batchNotices.map((notice) => (
            <button
              key={notice.id}
              type="button"
              onClick={() => navigate('/jobs')}
              className="w-full text-left p-3 rounded-[8px] border border-[#E2E8F0] dark:border-[#2D3238] hover:border-[#0A66C2] transition-colors space-y-1 cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#0A66C2] dark:text-[#378FE9]">
                  {notice.title}
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                    notice.active
                      ? 'bg-[#057642]/10 text-[#057642]'
                      : 'bg-[#F3F5F8] dark:bg-[#252A30] text-[#65676B] dark:text-[#9AA0A6]'
                  }`}
                >
                  {notice.active ? 'Live' : 'Upcoming'}
                </span>
              </div>
              <p className="text-[11px] text-[#65676B] dark:text-[#9AA0A6] leading-snug">
                {notice.detail}
              </p>
            </button>
          ))}
        </div>
      </section>

      {/* AI GAP REPORT & 4-WEEK ACTION PLAN */}
      <div className="space-y-4">
        <GapReportCard
          aimProfile={studentDashboard?.aimProfile}
          gapReport={studentDashboard?.gapReport}
          onUpdated={refreshStudentData}
        />
        <WeeklyProgressCard
          weeklyProgress={studentDashboard?.weeklyProgress}
          onUpdated={refreshStudentData}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left/Center Feed Column */}
        <div className="lg:col-span-8 space-y-4">
          {/* Presenter Mode Create Post Panel */}
          {presenterMode && (
            <section
              aria-label="Presenter mode post creator"
              className="bg-white dark:bg-[#1B1F23] border-2 border-[#0A66C2] rounded-[8px] p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E0DFDC] dark:border-[#2D3238]">
                <div className="flex items-center gap-2">
                  <PlusCircle className="w-4 h-4 text-[#0A66C2]" />
                  <h2 className="text-sm font-semibold">
                    Presenter mode: Create post
                  </h2>
                </div>
                <div className="flex items-center gap-1 bg-[#F4F2EE] dark:bg-[#252A30] p-0.5 rounded-full">
                  <button
                    type="button"
                    onClick={() => setCreateTab('manual')}
                    className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                      createTab === 'manual'
                        ? 'bg-white dark:bg-[#1B1F23] text-[#191919] dark:text-[#E9ECEF] border border-[#E0DFDC] dark:border-[#2D3238]'
                        : 'text-[#65676B] dark:text-[#9AA0A6]'
                    }`}
                  >
                    Manual
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreateTab('ai')}
                    className={`px-3 py-1 rounded-full text-xs font-medium flex items-center gap-1 transition-colors ${
                      createTab === 'ai'
                        ? 'bg-white dark:bg-[#1B1F23] text-[#0A66C2] dark:text-[#378FE9] border border-[#E0DFDC] dark:border-[#2D3238]'
                        : 'text-[#65676B] dark:text-[#9AA0A6]'
                    }`}
                  >
                    <FileEdit className="w-3 h-3" />
                    Smart Draft
                  </button>
                </div>
              </div>

              {createTab === 'manual' ? (
                <form onSubmit={handleManualPublish} className="mt-3 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-[#65676B] dark:text-[#9AA0A6] mb-1">
                        Headline
                      </label>
                      <input
                        type="text"
                        required
                        value={manualHeadline}
                        onChange={(e) => setManualHeadline(e.target.value)}
                        placeholder="e.g. Backend Developer Intern at Veda Systems"
                        className="w-full px-3 py-2 text-sm rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F4F2EE]/50 dark:bg-[#111315] focus:outline-none focus:border-[#0A66C2]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#65676B] dark:text-[#9AA0A6] mb-1">
                        Category
                      </label>
                      <select
                        value={manualCategory}
                        onChange={(e) => setManualCategory(e.target.value)}
                        className="w-full px-3 py-2 text-sm rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F4F2EE]/50 dark:bg-[#111315] focus:outline-none focus:border-[#0A66C2]"
                      >
                        <option value="Hiring">Hiring</option>
                        <option value="Resume">Resume</option>
                        <option value="Interview">Interview</option>
                        <option value="Skills">Skills</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#65676B] dark:text-[#9AA0A6] mb-1">
                      Caption
                    </label>
                    <textarea
                      rows={2}
                      required
                      value={manualCaption}
                      onChange={(e) => setManualCaption(e.target.value)}
                      placeholder="Write concise details for students..."
                      className="w-full px-3 py-2 text-sm rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F4F2EE]/50 dark:bg-[#111315] focus:outline-none focus:border-[#0A66C2]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#65676B] dark:text-[#9AA0A6] mb-1">
                        Job link (optional)
                      </label>
                      <input
                        type="url"
                        value={manualJobLink}
                        onChange={(e) => setManualJobLink(e.target.value)}
                        placeholder="https://..."
                        className="w-full px-3 py-2 text-xs rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F4F2EE]/50 dark:bg-[#111315] focus:outline-none focus:border-[#0A66C2]"
                      />
                    </div>
                    {manualCategory === 'Hiring' && (
                      <>
                        <div>
                          <label className="block text-xs font-medium text-[#65676B] dark:text-[#9AA0A6] mb-1">
                            Company
                          </label>
                          <input
                            type="text"
                            value={manualCompany}
                            onChange={(e) => setManualCompany(e.target.value)}
                            className="w-full px-3 py-2 text-xs rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F4F2EE]/50 dark:bg-[#111315] focus:outline-none focus:border-[#0A66C2]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#65676B] dark:text-[#9AA0A6] mb-1">
                            Location
                          </label>
                          <input
                            type="text"
                            value={manualLocation}
                            onChange={(e) => setManualLocation(e.target.value)}
                            className="w-full px-3 py-2 text-xs rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F4F2EE]/50 dark:bg-[#111315] focus:outline-none focus:border-[#0A66C2]"
                          />
                        </div>
                      </>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
                      {manualCategory === 'Hiring' || manualJobLink
                        ? 'Publishing will also fire a job notification and Job Alerts card.'
                        : 'Publishes immediately to the top of the feed.'}
                    </span>
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-full bg-[#0A66C2] text-white text-xs font-semibold hover:bg-[#004182] transition-colors"
                    >
                      Publish post
                    </button>
                  </div>
                </form>
              ) : (
                <div className="mt-3 space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-[#65676B] dark:text-[#9AA0A6] mb-1">
                      Topic or job description
                    </label>
                    <div className="flex gap-2">
                      <textarea
                        rows={2}
                        value={aiPrompt}
                        onChange={(e) => setAiPrompt(e.target.value)}
                        placeholder="Paste a job description (e.g. Nakshatra AI hiring SDE Intern in Bengaluru) or enter a topic..."
                        className="flex-1 px-3 py-2 text-sm rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F4F2EE]/50 dark:bg-[#111315] focus:outline-none focus:border-[#0A66C2]"
                      />
                      <button
                        type="button"
                        onClick={handleGenerateAI}
                        disabled={aiGenerating || !aiPrompt.trim()}
                        className="px-4 py-2 rounded-[8px] bg-[#0A66C2] text-white text-xs font-semibold hover:bg-[#004182] disabled:opacity-50 self-end flex items-center gap-1.5"
                      >
                        <FileEdit className="w-3.5 h-3.5" />
                        {aiGenerating ? 'Drafting...' : 'Draft Post'}
                      </button>
                    </div>
                  </div>

                  {aiDraft && (
                    <div className="border border-[#E0DFDC] dark:border-[#2D3238] rounded-[8px] p-3 bg-[#F4F2EE]/60 dark:bg-[#111315] space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold uppercase tracking-wide text-[#0A66C2]">
                          Drafted post (editable)
                        </span>
                        <select
                          value={aiDraft.category}
                          onChange={(e) =>
                            setAiDraft({ ...aiDraft, category: e.target.value })
                          }
                          className="text-xs px-2 py-1 rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] bg-white dark:bg-[#1B1F23]"
                        >
                          <option value="Hiring">Hiring</option>
                          <option value="Resume">Resume</option>
                          <option value="Interview">Interview</option>
                          <option value="Skills">Skills</option>
                        </select>
                      </div>
                      <input
                        type="text"
                        value={aiDraft.headline}
                        onChange={(e) =>
                          setAiDraft({ ...aiDraft, headline: e.target.value })
                        }
                        className="w-full px-2.5 py-1.5 text-sm font-semibold rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] bg-white dark:bg-[#1B1F23]"
                      />
                      <textarea
                        rows={2}
                        value={aiDraft.caption}
                        onChange={(e) =>
                          setAiDraft({ ...aiDraft, caption: e.target.value })
                        }
                        className="w-full px-2.5 py-1.5 text-xs rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] bg-white dark:bg-[#1B1F23]"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setAiDraft(null)}
                          className="px-3 py-1.5 rounded-full border border-[#E0DFDC] dark:border-[#2D3238] text-xs font-medium"
                        >
                          Discard
                        </button>
                        <button
                          type="button"
                          onClick={handlePublishAIDraft}
                          className="px-4 py-1.5 rounded-full bg-[#057642] text-white text-xs font-semibold hover:opacity-95"
                        >
                          Publish drafted post
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* Stories Row */}
          <section
            aria-label="Stories"
            className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] saas-card px-4 py-3.5"
          >
            <div className="flex items-center gap-4 overflow-x-auto pb-1">
              {STORIES.map((story, idx) => (
                <button
                  key={story.id}
                  type="button"
                  onClick={() => openStory(idx)}
                  className="flex flex-col items-center gap-1.5 shrink-0 group focus:outline-none"
                >
                  <div
                    className={`w-14 h-14 rounded-full p-[2.5px] bg-gradient-to-tr ${story.ringColor} group-hover:scale-[1.03] transition-transform`}
                  >
                    <div className="w-full h-full rounded-full bg-white dark:bg-[#1B1F23] p-[2px]">
                      <div className="w-full h-full rounded-full bg-[#191919] dark:bg-[#252A30] text-white flex items-center justify-center text-xs font-semibold">
                        {story.initials}
                      </div>
                    </div>
                  </div>
                  <span className="text-[11px] font-medium text-[#191919] dark:text-[#E9ECEF] max-w-[68px] truncate">
                    {story.label}
                  </span>
                </button>
              ))}
            </div>
          </section>

          {/* Filter Pills */}
          <div className="flex items-center gap-2 overflow-x-auto py-0.5" role="tablist" aria-label="Feed categories">
            {FEED_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={selectedCategory === cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors shrink-0 ${
                  selectedCategory === cat
                    ? 'bg-[#191919] text-white border-[#191919] dark:bg-[#E9ECEF] dark:text-[#191919] dark:border-[#E9ECEF]'
                    : 'bg-white dark:bg-[#1B1F23] text-[#65676B] dark:text-[#9AA0A6] border-[#E0DFDC] dark:border-[#2D3238] hover:border-[#191919] dark:hover:border-[#E9ECEF]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Feed Posts */}
          <div className="space-y-4">
            {filteredPosts.length === 0 ? (
              <div className="bg-white dark:bg-[#1B1F23] border border-[#E0DFDC] dark:border-[#2D3238] rounded-[8px] p-10 text-center">
                <p className="text-sm font-medium">No posts in {selectedCategory}</p>
                <p className="text-xs text-[#65676B] dark:text-[#9AA0A6] mt-1">
                  Switch to All to see all SkillFlow career updates.
                </p>
              </div>
            ) : (
              filteredPosts.map((post, pIdx) => {
                const commentsVisible = !!openComments[post.id];
                return (
                  <article
                    key={post.id}
                    style={{ animationDelay: `${Math.min(pIdx, 5) * 45}ms` }}
                    className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] hover:border-[#CBD5E1] dark:hover:border-[#3D434A] rounded-[10px] saas-card saas-card-interactive overflow-hidden animate-fade-slide"
                  >
                    {/* Card Header */}
                    <div className="px-4 py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-9 h-9 rounded-full text-white text-xs font-semibold flex items-center justify-center shrink-0"
                          style={{ backgroundColor: post.avatarBg }}
                        >
                          {post.avatarInitials}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-semibold truncate">
                              {post.author}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-[4px] text-[10px] font-medium border inline-flex items-center gap-1 ${
                                post.badge === 'AI generated'
                                  ? 'border-[#0A66C2]/30 bg-[#0A66C2]/10 text-[#0A66C2] dark:text-[#378FE9]'
                                  : 'border-[#0A66C2]/30 bg-[#0A66C2]/10 text-[#0A66C2] dark:text-[#378FE9]'
                              }`}
                            >
                              {post.badge === 'AI generated' ? 'Career Coach' : post.badge}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
                            {post.authorRole} - {post.timeAgo}
                          </div>
                        </div>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#F4F2EE] dark:bg-[#252A30] text-[#65676B] dark:text-[#9AA0A6] shrink-0">
                        {post.category}
                      </span>
                    </div>

                    {/* Designed Typographic Visual Card (4:5 or square feel) */}
                    <div
                      className="mx-4 rounded-[8px] p-6 sm:p-8 text-white relative overflow-hidden flex flex-col justify-between min-h-[260px] sm:min-h-[300px]"
                      style={{
                        background: `linear-gradient(135deg, ${post.visual.bgFrom}, ${post.visual.bgTo})`,
                      }}
                    >
                      {/* Subtle geometric grid lines */}
                      <div
                        className="absolute inset-0 opacity-10 pointer-events-none"
                        style={{
                          backgroundImage:
                            'linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)',
                          backgroundSize: '32px 32px',
                        }}
                      />
                      <div className="relative z-10 flex items-center justify-between gap-2">
                        <span className="px-2.5 py-1 rounded-full bg-white/15 text-[11px] font-semibold tracking-wider uppercase">
                          {post.visual.tag}
                        </span>
                        <span className="text-[11px] text-white/75 font-medium">
                          JobReady Brief
                        </span>
                      </div>

                      <div className="relative z-10 my-6">
                        {post.imageUrl && (
                          <img
                            src={post.imageUrl}
                            alt={post.visual.headline}
                            className="w-full max-h-60 object-cover rounded-[6px] mb-4 border border-white/20"
                          />
                        )}
                        <h3 className="text-xl sm:text-2xl font-bold leading-snug tracking-tight">
                          {post.visual.headline}
                        </h3>
                        <p className="mt-3 text-sm text-white/85 leading-relaxed max-w-xl">
                          {post.visual.subhead}
                        </p>
                      </div>

                      <div className="relative z-10 flex items-center justify-between gap-3 pt-3 border-t border-white/15">
                        <span className="text-xs font-medium text-white/90">
                          {post.visual.stat}
                        </span>
                        {post.jobId ? (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedJobId(post.jobId);
                              navigate('/jobs');
                            }}
                            className="px-3 py-1.5 rounded-full bg-white text-[#191919] text-xs font-semibold flex items-center gap-1 hover:bg-white/90"
                          >
                            View opening
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </button>
                        ) : post.ctaLabel && post.ctaRoute ? (
                          <button
                            type="button"
                            onClick={() => navigate(post.ctaRoute)}
                            className="px-3 py-1.5 rounded-full bg-white text-[#191919] text-xs font-semibold flex items-center gap-1 hover:bg-white/90"
                          >
                            {post.ctaLabel}
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </button>
                        ) : null}
                      </div>
                    </div>

                    {/* Action Bar */}
                    <div className="px-4 pt-3 pb-2 flex items-center justify-between">
                      <div className="flex items-center gap-4">
                        <button
                          type="button"
                          onClick={() => togglePostLike(post.id)}
                          aria-label={post.liked ? 'Unlike post' : 'Like post'}
                          className={`flex items-center gap-1.5 text-xs font-medium transition-colors ${
                            post.liked
                              ? 'text-[#B24020]'
                              : 'text-[#65676B] dark:text-[#9AA0A6] hover:text-[#191919] dark:hover:text-[#E9ECEF]'
                          }`}
                        >
                          <Heart
                            className={`w-[18px] h-[18px] ${
                              post.liked ? 'fill-[#B24020]' : ''
                            }`}
                          />
                          <span>{post.likes}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setOpenComments((prev) => ({
                              ...prev,
                              [post.id]: !prev[post.id],
                            }))
                          }
                          aria-label="Toggle comments"
                          className="flex items-center gap-1.5 text-xs font-medium text-[#65676B] dark:text-[#9AA0A6] hover:text-[#191919] dark:hover:text-[#E9ECEF]"
                        >
                          <MessageCircle className="w-[18px] h-[18px]" />
                          <span>{post.comments.length}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => addToast('Post link copied to clipboard')}
                          aria-label="Share post"
                          className="text-[#65676B] dark:text-[#9AA0A6] hover:text-[#191919] dark:hover:text-[#E9ECEF]"
                        >
                          <Share2 className="w-[18px] h-[18px]" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => togglePostSave(post.id)}
                        aria-label={post.saved ? 'Remove bookmark' : 'Save post'}
                        className={`${
                          post.saved
                            ? 'text-[#0A66C2] dark:text-[#378FE9]'
                            : 'text-[#65676B] dark:text-[#9AA0A6] hover:text-[#191919] dark:hover:text-[#E9ECEF]'
                        }`}
                      >
                        <Bookmark
                          className={`w-[18px] h-[18px] ${
                            post.saved ? 'fill-current' : ''
                          }`}
                        />
                      </button>
                    </div>

                    {/* Caption & Comments */}
                    <div className="px-4 pb-4 space-y-2">
                      <p className="text-sm leading-relaxed text-[#191919] dark:text-[#E9ECEF]">
                        <span className="font-semibold mr-1.5">{post.author}</span>
                        {post.caption}
                      </p>

                      <button
                        type="button"
                        onClick={() =>
                          setOpenComments((prev) => ({
                            ...prev,
                            [post.id]: !prev[post.id],
                          }))
                        }
                        className="text-xs text-[#65676B] dark:text-[#9AA0A6] hover:underline"
                      >
                        {commentsVisible
                          ? 'Hide comments'
                          : post.comments.length > 0
                          ? `View comments (${post.comments.length})`
                          : 'Add a comment'}
                      </button>

                      {commentsVisible && (
                        <div className="pt-2 border-t border-[#E0DFDC] dark:border-[#2D3238] space-y-2.5 animate-fade-slide">
                          {post.comments.map((c) => (
                            <div key={c.id} className="text-xs">
                              <span className="font-semibold mr-1.5">{c.author}</span>
                              <span className="text-[#191919] dark:text-[#E9ECEF]">
                                {c.text}
                              </span>
                              <span className="ml-2 text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
                                {c.time}
                              </span>
                            </div>
                          ))}
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              const val = commentInputs[post.id] || '';
                              if (!val.trim()) return;
                              addPostComment(post.id, val);
                              setCommentInputs((prev) => ({ ...prev, [post.id]: '' }));
                            }}
                            className="flex items-center gap-2 pt-1"
                          >
                            <input
                              type="text"
                              value={commentInputs[post.id] || ''}
                              onChange={(e) =>
                                setCommentInputs((prev) => ({
                                  ...prev,
                                  [post.id]: e.target.value,
                                }))
                              }
                              placeholder="Add a comment..."
                              className="flex-1 px-3 py-1.5 text-xs rounded-full border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F4F2EE]/50 dark:bg-[#111315] focus:outline-none focus:border-[#0A66C2]"
                            />
                            <button
                              type="submit"
                              aria-label="Post comment"
                              className="p-1.5 rounded-full bg-[#0A66C2] text-white hover:bg-[#004182]"
                            >
                              <Send className="w-3.5 h-3.5" />
                            </button>
                          </form>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column on Desktop */}
        <aside className="lg:col-span-4 space-y-4">
          {/* 1-on-1 Personal AI Mentor Card */}
          <div className="bg-gradient-to-br from-[#0A66C2] to-[#004182] text-white rounded-[10px] p-4 space-y-2.5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-white/80">
                1-on-1 Personal Coaching
              </span>
              <span className="px-2 py-0.5 rounded-full bg-white/15 text-[10px] font-semibold">
                AI Mentor
              </span>
            </div>
            <h2 className="text-sm font-bold leading-snug">
              Get Personalized Project Feedback &amp; Career Roadmap
            </h2>
            <p className="text-xs text-white/85 leading-relaxed">
              Ask your AI Mentor how to upgrade projects into real-world builds, boost ATS score, and prep for your dream role.
            </p>
            <button
              type="button"
              onClick={() => navigate('/mentor')}
              className="w-full py-2 px-3 rounded-[6px] bg-white text-[#0A66C2] text-xs font-bold hover:bg-white/95 cursor-pointer"
            >
              Talk to Your AI Mentor
            </button>
          </div>

          {/* Performance Card */}
          <div className="bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[10px] saas-card p-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold">Readiness score</h2>
                <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
                  Target: {student.targetRole}
                </p>
              </div>
              <div className="text-right">
                <span className="text-2xl font-bold text-[#0A66C2] dark:text-[#378FE9]">
                  {student.readinessScore}
                </span>
                <span className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
                  /100
                </span>
              </div>
            </div>

            <div className="mt-4 space-y-2.5">
              {[
                { label: 'Coding', value: student.readinessBreakdown.coding, color: 'bg-[#0A66C2]' },
                { label: 'Aptitude', value: student.readinessBreakdown.aptitude, color: 'bg-[#057642]' },
                { label: 'Interview', value: student.readinessBreakdown.interview, color: 'bg-[#B24020]' },
                { label: 'Plan', value: student.readinessBreakdown.plan, color: 'bg-[#4F46E5]' },
              ].map((bar) => (
                <div key={bar.label}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-[#65676B] dark:text-[#9AA0A6]">{bar.label}</span>
                    <span className="font-semibold">{bar.value}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#F4F2EE] dark:bg-[#252A30] overflow-hidden">
                    <div
                      className={`h-full rounded-full ${bar.color} transition-all duration-700 ease-out`}
                      style={{ width: `${bar.value}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Today's Tasks */}
          <div className="bg-white dark:bg-[#1B1F23] border border-[#E0DFDC] dark:border-[#2D3238] rounded-[8px] p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold">Today's tasks</h2>
              <span className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
                {student.todayTasks.filter((t) => t.done).length}/{student.todayTasks.length} done
              </span>
            </div>
            <div className="space-y-2.5">
              {student.todayTasks.map((task) => (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => toggleTask(task.id)}
                  className="w-full text-left flex items-start gap-2.5 group"
                >
                  {task.done ? (
                    <CheckSquare className="w-4 h-4 text-[#057642] shrink-0 mt-0.5" />
                  ) : (
                    <Square className="w-4 h-4 text-[#65676B] dark:text-[#9AA0A6] shrink-0 mt-0.5 group-hover:text-[#0A66C2]" />
                  )}
                  <div className="flex-1 min-w-0">
                    <div
                      className={`text-xs leading-snug ${
                        task.done
                          ? 'line-through text-[#65676B] dark:text-[#9AA0A6]'
                          : 'text-[#191919] dark:text-[#E9ECEF]'
                      }`}
                    >
                      {task.title}
                    </div>
                    <div className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
                      {task.duration}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* 30-Day Plan Progress */}
          <div className="bg-white dark:bg-[#1B1F23] border border-[#E0DFDC] dark:border-[#2D3238] rounded-[8px] p-4">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-sm font-semibold">30-day plan progress</h2>
              <span className="text-xs font-semibold text-[#057642]">
                Day {student.programDay}/{student.programTotalDays}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-[#F4F2EE] dark:bg-[#252A30] overflow-hidden mb-3">
              <div
                className="h-full rounded-full bg-[#057642]"
                style={{ width: `${planPercent}%` }}
              />
            </div>
            <div className="space-y-2">
              {student.planItems.slice(0, 5).map((item) => (
                <div
                  key={item.id}
                  className="flex items-start gap-2 text-xs"
                >
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-medium shrink-0 ${
                      item.done
                        ? 'bg-[#057642]/10 text-[#057642]'
                        : 'bg-[#F4F2EE] dark:bg-[#252A30] text-[#65676B] dark:text-[#9AA0A6]'
                    }`}
                  >
                    {item.day}
                  </span>
                  <span className={item.done ? 'line-through text-[#65676B]' : ''}>
                    {item.title}
                  </span>
                </div>
              ))}
              {student.planItems.length > 5 && (
                <button
                  type="button"
                  onClick={() => navigate('/profile')}
                  className="text-xs text-[#0A66C2] hover:underline"
                >
                  View all {student.planItems.length} plan items ({completedPlanCount} done)
                </button>
              )}
            </div>
          </div>

          {/* Suggested For You */}
          <div className="bg-white dark:bg-[#1B1F23] border border-[#E0DFDC] dark:border-[#2D3238] rounded-[8px] p-4">
            <h2 className="text-sm font-semibold mb-3 flex items-center gap-1.5">
              <Target className="w-4 h-4 text-[#0A66C2]" />
              Recommended Next Steps
            </h2>
            <div className="space-y-2.5">
              {student.suggestedForYou.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    if (s.jobId) setSelectedJobId(s.jobId);
                    navigate(s.route);
                  }}
                  className="w-full text-left p-2.5 rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] hover:border-[#0A66C2] transition-colors flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">{s.title}</div>
                    <div className="text-[11px] text-[#65676B] dark:text-[#9AA0A6] mt-0.5">
                      {s.meta}
                    </div>
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-[#65676B] shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </aside>
      </div>

      {/* Full-Screen Story Viewer Modal */}
      {activeStoryIndex !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Story viewer"
          className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-0 sm:p-6"
        >
          <div className="relative w-full max-w-md h-full sm:h-[640px] sm:rounded-[12px] overflow-hidden flex flex-col justify-between p-5 text-white shadow-2xl animate-modal-in"
            style={{
              backgroundColor:
                STORIES[activeStoryIndex].slides[activeSlideIndex].accent || '#0A66C2',
            }}
          >
            {/* Progress Bars */}
            <div>
              <div className="flex gap-1.5 mb-4">
                {STORIES[activeStoryIndex].slides.map((sl, sIdx) => {
                  const width =
                    sIdx < activeSlideIndex
                      ? 100
                      : sIdx === activeSlideIndex
                      ? storyProgress
                      : 0;
                  return (
                    <div
                      key={sl.headline}
                      className="h-1 flex-1 rounded-full bg-white/30 overflow-hidden"
                    >
                      <div
                        className="h-full bg-white transition-all duration-100"
                        style={{ width: `${width}%` }}
                      />
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center text-xs font-bold">
                    {STORIES[activeStoryIndex].initials}
                  </div>
                  <div>
                    <div className="text-xs font-semibold">
                      {STORIES[activeStoryIndex].label}
                    </div>
                    <div className="text-[11px] text-white/75">
                      {STORIES[activeStoryIndex].slides[activeSlideIndex].tag}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setStoryPaused((p) => !p)}
                    aria-label={storyPaused ? 'Resume story' : 'Pause story'}
                    className="p-1.5 rounded-full bg-white/15 hover:bg-white/25"
                  >
                    {storyPaused ? (
                      <Play className="w-4 h-4" />
                    ) : (
                      <Pause className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveStoryIndex(null)}
                    aria-label="Close story viewer"
                    className="p-1.5 rounded-full bg-white/15 hover:bg-white/25"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Slide Content */}
            <div className="my-auto py-8 relative z-10">
              <h2 className="text-2xl font-bold leading-snug">
                {STORIES[activeStoryIndex].slides[activeSlideIndex].headline}
              </h2>
              <p className="mt-4 text-sm text-white/90 leading-relaxed">
                {STORIES[activeStoryIndex].slides[activeSlideIndex].body}
              </p>
            </div>

            {/* CTA & Controls */}
            <div className="relative z-10 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={prevStorySlide}
                aria-label="Previous story"
                className="p-2 rounded-full bg-white/15 hover:bg-white/25"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => {
                  const route =
                    STORIES[activeStoryIndex].slides[activeSlideIndex].ctaRoute;
                  setActiveStoryIndex(null);
                  navigate(route);
                }}
                className="px-5 py-2.5 rounded-full bg-white text-[#191919] text-xs font-semibold hover:bg-white/90"
              >
                {STORIES[activeStoryIndex].slides[activeSlideIndex].ctaLabel}
              </button>

              <button
                type="button"
                onClick={nextStorySlide}
                aria-label="Next story"
                className="p-2 rounded-full bg-white/15 hover:bg-white/25"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
