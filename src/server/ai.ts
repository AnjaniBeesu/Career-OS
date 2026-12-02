// Public AI service exports. Implementations are grouped by responsibility.
export {
  buildUserCareerContext,
  computePathMatchedKeywords,
  enrichCareerPathsWithKeywords,
  extractProfileKeywords,
  normalizeHorizon,
} from './ai/context.ts';

export {
  adviseProject,
  analyzeJobMatchWithAI,
  analyzeResumeWithAI,
  generateCareerDiscoveries,
  generateDailyPlan,
  generateInterviewPrepSession,
  generateOnboardingCareerPlan,
  optimizeLinkedInProfile,
  parseResumeFile,
  recalibrateRoadmap,
} from './ai/careerServices.ts';

export { runCareerAgentChat } from './ai/agent.ts';
