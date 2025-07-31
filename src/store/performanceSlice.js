import { createSlice } from '@reduxjs/toolkit';

const performanceSlice = createSlice({
    name: 'performance',
    initialState: {
        enableShadows: false,
        enableFog: false, // 默认关闭雾效以提升性能
        enableLighting: false, // 默认关闭光照以提升性能
        reducedMotion: false,
        maximumScreenSpaceError: 32, // 增加误差容忍度以提升性能
        maximumMemoryUsage: 256 // 减少内存使用以提升性能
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