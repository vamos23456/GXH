import { createSlice } from "@reduxjs/toolkit";
import { JulianDate } from "cesium";

const cesiumInitialState = {
    // 飞行时间相关
    flightStartTime: null, // 将在组件中初始化
    shouldMoveCamera: false,
    firstFly: true,
    
    // 视图相关
    viewerReady: false,
    
    // 实体管理
    entityMap: {}, // 存储所有飞机实体的引用
};

const cesiumSlice = createSlice({
    name: 'cesium',
    initialState: cesiumInitialState,
    reducers: {
        setFlightStartTime(state, action) {
            state.flightStartTime = action.payload;
        },
        setShouldMoveCamera(state, action) {
            state.shouldMoveCamera = action.payload;
        },
        setFirstFly(state, action) {
            state.firstFly = action.payload;
        },
        setViewerReady(state, action) {
            state.viewerReady = action.payload;
        },
        registerEntity(state, action) {
            const { name, entityId } = action.payload;
            if (entityId) {
                state.entityMap[name] = entityId;
            } else {
                delete state.entityMap[name];
            }
        },
        resetCesiumState(state) {
            state.flightStartTime = null;
            state.firstFly = true;
            state.shouldMoveCamera = false;
        }
    }
});

export const {
    setFlightStartTime,
    setShouldMoveCamera,
    setFirstFly,
    setViewerReady,
    registerEntity,
    resetCesiumState
} = cesiumSlice.actions;

export default cesiumSlice.reducer; 