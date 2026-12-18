import { configureStore } from '@reduxjs/toolkit';
import sampleCasesReducer from './sampleCasesSlice';
import phishingReducer from './phishingSlice';

// Central Redux store holding global state slices
export const store = configureStore({
  reducer: {
    sampleCases: sampleCasesReducer,
    phishing: phishingReducer,
  },
});

export default store;
