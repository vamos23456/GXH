import { createSlice } from "@reduxjs/toolkit";

const performanceInitialState = {
    // 渲染质量设置
    enableShadows: false,
    enableFog: false,
    enableLighting: false,
    
    // 性能优化设置
    maximumScreenSpaceError: 16, // 3D Tileset的渲染精度
    maximumMemoryUsage: 512, // MB
    
    // 实体渲染设置
    usePointPrimitive: true, // 使用Primitive渲染点
    batchEntityUpdates: true, // 批量更新实体
    
    // 动画设置
    reducedMotion: false, // 减少动画效果
    updateFrequency: 5, // 更新频率（每N个tick更新一次）
};

const performanceSlice = createSlice({
    name: 'performance',
    initialState: performanceInitialState,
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
        setMaximumScreenSpaceError(state, action) {
            state.maximumScreenSpaceError = action.payload;
        },
        setMaximumMemoryUsage(state, action) {
            state.maximumMemoryUsage = action.payload;
        },
        setUsePointPrimitive(state, action) {
            state.usePointPrimitive = action.payload;
        },
        setBatchEntityUpdates(state, action) {
            state.batchEntityUpdates = action.payload;
        },
        setReducedMotion(state, action) {
            state.reducedMotion = action.payload;
        },
        setUpdateFrequency(state, action) {
            state.updateFrequency = action.payload;
        },
        // 预设配置
        applyHighPerformance(state) {
            state.enableShadows = false;
            state.enableFog = false;
            state.enableLighting = false;
            state.maximumScreenSpaceError = 32;
            state.maximumMemoryUsage = 256;
            state.usePointPrimitive = true;
            state.batchEntityUpdates = true;
            state.reducedMotion = true;
            state.updateFrequency = 10;
        },
        applyBalanced(state) {
            state.enableShadows = false;
            state.enableFog = true;
            state.enableLighting = true;
            state.maximumScreenSpaceError = 16;
            state.maximumMemoryUsage = 512;
            state.usePointPrimitive = true;
            state.batchEntityUpdates = true;
            state.reducedMotion = false;
            state.updateFrequency = 5;
        },
        applyHighQuality(state) {
            state.enableShadows = true;
            state.enableFog = true;
            state.enableLighting = true;
            state.maximumScreenSpaceError = 8;
            state.maximumMemoryUsage = 1024;
            state.usePointPrimitive = false;
            state.batchEntityUpdates = false;
            state.reducedMotion = false;
            state.updateFrequency = 1;
        }
    }
});

export const {
    setEnableShadows,
    setEnableFog,
    setEnableLighting,
    setMaximumScreenSpaceError,
    setMaximumMemoryUsage,
    setUsePointPrimitive,
    setBatchEntityUpdates,
    setReducedMotion,
    setUpdateFrequency,
    applyHighPerformance,
    applyBalanced,
    applyHighQuality
} = performanceSlice.actions;

export default performanceSlice.reducer; 