import { configureStore } from '@reduxjs/toolkit';
import phishingReducer, {
  PHISHING_STATS_STORAGE_KEY,
  createInitialPhishingState,
  goToNextScenario,
  resetPhishingProgress,
  selectScenario,
  submitScenarioAnswer,
} from './phishingSlice';

function createTestStore(preloadedPhishingState) {
  return configureStore({
    reducer: {
      phishing: phishingReducer,
    },
    ...(preloadedPhishingState
      ? { preloadedState: { phishing: preloadedPhishingState } }
      : {}),
  });
}

describe('phishingSlice', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('returns clean default initial state when localStorage is empty', () => {
    const state = createInitialPhishingState();

    expect(state).toEqual({
      currentScenarioIndex: 0,
      completedScenarioIds: [],
      selectedAnswers: {},
      stats: {
        completed: 0,
        correct: 0,
        streak: 0,
      },
    });
  });

  it('updates stats, completedScenarioIds, and localStorage on a correct answer', () => {
    const store = createTestStore(createInitialPhishingState());

    store.dispatch(
      submitScenarioAnswer({
        scenarioId: 1,
        selectedOption: 'Report as suspicious',
        isCorrect: true,
      })
    );

    const state = store.getState().phishing;
    expect(state.stats).toEqual({ completed: 1, correct: 1, streak: 1 });
    expect(state.completedScenarioIds).toEqual([1]);
    expect(state.selectedAnswers).toEqual({ 1: 'Report as suspicious' });

    const persisted = JSON.parse(localStorage.getItem(PHISHING_STATS_STORAGE_KEY));
    expect(persisted.completed).toBe(1);
    expect(persisted.correct).toBe(1);
    expect(persisted.streak).toBe(1);
    expect(persisted.completedScenarioIds).toEqual([1]);
  });

  it('increments completed and resets streak on an incorrect answer', () => {
    const store = createTestStore(createInitialPhishingState());

    store.dispatch(
      submitScenarioAnswer({
        scenarioId: 1,
        selectedOption: 'Report as suspicious',
        isCorrect: true,
      })
    );
    store.dispatch(
      submitScenarioAnswer({
        scenarioId: 2,
        selectedOption: 'Proceed normally',
        isCorrect: false,
      })
    );

    const state = store.getState().phishing;
    expect(state.stats).toEqual({ completed: 2, correct: 1, streak: 0 });
    expect(state.completedScenarioIds).toEqual([1, 2]);
    expect(state.selectedAnswers[2]).toBe('Proceed normally');
  });

  it('prevents duplicate answers for the same scenario in the current round', () => {
    const store = createTestStore(createInitialPhishingState());

    store.dispatch(
      submitScenarioAnswer({
        scenarioId: 1,
        selectedOption: 'Report as suspicious',
        isCorrect: true,
      })
    );
    store.dispatch(
      submitScenarioAnswer({
        scenarioId: 1,
        selectedOption: 'Proceed normally',
        isCorrect: false,
      })
    );

    const state = store.getState().phishing;
    expect(state.stats).toEqual({ completed: 1, correct: 1, streak: 1 });
    expect(state.selectedAnswers[1]).toBe('Report as suspicious');
    expect(state.completedScenarioIds).toEqual([1]);
  });

  it('advances scenario index and clears round answers when wrapping around', () => {
    const store = createTestStore(createInitialPhishingState());

    store.dispatch(
      submitScenarioAnswer({
        scenarioId: 1,
        selectedOption: 'Report as suspicious',
        isCorrect: true,
      })
    );
    store.dispatch(goToNextScenario({ totalScenarios: 4 }));
    expect(store.getState().phishing.currentScenarioIndex).toBe(1);

    store.dispatch(selectScenario(3));
    expect(store.getState().phishing.currentScenarioIndex).toBe(3);

    // Invalid negative index is ignored
    store.dispatch(selectScenario(-2));
    expect(store.getState().phishing.currentScenarioIndex).toBe(3);

    // Wrapping past last scenario resets index & selectedAnswers but preserves stats
    store.dispatch(goToNextScenario({ totalScenarios: 4 }));
    const state = store.getState().phishing;
    expect(state.currentScenarioIndex).toBe(0);
    expect(state.selectedAnswers).toEqual({});
    expect(state.stats.completed).toBe(1);
    expect(state.completedScenarioIds).toEqual([1]);
  });

  it('resets all progress and updates localStorage on resetPhishingProgress', () => {
    const store = createTestStore(createInitialPhishingState());

    store.dispatch(
      submitScenarioAnswer({
        scenarioId: 1,
        selectedOption: 'Report as suspicious',
        isCorrect: true,
      })
    );
    store.dispatch(goToNextScenario({ totalScenarios: 4 }));
    store.dispatch(resetPhishingProgress());

    expect(store.getState().phishing).toEqual({
      currentScenarioIndex: 0,
      completedScenarioIds: [],
      selectedAnswers: {},
      stats: { completed: 0, correct: 0, streak: 0 },
    });

    const persisted = JSON.parse(localStorage.getItem(PHISHING_STATS_STORAGE_KEY));
    expect(persisted).toEqual({
      completed: 0,
      correct: 0,
      streak: 0,
      completedScenarioIds: [],
      selectedAnswers: {},
      currentScenarioIndex: 0,
    });
  });

  it('rehydrates saved progress and legacy localStorage formats safely', () => {
    localStorage.setItem(
      PHISHING_STATS_STORAGE_KEY,
      JSON.stringify({
        completed: 3,
        correct: 2,
        streak: 1,
        completedScenarioIds: [1, 2, 3],
        selectedAnswers: { 1: 'Report as suspicious' },
        currentScenarioIndex: 2,
      })
    );

    expect(createInitialPhishingState()).toEqual({
      currentScenarioIndex: 2,
      completedScenarioIds: [1, 2, 3],
      selectedAnswers: { 1: 'Report as suspicious' },
      stats: { completed: 3, correct: 2, streak: 1 },
    });

    // Legacy shape without completedScenarioIds/currentScenarioIndex
    localStorage.setItem(
      PHISHING_STATS_STORAGE_KEY,
      JSON.stringify({ completed: 2, correct: 1, streak: 1 })
    );
    expect(createInitialPhishingState()).toEqual({
      currentScenarioIndex: 0,
      completedScenarioIds: [],
      selectedAnswers: {},
      stats: { completed: 2, correct: 1, streak: 1 },
    });

    // Corrupt JSON fails gracefully
    localStorage.setItem(PHISHING_STATS_STORAGE_KEY, '{bad-json');
    expect(createInitialPhishingState()).toEqual({
      currentScenarioIndex: 0,
      completedScenarioIds: [],
      selectedAnswers: {},
      stats: { completed: 0, correct: 0, streak: 0 },
    });
  });
});

