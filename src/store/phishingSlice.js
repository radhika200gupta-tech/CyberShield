import { createSlice } from '@reduxjs/toolkit';

export const PHISHING_STATS_STORAGE_KEY = 'cybershield_phishing_stats';

const DEFAULT_STATS = {
  completed: 0,
  correct: 0,
  streak: 0,
};

function loadPersistedPhishingState() {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(PHISHING_STATS_STORAGE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;

    return {
      stats: {
        completed: Number.isFinite(parsed.completed) ? parsed.completed : 0,
        correct: Number.isFinite(parsed.correct) ? parsed.correct : 0,
        streak: Number.isFinite(parsed.streak) ? parsed.streak : 0,
      },
      completedScenarioIds: Array.isArray(parsed.completedScenarioIds)
        ? parsed.completedScenarioIds
        : [],
      selectedAnswers:
        parsed.selectedAnswers && typeof parsed.selectedAnswers === 'object' && !Array.isArray(parsed.selectedAnswers)
          ? parsed.selectedAnswers
          : {},
      currentScenarioIndex:
        Number.isInteger(parsed.currentScenarioIndex) && parsed.currentScenarioIndex >= 0
          ? parsed.currentScenarioIndex
          : 0,
    };
  } catch {
    return null;
  }
}

function persistPhishingState(state) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(
      PHISHING_STATS_STORAGE_KEY,
      JSON.stringify({
        completed: state.stats.completed,
        correct: state.stats.correct,
        streak: state.stats.streak,
        completedScenarioIds: state.completedScenarioIds,
        selectedAnswers: state.selectedAnswers,
        currentScenarioIndex: state.currentScenarioIndex,
      })
    );
  } catch {
    // Ignore storage write errors (e.g. private mode or quota exceeded)
  }
}

export function createInitialPhishingState() {
  const persisted = loadPersistedPhishingState();
  return {
    currentScenarioIndex: persisted?.currentScenarioIndex ?? 0,
    completedScenarioIds: persisted?.completedScenarioIds ?? [],
    selectedAnswers: persisted?.selectedAnswers ?? {},
    stats: persisted?.stats ?? { ...DEFAULT_STATS },
  };
}

export const phishingSlice = createSlice({
  name: 'phishing',
  initialState: createInitialPhishingState(),
  reducers: {
    submitScenarioAnswer: (state, action) => {
      const { scenarioId, selectedOption, isCorrect } = action.payload;
      if (state.selectedAnswers[scenarioId] !== undefined) return;

      state.selectedAnswers[scenarioId] = selectedOption;
      state.stats.completed += 1;

      if (isCorrect) {
        state.stats.correct += 1;
        state.stats.streak += 1;
      } else {
        state.stats.streak = 0;
      }

      if (!state.completedScenarioIds.includes(scenarioId)) {
        state.completedScenarioIds.push(scenarioId);
      }

      persistPhishingState(state);
    },
    goToNextScenario: (state, action) => {
      const totalScenarios = action.payload?.totalScenarios || 4;
      if (state.currentScenarioIndex < totalScenarios - 1) {
        state.currentScenarioIndex += 1;
      } else {
        state.currentScenarioIndex = 0;
        state.selectedAnswers = {};
      }
      persistPhishingState(state);
    },
    selectScenario: (state, action) => {
      const index = action.payload;
      if (Number.isInteger(index) && index >= 0) {
        state.currentScenarioIndex = index;
        persistPhishingState(state);
      }
    },
    resetPhishingProgress: (state) => {
      state.currentScenarioIndex = 0;
      state.completedScenarioIds = [];
      state.selectedAnswers = {};
      state.stats = { ...DEFAULT_STATS };
      persistPhishingState(state);
    },
  },
});

export const {
  submitScenarioAnswer,
  goToNextScenario,
  selectScenario,
  resetPhishingProgress,
} = phishingSlice.actions;

export default phishingSlice.reducer;

