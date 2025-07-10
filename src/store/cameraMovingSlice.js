import {createSlice} from '@reduxjs/toolkit'


const cameraMovingSlice = createSlice({
    name:'camera',
    initialState:{target:{lon:39.55,lat:116.25,height:10000000}},
    reducers:{
        flyTo(state, action){
            state.target = action.payload
        },
        clearTarget(state){
            state.target =null
        }
    }
});

export const {flyTo, clearTarget} = cameraMovingSlice.actions
export default cameraMovingSlice.reducer;
