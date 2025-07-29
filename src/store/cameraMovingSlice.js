import {createSlice} from '@reduxjs/toolkit'


const cameraMovingSlice = createSlice({
    name:'camera',
    initialState:{
        target:{lon:39.55,lat:116.25,height:10000000},
        trackedFlightName:null,
        shouldMove:false,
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
        },
        reset(state){},
        shouldMoveCamera(state, action){
            state.shouldMove = action.payload;
        }
    }
});

export const {flyTo, setTrackedFlight,clearTarget} = cameraMovingSlice.actions
export default cameraMovingSlice.reducer;
