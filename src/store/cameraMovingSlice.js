import {createSlice} from '@reduxjs/toolkit'


const cameraMovingSlice = createSlice({
    name:'camera',
    initialState:{
        target:{lon:39.55,lat:116.25,height:10000000},
        trackedFlightName:null,
        shouldMove:false,
        viewLocked: false, // 视角锁定状态
    },
    reducers:{
        flyTo(state, action){
            state.target = action.payload
        },
        clearTarget(state){
            state.target =null
        },
        setTrackedFlight(state, action){
            // payload: string | null
            state.trackedFlightName = action.payload;
            // 当取消跟踪时，自动关闭视角锁定
            if (!action.payload) {
                state.viewLocked = false;
            }
        },
        reset(state){},
        shouldMoveCamera(state, action){
            state.shouldMove = action.payload;
        },
        setViewLocked(state, action){
            state.viewLocked = action.payload;
        }
    }
});

export const {flyTo, setTrackedFlight, clearTarget, setViewLocked} = cameraMovingSlice.actions
export default cameraMovingSlice.reducer;
