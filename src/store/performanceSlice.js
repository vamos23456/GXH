import { createSlice } from '@reduxjs/toolkit';

const performanceSlice = createSlice({
    name: 'performance',
    initialState: {
        enableShadows: false,
        enableFog: true,
        enableLighting: true,
        reducedMotion: false,
        maximumScreenSpaceError: 16,
        maximumMemoryUsage: 512
    },
    reducers: {
        setEnableShadows(state, action) {
            state.enableShadows = action.payload;
        },
        setEnableFog(state, action) {
            state.enableFog = action.payload;
        },
        setEnableLighting(state, action) {
            state.enableLighting = action.payload;
        },
        setReducedMotion(state, action) {
            state.reducedMotion = action.payload;
        },
        setMaximumScreenSpaceError(state, action) {
            state.maximumScreenSpaceError = action.payload;
        },
        setMaximumMemoryUsage(state, action) {
            state.maximumMemoryUsage = action.payload;
        }
    }
});

export const {
    setEnableShadows,
    setEnableFog,
    setEnableLighting,
    setReducedMotion,
    setMaximumScreenSpaceError,
    setMaximumMemoryUsage
} = performanceSlice.actions;

export default performanceSlice.reducer; 